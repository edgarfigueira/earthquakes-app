/**
 * Multi-agency seismic feed adapter, schema normalizer, geodesic/temporal deduplicator,
 * and explicit stale-snapshot storage (ONLY shown offline with a visible stale warning).
 * Routes external calls through `fetchJsonExternal` (native CapacitorHttp on Android/iOS).
 */

import {
  DATA_SOURCES,
  DEDUP_THRESHOLDS,
  EMSC_CONFIG,
  GEONET_CONFIG,
  IPMA_FEEDS,
  IPMA_PORTAL_URL,
  USGS_FEEDS
} from "../config.js";
import { fetchJsonExternal } from "../platform/httpClient.js";
import { haversineKm } from "./cartography.js";

const CACHE_TTL_MS = 60 * 1000;
const STALE_SNAPSHOT_KEY = "atlas-sismico-last-live-v1";
const MAX_SNAPSHOT_FEATURES = 350;

const feedCache = {
  usgsByKey: new Map(),
  emscByKey: new Map(),
  ipma: null,
  geonet: null
};

function collapseSpaces(str) {
  if (typeof str !== "string") return "";
  return str.replace(/\s+/g, " ").trim();
}

export function parseIpmaUtcMs(raw) {
  if (typeof raw !== "string") return NaN;
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  return Date.parse(hasTz ? trimmed : `${trimmed}Z`);
}

function normalizeIpmaMagType(rawMagType) {
  const code = collapseSpaces(rawMagType).toLowerCase();
  if (!code) return null;
  if (code === "l") return "ml";
  if (code === "w") return "mw";
  if (code === "b") return "mb";
  if (code === "d") return "md";
  if (code === "s") return "ms";
  return code;
}

export function normalizeIpmaPayload(payload, fallbackAreaId = 0) {
  const idArea = Number(payload?.idArea ?? fallbackAreaId) || 0;
  const rootUpdateMs = parseIpmaUtcMs(payload?.updateDate);
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const features = [];

  for (const row of rows) {
    const lat = Number(row?.lat);
    const lon = Number(row?.lon);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      continue;
    }

    const mag = Number(row?.magnitud);
    if (!Number.isFinite(mag) || mag <= -90) continue;

    const timeMs = parseIpmaUtcMs(row?.time);
    if (!Number.isFinite(timeMs)) continue;

    const depthRaw = row?.depth === null || row?.depth === "" ? NaN : Number(row?.depth);
    const depthKm = Number.isFinite(depthRaw) && depthRaw >= 0 ? depthRaw : null;

    const rawUpdatedMs = parseIpmaUtcMs(row?.dataUpdate);
    const maxPlausibleUpdate = timeMs + 365 * 24 * 60 * 60 * 1000;
    const updatedMs =
      Number.isFinite(rawUpdatedMs) && rawUpdatedMs <= maxPlausibleUpdate
        ? rawUpdatedMs
        : Number.isFinite(rootUpdateMs)
          ? rootUpdateMs
          : timeMs;

    const obsRegion = collapseSpaces(row?.obsRegion);
    const localPlace = collapseSpaces(row?.local);
    const place = obsRegion || localPlace || "Portugal (IPMA)";
    const degree = collapseSpaces(row?.degree) || null;
    const sensed = Boolean(row?.sensed === true || degree);
    const sismoId = collapseSpaces(row?.sismoId) || null;
    const shakemapRaw = collapseSpaces(row?.shakemapref);
    const shakemapUrl = /^https?:\/\//i.test(shakemapRaw) ? shakemapRaw : null;

    const id = sismoId
      ? `ipma-${sismoId}`
      : `ipma-${idArea}-${timeMs}-${lat.toFixed(3)}-${lon.toFixed(3)}`;

    features.push({
      type: "Feature",
      id,
      geometry: {
        type: "Point",
        coordinates: [lon, lat, depthKm]
      },
      properties: {
        mag: Number(mag.toFixed(2)),
        place,
        time: timeMs,
        updated: updatedMs,
        url: IPMA_PORTAL_URL,
        shakemapUrl,
        magType: normalizeIpmaMagType(row?.magType),
        tsunami: 0,
        status: "reviewed",
        net: "IPMA",
        source: "IPMA",
        sources: ["IPMA"],
        ipmaArea: idArea,
        sismoId,
        sensed,
        degree,
        localPlace: localPlace || null
      }
    });
  }

  return features;
}

