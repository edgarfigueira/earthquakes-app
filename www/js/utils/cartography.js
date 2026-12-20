/**
 * Cartographic math, basemap-adaptive symbology, localized seismic/tectonic metadata,
 * and client-side geodesic / spherical-area / point-in-polygon spatial analysis.
 */

import {
  ADAPTIVE_PALETTES,
  BASEMAPS,
  FAULT_CATALOG_INFO,
  MAG_CLASSES
} from "../config.js";
import { pickLocalized, t } from "../i18n/index.js";
import {
  CATALOG_REGIONS_I18N,
  MAG_TYPE_I18N,
  PLATES_I18N,
  SLIP_I18N,
  WC_REGIMES_I18N
} from "../i18n/translations-science.js";

const EARTH_RADIUS_KM = 6371;
export const EARTH_SURFACE_KM2 = 510072000;
const DEG2RAD = Math.PI / 180;

/* ---------- Adaptive Basemap Palette Resolution ---------- */

export function getActivePalette(basemapId = "light") {
  const bm = BASEMAPS[basemapId] || BASEMAPS.light;
  const key = bm.paletteKey || "light";
  const base = ADAPTIVE_PALETTES[key] || ADAPTIVE_PALETTES.light;
  return {
    ...base,
    label: t(`palette_${key}`)
  };
}

export function getEffectivePlateColor(basemapId, customColor) {
  return customColor || getActivePalette(basemapId).plate;
}

export function getEffectiveFaultColor(basemapId, customColor) {
  return customColor || getActivePalette(basemapId).fault;
}

/* ---------- Magnitude, Depth & Energy Physics ---------- */

export function safeMagnitude(mag) {
  return typeof mag === "number" && Number.isFinite(mag) ? mag : 0;
}

export function getMagClassDescriptor(mag, basemapId = "light") {
  const m = safeMagnitude(mag);
  const palette = getActivePalette(basemapId);
  let match = MAG_CLASSES[MAG_CLASSES.length - 1];
  for (const cls of MAG_CLASSES) {
    if (m >= cls.min && m < cls.max) {
      match = cls;
      break;
    }
  }
  const colorEntry = palette.magColors[match.id] || palette.magColors[0];
  return {
    ...match,
    color: colorEntry.color,
    textDark: colorEntry.textDark
  };
}

export function getMagnitudeColor(mag, basemapId = "light") {
  return getMagClassDescriptor(mag, basemapId).color;
}

export function getMagnitudeClassId(mag) {
  const m = safeMagnitude(mag);
  for (const cls of MAG_CLASSES) {
    if (m >= cls.min && m < cls.max) return cls.id;
  }
  return MAG_CLASSES[MAG_CLASSES.length - 1].id;
}

export function getMagnitudeRadius(mag, { compact = false } = {}) {
  const m = Math.max(0, safeMagnitude(mag));
  if (compact) {
    const raw = 1.15 * Math.pow(1.28, m);
    return Math.max(3, Math.min(13, Number(raw.toFixed(1))));
  }
  const raw = 2.6 * Math.pow(1.46, m);
  return Math.max(3.6, Math.min(34, Number(raw.toFixed(1))));
}

export function getMagTypeDescription(magType) {
  const key = String(magType || "").trim().toLowerCase();
  const entry = MAG_TYPE_I18N[key];
  return entry ? pickLocalized(entry, "") : null;
}

export function getDepthInfo(depthKm) {
  if (typeof depthKm !== "number" || !Number.isFinite(depthKm)) {
    return {
      label: t("depth_unknown"),
      category: "unknown",
      formatted: "—",
      note: ""
    };
  }
  const formatted = `${depthKm.toFixed(1)} km`;
  if (depthKm < 70) {
    return {
      label: t("depth_shallow"),
      category: "shallow",
      formatted,
      note: t("depth_shallow_note")
    };
  }
  if (depthKm < 300) {
    return {
      label: t("depth_intermediate"),
      category: "intermediate",
      formatted,
      note: t("depth_intermediate_note")
    };
  }
  return {
    label: t("depth_deep"),
    category: "deep",
    formatted,
    note: t("depth_deep_note")
  };
}

export function getDepthColor(depthKm, basemapId = "light") {
  const palette = getActivePalette(basemapId);
  const { category } = getDepthInfo(depthKm);
  return palette.depthColors[category] || palette.depthColors.unknown;
}

export function getEarthquakeFillColor(feature, basemapId, eqColorConfig) {
  const mode = eqColorConfig?.mode || "magnitude";
  if (mode === "custom" && eqColorConfig?.customColor) {
    return eqColorConfig.customColor;
  }
  if (mode === "depth") {
    const depthKm = feature?.geometry?.coordinates?.[2];
    return getDepthColor(depthKm, basemapId);
  }
  return getMagnitudeColor(feature?.properties?.mag, basemapId);
}

