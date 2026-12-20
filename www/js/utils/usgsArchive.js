/**
 * USGS ComCat Archive & Rich Event Products Adapter (via CORS-safe httpClient).
 */

import { fetchJsonExternal } from "../platform/httpClient.js";
import { normalizeUsgsFeatures } from "./seismicFeeds.js";

const USGS_QUERY_API = "https://earthquake.usgs.gov/fdsnws/event/1/query";

const productCache = new Map();
const assetCache = new Map();

export function getPresetTimeRange(preset, customStartYear, customEndYear) {
  const now = new Date();
  const nowIso = now.toISOString();
  const currentYear = now.getUTCFullYear();

  if (preset === "1y") {
    const start = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    return { startIso: start.toISOString(), endIso: nowIso };
  }
  if (preset === "10y") {
    const start = new Date(Date.UTC(currentYear - 10, now.getUTCMonth(), now.getUTCDate()));
    return { startIso: start.toISOString(), endIso: nowIso };
  }
  if (preset === "2000") {
    return { startIso: "2000-01-01T00:00:00Z", endIso: nowIso };
  }
  if (preset === "1900") {
    return { startIso: "1900-01-01T00:00:00Z", endIso: nowIso };
  }

  const sYear = Math.max(1900, Math.min(currentYear, Number(customStartYear) || 2000));
  const eYear = Math.max(sYear, Math.min(currentYear, Number(customEndYear) || currentYear));
  const endIso = eYear >= currentYear ? nowIso : `${eYear}-12-31T23:59:59Z`;
  return {
    startIso: `${sYear}-01-01T00:00:00Z`,
    endIso
  };
}

export async function fetchHistoricalUsgsCatalog({
  preset = "10y",
  startYear = 2016,
  endYear = new Date().getUTCFullYear(),
  minMag = 6.5,
  scope = "global",
  bounds = null,
  limit = 500
} = {}) {
  const { startIso, endIso } = getPresetTimeRange(preset, startYear, endYear);
  const params = new URLSearchParams({
    format: "geojson",
    starttime: startIso,
    endtime: endIso,
    minmagnitude: String(minMag),
    limit: String(limit),
    orderby: "magnitude"
  });

  if (scope === "viewport" && bounds) {
    const south = Math.max(-90, Number(bounds.getSouth()));
    const north = Math.min(90, Number(bounds.getNorth()));
    const west = Math.max(-180, Number(bounds.getWest()));
    const east = Math.min(180, Number(bounds.getEast()));
    if (
      Number.isFinite(south) &&
      Number.isFinite(north) &&
      Number.isFinite(west) &&
      Number.isFinite(east) &&
      north > south &&
      east > west
    ) {
      params.set("minlatitude", south.toFixed(3));
      params.set("maxlatitude", north.toFixed(3));
      params.set("minlongitude", west.toFixed(3));
      params.set("maxlongitude", east.toFixed(3));
    }
  }

  const url = `${USGS_QUERY_API}?${params.toString()}`;
  const data = await fetchJsonExternal(url, { timeoutMs: 20000 });
  const normalized = normalizeUsgsFeatures(Array.isArray(data?.features) ? data.features : []);

  let minTime = Date.parse(startIso);
  let maxTime = Date.parse(endIso);
  if (normalized.length > 0) {
    const times = normalized
      .map((f) => f.properties?.time)
      .filter((t) => typeof t === "number" && Number.isFinite(t));
    if (times.length > 0) {
      minTime = Math.min(...times);
      maxTime = Math.max(...times);
    }
  }
  if (!Number.isFinite(minTime) || !Number.isFinite(maxTime) || maxTime <= minTime) {
    maxTime = Date.now();
    minTime = maxTime - 365 * 24 * 60 * 60 * 1000;
  }

  return {
    geojson: { type: "FeatureCollection", features: normalized },
    totalMatched: Number(data?.metadata?.count ?? normalized.length),
    minTime,
    maxTime,
    nowMs: Date.now()
  };
}

export async function fetchUsgsEventProducts(eventId) {
  if (!eventId || typeof eventId !== "string") return null;
  if (productCache.has(eventId)) return productCache.get(eventId);

  const promise = (async () => {
    try {
      const url = `${USGS_QUERY_API}?eventid=${encodeURIComponent(eventId)}&format=geojson`;
      const feature = await fetchJsonExternal(url);
      const products = feature?.properties?.products || {};

      const pagerItem = products.losspager?.[0];
      const pager = pagerItem
        ? {
            alertlevel: pagerItem.properties?.alertlevel || null,
            maxmmi: pagerItem.properties?.maxmmi ? Number(pagerItem.properties.maxmmi) : null
          }
        : null;

      const gfItem = products["ground-failure"]?.[0];
      const groundFailure = gfItem
        ? {
            landslideAlert: gfItem.properties?.["landslide-alert"] || null,
            liquefactionAlert: gfItem.properties?.["liquefaction-alert"] || null
          }
        : null;

      const oafItem = products.oaf?.[0];
      const oaf = oafItem
        ? {
            available: true,
            url: `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(eventId)}/oaf/executive`
          }
        : null;

      const smItem = products.shakemap?.[0];
      const contents = smItem?.contents || {};
      const mmiContoursUrl =
        contents["download/cont_mi.json"]?.url ||
        contents["download/cont_mmi.json"]?.url ||
        null;
      const pgaContoursUrl = contents["download/cont_pga.json"]?.url || null;
      const ruptureUrl = contents["download/rupture.json"]?.url || null;
      const shakemap =
        mmiContoursUrl || pgaContoursUrl || ruptureUrl
          ? {
              mmiContoursUrl,
              pgaContoursUrl,
              ruptureUrl,
              maxmmi: smItem.properties?.maxmmi ? Number(smItem.properties.maxmmi) : null
            }
          : null;

      if (!pager && !groundFailure && !oaf && !shakemap) return null;
      return { eventId, pager, groundFailure, oaf, shakemap };
    } catch {
      return null;
    }
  })();

  productCache.set(eventId, promise);
  return promise;
}

export async function fetchJsonAsset(url) {
  if (!url) return null;
  if (assetCache.has(url)) return assetCache.get(url);
  const promise = fetchJsonExternal(url, { timeoutMs: 20000 });
  assetCache.set(url, promise);
  return promise;
}

export function getMmiColor(mmi) {
  const v = Number(mmi);
  if (!Number.isFinite(v)) return "#64748b";
  if (v >= 9) return "#991b1b";
  if (v >= 8) return "#dc2626";
  if (v >= 7) return "#ea580c";
  if (v >= 6) return "#f59e0b";
  if (v >= 5) return "#eab308";
  if (v >= 4) return "#22c55e";
  if (v >= 3) return "#0ea5e9";
  return "#64748b";
}