export function deduplicateIpmaInternal(features) {
  if (!Array.isArray(features) || features.length <= 1) return features || [];

  const sorted = [...features].sort((a, b) => {
    const scoreA = (a.properties?.sensed ? 4 : 0) + (a.properties?.sismoId ? 2 : 0);
    const scoreB = (b.properties?.sensed ? 4 : 0) + (b.properties?.sismoId ? 2 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (b.properties?.time || 0) - (a.properties?.time || 0);
  });

  const kept = [];
  for (const cand of sorted) {
    const [cLon, cLat] = cand.geometry.coordinates;
    const cTime = cand.properties.time;
    const isDup = kept.some((existing) => {
      if (existing.id === cand.id) return true;
      const dt = Math.abs(existing.properties.time - cTime);
      if (dt > 15_000) return false;
      const [eLon, eLat] = existing.geometry.coordinates;
      return haversineKm(cLat, cLon, eLat, eLon) <= 25;
    });
    if (!isDup) kept.push(cand);
  }
  return kept;
}

export function normalizeUsgsFeatures(rawFeatures) {
  if (!Array.isArray(rawFeatures)) return [];
  const out = [];
  for (const f of rawFeatures) {
    const coords = f?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const [lon, lat] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const mag = f?.properties?.mag;
    if (typeof mag !== "number" || !Number.isFinite(mag)) continue;

    out.push({
      ...f,
      properties: {
        ...f.properties,
        source: "USGS",
        sources: ["USGS"]
      }
    });
  }
  return out;
}

function isIberoMacaronesianDomain(lat, lon) {
  return lat >= 28 && lat <= 45 && lon >= -36 && lon <= -4;
}

function isNewZealandDomain(lat, lon) {
  return lat >= -50 && lat <= -32 && lon >= 163 && lon <= 180;
}

export function normalizeEmscFeatures(geojson) {
  const rows = Array.isArray(geojson?.features) ? geojson.features : [];
  const out = [];
  for (const f of rows) {
    const p = f?.properties || {};
    const coords = f?.geometry?.coordinates || [];
    const lon = Number(coords[0] ?? p.lon);
    const lat = Number(coords[1] ?? p.lat);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const mag = Number(p.mag);
    if (!Number.isFinite(mag)) continue;
    const timeMs = Date.parse(p.time);
    if (!Number.isFinite(timeMs)) continue;

    const depthRaw = p.depth != null ? Number(p.depth) : Math.abs(Number(coords[2]));
    const depthKm = Number.isFinite(depthRaw) && depthRaw >= 0 ? depthRaw : null;
    const updatedMs = Date.parse(p.lastupdate);
    const unid =
      collapseSpaces(p.unid || f.id) || `emsc-${timeMs}-${lat.toFixed(2)}-${lon.toFixed(2)}`;

    out.push({
      type: "Feature",
      id: `emsc-${unid}`,
      geometry: {
        type: "Point",
        coordinates: [lon, lat, depthKm]
      },
      properties: {
        mag: Number(mag.toFixed(2)),
        place: collapseSpaces(p.flynn_region) || "EMSC Event",
        time: timeMs,
        updated: Number.isFinite(updatedMs) ? updatedMs : timeMs,
        url: `${EMSC_CONFIG.portalBase}${encodeURIComponent(unid)}`,
        magType: collapseSpaces(p.magtype)?.toLowerCase() || null,
        tsunami: 0,
        status: "automatic",
        net: collapseSpaces(p.auth) || "EMSC",
        source: "EMSC",
        sources: ["EMSC"]
      }
    });
  }
  return out;
}

export function normalizeGeoNetFeatures(geojson) {
  const rows = Array.isArray(geojson?.features) ? geojson.features : [];
  const out = [];
  for (const f of rows) {
    const p = f?.properties || {};
    const coords = f?.geometry?.coordinates || [];
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const mag = Number(p.magnitude);
    if (!Number.isFinite(mag)) continue;
    const timeMs = Date.parse(p.time);
    if (!Number.isFinite(timeMs)) continue;

    const depthRaw = Number(p.depth);
    const depthKm = Number.isFinite(depthRaw) && depthRaw >= 0 ? depthRaw : null;
    const publicId = collapseSpaces(p.publicID) || `gn-${timeMs}`;
    const mmiVal = Number(p.mmi);

    out.push({
      type: "Feature",
      id: `geonet-${publicId}`,
      geometry: {
        type: "Point",
        coordinates: [lon, lat, depthKm]
      },
      properties: {
        mag: Number(mag.toFixed(2)),
        place: collapseSpaces(p.locality) || "New Zealand (GeoNet)",
        time: timeMs,
        updated: Date.parse(p.modificationTime) || timeMs,
        url: `${GEONET_CONFIG.portalBase}${encodeURIComponent(publicId)}`,
        magType: "ml",
        mmi: Number.isFinite(mmiVal) && mmiVal >= 0 ? mmiVal : null,
        tsunami: 0,
        status: p.quality === "best" ? "reviewed" : "automatic",
        net: "NZ",
        source: "GeoNet",
        sources: ["GeoNet"]
      }
    });
  }
  return out;
}

function getAgencyPriority(agency, lat, lon) {
  if (isIberoMacaronesianDomain(lat, lon)) {
    return { IPMA: 4, EMSC: 3, USGS: 2, GeoNet: 1 }[agency] || 0;
  }
  if (isNewZealandDomain(lat, lon)) {
    return { GeoNet: 4, USGS: 3, EMSC: 2, IPMA: 1 }[agency] || 0;
  }
  return { USGS: 4, EMSC: 3, IPMA: 2, GeoNet: 1 }[agency] || 0;
}

function mergeTwoFeatures(a, b, dtMs, distKm) {
  const [lonA, latA] = a.geometry.coordinates;
  const prioA = getAgencyPriority(a.properties?.primaryAgency || a.properties?.source, latA, lonA);
  const prioB = getAgencyPriority(b.properties?.primaryAgency || b.properties?.source, latA, lonA);

  const primary = prioA >= prioB ? a : b;
  const secondary = prioA >= prioB ? b : a;
  const pp = primary.properties || {};
  const sp = secondary.properties || {};

  const combinedSources = Array.from(
    new Set([...(pp.sources || [pp.source]), ...(sp.sources || [sp.source])].filter(Boolean))
  );
  const primaryAgency = pp.primaryAgency || pp.source || combinedSources[0];
  const secondaryAgency = sp.primaryAgency || sp.source;

  const isIpmaUsgs =
    combinedSources.includes("IPMA") &&
    combinedSources.includes("USGS") &&
    combinedSources.length === 2;

  return {
    type: "Feature",
    id: primary.id,
    geometry: primary.geometry,
    properties: {
      ...sp,
      ...pp,
      source: isIpmaUsgs ? "IPMA+USGS" : combinedSources.join("+"),
      sources: combinedSources,
      primaryAgency,
      url: pp.url || sp.url || null,
      altUrl: pp.altUrl || (sp.url && sp.url !== pp.url ? sp.url : null),
      altSource: pp.altSource || secondaryAgency || null,
      altMag: pp.altMag ?? sp.mag ?? null,
      altMagType: pp.altMagType ?? sp.magType ?? null,
      shakemapUrl: pp.shakemapUrl || sp.shakemapUrl || null,
      sensed: Boolean(
        pp.sensed ||
          sp.sensed ||
          (typeof pp.felt === "number" && pp.felt > 0) ||
          (typeof sp.felt === "number" && sp.felt > 0)
      ),
      degree: pp.degree || sp.degree || null,
      localPlace: pp.localPlace || sp.localPlace || null,
      tsunami: pp.tsunami === 1 || sp.tsunami === 1 ? 1 : 0,
      felt: pp.felt ?? sp.felt ?? null,
      mmi: pp.mmi ?? sp.mmi ?? null,
      cdi: pp.cdi ?? sp.cdi ?? null,
      sig: pp.sig ?? sp.sig ?? null,
      dedupDeltaSec: Number((dtMs / 1000).toFixed(1)),
      dedupDistKm: Number(distKm.toFixed(1))
    }
  };
}

function mergeTwoCatalogLists(baseList, incomingList, maxDt, maxDist) {
  if (!incomingList.length) return { merged: [...baseList], matchedCount: 0 };
  if (!baseList.length) return { merged: [...incomingList], matchedCount: 0 };

  const candidatePairs = [];
  for (let i = 0; i < incomingList.length; i++) {
    const inc = incomingList[i];
    const [iLon, iLat] = inc.geometry.coordinates;
    const iTime = inc.properties.time;

    for (let j = 0; j < baseList.length; j++) {
      const base = baseList[j];
      const dt = Math.abs(iTime - base.properties.time);
      if (dt > maxDt) continue;

      const [bLon, bLat] = base.geometry.coordinates;
      if (Math.abs(iLat - bLat) > 1.0 || Math.abs(iLon - bLon) > 1.2) continue;

      const distKm = haversineKm(iLat, iLon, bLat, bLon);
      if (distKm <= maxDist) {
        const score = (dt / maxDt) ** 2 + (distKm / maxDist) ** 2;
        candidatePairs.push({ i, j, dt, distKm, score });
      }
    }
  }

  candidatePairs.sort((a, b) => a.score - b.score);

  const matchedInc = new Set();
  const matchedBase = new Set();
  const out = [];

  for (const pair of candidatePairs) {
    if (matchedInc.has(pair.i) || matchedBase.has(pair.j)) continue;
    matchedInc.add(pair.i);
    matchedBase.add(pair.j);
    out.push(
      mergeTwoFeatures(baseList[pair.j], incomingList[pair.i], pair.dt, pair.distKm)
    );
  }

  for (let j = 0; j < baseList.length; j++) {
    if (!matchedBase.has(j)) out.push(baseList[j]);
  }
  for (let i = 0; i < incomingList.length; i++) {
    if (!matchedInc.has(i)) out.push(incomingList[i]);
  }

  return { merged: out, matchedCount: matchedInc.size };
}

export function mergeSeismicCatalogs({
  usgsFeatures = [],
  ipmaFeatures = [],
  emscFeatures = [],
  geonetFeatures = [],
  windowStartMs = -Infinity,
  windowEndMs = Infinity,
  mode = "combined",
  thresholds = DEDUP_THRESHOLDS
}) {
  const normalizedMode = DATA_SOURCES[mode]?.key || "combined";
  const maxDt = thresholds?.maxDeltaTimeMs ?? DEDUP_THRESHOLDS.maxDeltaTimeMs;
  const maxDist = thresholds?.maxDistanceKm ?? DEDUP_THRESHOLDS.maxDistanceKm;

  const inWindow = (f) => {
    const t = f.properties?.time;
    return typeof t === "number" ? t >= windowStartMs && t <= windowEndMs : true;
  };

  const usgsClean = normalizeUsgsFeatures(usgsFeatures).filter(inWindow);
  const ipmaInWindow = deduplicateIpmaInternal(ipmaFeatures).filter(inWindow);
  const emscInWindow = emscFeatures.filter(inWindow);
  const geonetInWindow = geonetFeatures.filter(inWindow);

  const byTimeDesc = (arr) =>
    [...arr].sort((a, b) => (b.properties?.time || 0) - (a.properties?.time || 0));

  if (normalizedMode === "usgs") {
    return {
      features: byTimeDesc(usgsClean),
      stats: { usgsCount: usgsClean.length, ipmaCount: 0, emscCount: 0, geonetCount: 0, mergedDuplicates: 0 }
    };
  }
  if (normalizedMode === "ipma") {
    return {
      features: byTimeDesc(ipmaInWindow),
      stats: { usgsCount: 0, ipmaCount: ipmaInWindow.length, emscCount: 0, geonetCount: 0, mergedDuplicates: 0 }
    };
  }
  if (normalizedMode === "emsc") {
    return {
      features: byTimeDesc(emscInWindow),
      stats: { usgsCount: 0, ipmaCount: 0, emscCount: emscInWindow.length, geonetCount: 0, mergedDuplicates: 0 }
    };
  }
  if (normalizedMode === "geonet") {
    return {
      features: byTimeDesc(geonetInWindow),
      stats: { usgsCount: 0, ipmaCount: 0, emscCount: 0, geonetCount: geonetInWindow.length, mergedDuplicates: 0 }
    };
  }

  let totalMatched = 0;
  let acc = usgsClean;

  for (const nextList of [ipmaInWindow, emscInWindow, geonetInWindow]) {
    const res = mergeTwoCatalogLists(acc, nextList, maxDt, maxDist);
    acc = res.merged;
    totalMatched += res.matchedCount;
  }

  return {
    features: byTimeDesc(acc),
    stats: {
      usgsCount: usgsClean.length,
      ipmaCount: ipmaInWindow.length,
      emscCount: emscInWindow.length,
      geonetCount: geonetInWindow.length,
      mergedDuplicates: totalMatched
    }
  };
}

async function getUsgsFeaturesCached(feed, forceRefresh) {
  const now = Date.now();
  const cached = feedCache.usgsByKey.get(feed.key);
  if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.features;
  }
  const data = await fetchJsonExternal(feed.url);
  const features = Array.isArray(data?.features) ? data.features : [];
  feedCache.usgsByKey.set(feed.key, { fetchedAt: now, features });
  return features;
}