export function estimateSeismicEnergy(mag) {
  if (typeof mag !== "number" || !Number.isFinite(mag)) return null;
  const joules = Math.pow(10, 4.8 + 1.5 * mag);
  const tonsTnt = joules / 4.184e9;

  let tntLabel;
  if (tonsTnt < 0.001) {
    tntLabel = `${(tonsTnt * 1e6).toFixed(0)} g TNT`;
  } else if (tonsTnt < 1) {
    tntLabel = `${(tonsTnt * 1000).toFixed(1)} kg TNT`;
  } else if (tonsTnt < 1000) {
    tntLabel = `${tonsTnt.toFixed(tonsTnt < 10 ? 1 : 0)} t TNT`;
  } else if (tonsTnt < 1e6) {
    tntLabel = `${(tonsTnt / 1000).toFixed(1)} kt TNT`;
  } else {
    tntLabel = `${(tonsTnt / 1e6).toFixed(2)} Mt TNT`;
  }

  return {
    joules,
    joulesSci: joules.toExponential(1),
    tntLabel
  };
}

const WC_COEFFS = {
  normal: { a: 4.86, b: 1.32 },
  reverse: { a: 5.0, b: 1.22 },
  "strike-slip": { a: 5.16, b: 1.12 },
  all: { a: 5.08, b: 1.16 }
};

export function estimateFaultMaxMagnitude(lengthKm, rawSlipType) {
  if (!Number.isFinite(lengthKm) || lengthKm < 1) return null;
  const slipInfo = getSlipTypeInfo(rawSlipType);
  const group = slipInfo.wcGroup || "all";
  const coeff = WC_COEFFS[group] || WC_COEFFS.all;

  const isMegafault = lengthKm > 500;
  const effectiveL = Math.min(lengthKm, 500);
  const mw = Math.min(9.5, coeff.a + coeff.b * Math.log10(effectiveL));
  const regimeLabel = pickLocalized(WC_REGIMES_I18N[group] || WC_REGIMES_I18N.all, "");

  return {
    mw: Number(mw.toFixed(1)),
    formula: `Mw = ${coeff.a.toFixed(2)} + ${coeff.b.toFixed(2)}·log₁₀(L)`,
    regimeLabel,
    isMegafault
  };
}

export function shouldUseDarkText(hex) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6;
}

/* ---------- Localized Domain Metadata Lookups ---------- */

export function getPlateContext(plateName) {
  const cleaned = String(plateName || "").trim();
  const entry = PLATES_I18N[cleaned];
  if (entry) {
    return {
      namePt: pickLocalized(entry.name, cleaned),
      crust: pickLocalized(entry.crust, ""),
      summary: pickLocalized(entry.summary, "")
    };
  }
  return {
    namePt: cleaned || t("detail_plate_prefix"),
    crust: "",
    summary: ""
  };
}

export function translatePlateName(raw) {
  return getPlateContext(raw).namePt;
}

export function getSlipTypeInfo(rawSlip) {
  const cleaned = String(rawSlip || "").trim();
  if (!cleaned) {
    return {
      label: pickLocalized({
        pt: "Não especificado",
        es: "No especificado",
        en: "Unspecified",
        de: "Nicht angegeben",
        fr: "Non spécifié",
        it: "Non specificato",
        no: "Ikke spesifisert",
        zh: "未指定"
      }),
      regime: "",
      wcGroup: "all",
      description: ""
    };
  }
  let entry = SLIP_I18N[cleaned];
  if (entry?.alias) {
    entry = SLIP_I18N[entry.alias];
  }
  if (entry) {
    return {
      label: pickLocalized(entry.label, cleaned),
      regime: pickLocalized(entry.regime, ""),
      wcGroup: entry.wcGroup || "all",
      description: pickLocalized(entry.desc, "")
    };
  }
  return {
    label: cleaned,
    regime: "",
    wcGroup: "all",
    description: ""
  };
}

export function getFaultCatalogInfo(catalogName) {
  const cleaned = String(catalogName || "").trim();
  if (!cleaned) return null;
  const base = FAULT_CATALOG_INFO[cleaned];
  const reg = CATALOG_REGIONS_I18N[cleaned];
  return {
    fullName: base?.fullName || cleaned,
    region: reg ? pickLocalized(reg, base?.region || "") : base?.region || ""
  };
}

/* ---------- Impact Zone & Coordinates ---------- */

export function getImpactRadiusKm(mag) {
  const m = Math.max(0, safeMagnitude(mag));
  return Math.max(3, Math.round(2.5 * Math.pow(2, m)));
}

export function computeNorthEndpoint(lat, lng, km) {
  const deltaLat = km / 111.32;
  const endLat = Math.max(-84.5, Math.min(84.5, lat + deltaLat));
  return [endLat, lng];
}