async function getIpmaFeaturesCached(forceRefresh) {
  const now = Date.now();
  if (!forceRefresh && feedCache.ipma && now - feedCache.ipma.fetchedAt < CACHE_TTL_MS) {
    return feedCache.ipma;
  }

  const settled = await Promise.allSettled(
    IPMA_FEEDS.map(async (endpoint) => {
      const json = await fetchJsonExternal(endpoint.url);
      return normalizeIpmaPayload(json, endpoint.idArea);
    })
  );

  const features = [];
  let succeeded = 0;
  for (const res of settled) {
    if (res.status === "fulfilled") {
      succeeded++;
      features.push(...res.value);
    }
  }

  if (succeeded === 0) {
    throw new Error("All IPMA seismic endpoints failed");
  }

  const deduped = deduplicateIpmaInternal(features);
  const entry = {
    fetchedAt: now,
    features: deduped,
    partialAreaFailure: succeeded < IPMA_FEEDS.length
  };
  feedCache.ipma = entry;
  return entry;
}

async function getEmscFeaturesCached(feed, forceRefresh) {
  const now = Date.now();
  const cached = feedCache.emscByKey.get(feed.key);
  if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.features;
  }
  const startIso = new Date(now - feed.durationMs).toISOString();
  const minMagParam = feed.key === "week" ? "&minmag=2.0" : "";
  const url = `${EMSC_CONFIG.url}?format=json&starttime=${encodeURIComponent(startIso)}${minMagParam}&limit=1500`;
  const data = await fetchJsonExternal(url);
  const features = normalizeEmscFeatures(data);
  feedCache.emscByKey.set(feed.key, { fetchedAt: now, features });
  return features;
}

async function getGeoNetFeaturesCached(forceRefresh) {
  const now = Date.now();
  if (!forceRefresh && feedCache.geonet && now - feedCache.geonet.fetchedAt < CACHE_TTL_MS) {
    return feedCache.geonet.features;
  }
  const data = await fetchJsonExternal(GEONET_CONFIG.url, {
    headers: { Accept: "application/vnd.geo+json;version=2" }
  });
  const features = normalizeGeoNetFeatures(data);
  feedCache.geonet = { fetchedAt: now, features };
  return features;
}

export function saveLastLiveSnapshot(result) {
  try {
    const features = (result?.geojson?.features || []).slice(0, MAX_SNAPSHOT_FEATURES);
    const snapshot = {
      savedAt: result.nowMs || Date.now(),
      feedKey: result.feed?.key || "day",
      dataSource: result.dataSource || "combined",
      activeSources: Array.from(result.activeSources || ["usgs", "ipma", "emsc", "geonet"]),
      badge: result.badge || "USGS + IPMA + EMSC + GeoNet",
      stats: result.stats || {},
      geojson: {
        type: "FeatureCollection",
        features
      }
    };
    window.localStorage.setItem(STALE_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    /* ignore quota errors */
  }
}

export function loadLastLiveSnapshot() {
  try {
    const raw = window.localStorage.getItem(STALE_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.geojson?.features) || !parsed.geojson.features.length) {
      return null;
    }
    return {
      ...parsed,
      feed: USGS_FEEDS[parsed.feedKey] || USGS_FEEDS.day,
      activeSources: new Set(parsed.activeSources || ["usgs", "ipma", "emsc", "geonet"])
    };
  } catch {
    return null;
  }
}