export function formatCoords(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "—";
  const normLng = ((((lng + 180) % 360) + 360) % 360) - 180;
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = normLng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(normLng).toFixed(2)}° ${lngDir}`;
}

/* ---------- Client-Side Geodesic, Spherical Area & Spatial Analysis ---------- */

export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLng = (lng2 - lng1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) *
      Math.cos(lat2 * DEG2RAD) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeLineLengthKm(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const [lng1, lat1] = coords[i - 1];
    const [lng2, lat2] = coords[i];
    if (
      Number.isFinite(lat1) &&
      Number.isFinite(lng1) &&
      Number.isFinite(lat2) &&
      Number.isFinite(lng2)
    ) {
      total += haversineKm(lat1, lng1, lat2, lng2);
    }
  }
  return total;
}

export function computeLineMidpoint(coords) {
  if (!Array.isArray(coords) || coords.length === 0) return null;
  const mid = coords[Math.floor(coords.length / 2)];
  return Array.isArray(mid) && mid.length >= 2 ? [mid[1], mid[0]] : null;
}

export function computeGeometryBoundaryKm(geometry) {
  if (!geometry) return 0;
  if (geometry.type === "Polygon") {
    return (geometry.coordinates || []).reduce(
      (acc, ring) => acc + computeLineLengthKm(ring),
      0
    );
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates || []).reduce(
      (acc, poly) =>
        acc + poly.reduce((sum, ring) => sum + computeLineLengthKm(ring), 0),
      0
    );
  }
  return 0;
}

export function computeRingAreaKm2(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let sum = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[(i + 1) % n];
    sum +=
      (lng2 - lng1) *
      DEG2RAD *
      (2 + Math.sin(lat1 * DEG2RAD) + Math.sin(lat2 * DEG2RAD));
  }
  return Math.abs((sum * EARTH_RADIUS_KM * EARTH_RADIUS_KM) / 2);
}

export function computeGeometryAreaKm2(geometry) {
  if (!geometry) return 0;
  if (geometry.type === "Polygon") {
    const rings = geometry.coordinates || [];
    if (!rings.length) return 0;
    const outer = computeRingAreaKm2(rings[0]);
    const holes = rings.slice(1).reduce((s, r) => s + computeRingAreaKm2(r), 0);
    return Math.max(0, outer - holes);
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates || []).reduce((acc, poly) => {
      if (!poly?.length) return acc;
      const outer = computeRingAreaKm2(poly[0]);
      const holes = poly.slice(1).reduce((s, r) => s + computeRingAreaKm2(r), 0);
      return acc + Math.max(0, outer - holes);
    }, 0);
  }
  return 0;
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0],
      yi = ring[i][1];
    const xj = ring[j][0],
      yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonRings(lng, lat, rings) {
  if (!Array.isArray(rings) || rings.length === 0) return false;
  if (!pointInRing(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

export function pointInGeoJsonPolygon(lng, lat, geometry) {
  if (!geometry) return false;
  if (geometry.type === "Polygon") {
    return pointInPolygonRings(lng, lat, geometry.coordinates);
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates || []).some((poly) =>
      pointInPolygonRings(lng, lat, poly)
    );
  }
  return false;
}

export function getFaultRegimeGroup(rawSlipType) {
  const s = String(rawSlipType || "").toLowerCase();
  if (!s) return "other";
  if (s.includes("-")) return "oblique";
  if (s.includes("reverse") || s.includes("subduction") || s.includes("thrust")) {
    return "reverse";
  }
  if (s.includes("normal")) return "normal";
  if (
    s.includes("dextral") ||
    s.includes("sinistral") ||
    s.includes("strike") ||
    s.includes("transform")
  ) {
    return "strike-slip";
  }
  return "other";
}

export function isPointNearLine(qLng, qLat, lineCoords, radiusKm = 100) {
  if (!Array.isArray(lineCoords) || !lineCoords.length) return false;
  const step = Math.max(1, Math.floor(lineCoords.length / 40));
  for (let i = 0; i < lineCoords.length; i += step) {
    const [vLng, vLat] = lineCoords[i];
    if (haversineKm(qLat, qLng, vLat, vLng) <= radiusKm) {
      return true;
    }
  }
  return false;
}

export function countQuakesNearLine(features, lineCoords, radiusKm = 100) {
  if (!Array.isArray(features) || !Array.isArray(lineCoords) || !lineCoords.length) {
    return { count: 0, maxMag: null };
  }

  let minLat = Infinity,
    maxLat = -Infinity,
    minLng = Infinity,
    maxLng = -Infinity;
  for (const [lng, lat] of lineCoords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const padDeg = radiusKm / 100 + 0.5;
  minLat -= padDeg;
  maxLat += padDeg;
  minLng -= padDeg;
  maxLng += padDeg;

  let count = 0;
  let maxMag = null;

  for (const ft of features) {
    const c = ft?.geometry?.coordinates;
    if (!Array.isArray(c) || c.length < 2) continue;
    const [qLng, qLat] = c;
    if (qLat < minLat || qLat > maxLat || qLng < minLng || qLng > maxLng) continue;

    if (isPointNearLine(qLng, qLat, lineCoords, radiusKm)) {
      count++;
      const m = ft.properties?.mag;
      if (typeof m === "number" && (maxMag === null || m > maxMag)) {
        maxMag = m;
      }
    }
  }
  return { count, maxMag };
}