const ALL_AGENCIES = ["usgs", "ipma", "emsc", "geonet"];
const AGENCY_LABELS = { usgs: "USGS", ipma: "IPMA", emsc: "EMSC", geonet: "GeoNet" };

export async function fetchUnifiedSeismicFeed({
  feedKey = "day",
  dataSource = "combined",
  activeSources = null,
  forceRefresh = false
} = {}) {
  const feed = USGS_FEEDS[feedKey] || USGS_FEEDS.day;
  const resolvedSet =
    activeSources instanceof Set && activeSources.size > 0
      ? new Set(activeSources)
      : dataSource === "combined" || !DATA_SOURCES[dataSource]
        ? new Set(ALL_AGENCIES)
        : new Set([dataSource]);

  const mode = resolvedSet.size === ALL_AGENCIES.length ? "combined" : Array.from(resolvedSet)[0];
  const needUsgs = resolvedSet.has("usgs");
  const needIpma = resolvedSet.has("ipma");
  const needEmsc = resolvedSet.has("emsc");
  const needGeoNet = resolvedSet.has("geonet");

  const [usgsRes, ipmaRes, emscRes, geonetRes] = await Promise.allSettled([
    needUsgs ? getUsgsFeaturesCached(feed, forceRefresh) : Promise.resolve([]),
    needIpma ? getIpmaFeaturesCached(forceRefresh) : Promise.resolve({ features: [] }),
    needEmsc ? getEmscFeaturesCached(feed, forceRefresh) : Promise.resolve([]),
    needGeoNet ? getGeoNetFeaturesCached(forceRefresh) : Promise.resolve([])
  ]);

  const usgsOk = !needUsgs || usgsRes.status === "fulfilled";
  const ipmaOk = !needIpma || ipmaRes.status === "fulfilled";
  const emscOk = !needEmsc || emscRes.status === "fulfilled";
  const geonetOk = !needGeoNet || geonetRes.status === "fulfilled";

  const anySuccess =
    (needUsgs && usgsOk) ||
    (needIpma && ipmaOk) ||
    (needEmsc && emscOk) ||
    (needGeoNet && geonetOk);
  if (!anySuccess) {
    throw (
      usgsRes.reason ||
      emscRes.reason ||
      ipmaRes.reason ||
      geonetRes.reason ||
      new Error("All seismic feeds unreachable")
    );
  }

  let partialWarning = null;
  if (resolvedSet.size > 1) {
    if (needIpma && !ipmaOk && needUsgs && usgsOk) partialWarning = "ipma_unavailable";
    else if (needUsgs && !usgsOk && needIpma && ipmaOk) partialWarning = "usgs_unavailable";
  }

  const nowMs = Date.now();
  const windowStartMs = nowMs - feed.durationMs;
  const windowEndMs = nowMs + 5 * 60 * 1000;

  const merged = mergeSeismicCatalogs({
    usgsFeatures: needUsgs && usgsOk ? usgsRes.value : [],
    ipmaFeatures: needIpma && ipmaOk ? ipmaRes.value.features : [],
    emscFeatures: needEmsc && emscOk ? emscRes.value : [],
    geonetFeatures: needGeoNet && geonetOk ? geonetRes.value : [],
    windowStartMs,
    windowEndMs,
    mode: resolvedSet.size > 1 ? "combined" : mode
  });

  const activeBadge = ALL_AGENCIES.filter((k) => resolvedSet.has(k))
    .map((k) => AGENCY_LABELS[k])
    .join(" + ");

  const result = {
    feed,
    dataSource: mode,
    activeSources: resolvedSet,
    badge: activeBadge,
    nowMs,
    partialWarning,
    stats: merged.stats,
    geojson: {
      type: "FeatureCollection",
      metadata: {
        generated: nowMs,
        source: activeBadge,
        period: feed.key,
        count: merged.features.length,
        stats: merged.stats
      },
      features: merged.features
    }
  };

  saveLastLiveSnapshot(result);
  return result;
}
