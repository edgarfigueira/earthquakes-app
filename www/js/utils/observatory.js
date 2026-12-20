/**
 * Observatory analytics:
 * - Spatiotemporal seismic swarm detector
 * - Cumulative radiated energy (Gutenberg–Richter)
 * - Transect projection for 2D Wadati–Benioff depth cross-sections
 * - Nearest active fault geodesic lookup
 * - Gentle Web Audio seismic sonification
 */

import { haversineKm, safeMagnitude } from "./cartography.js";
import { translateSlipType } from "./format.js";

const DEG2RAD = Math.PI / 180;
const KM_PER_DEG_LAT = 111.32;

/**
 * Detect the most active seismic swarm/cluster in `features` within `radiusKm`.
 */
export function detectSeismicSwarm(
  features,
  { radiusKm = 35, minEvents = 5 } = {}
) {
  if (!Array.isArray(features) || features.length < minEvents) return null;

  const pts = [];
  for (const f of features) {
    const c = f?.geometry?.coordinates;
    if (!Array.isArray(c) || c.length < 2) continue;
    const [lng, lat] = c;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    pts.push({ f, lat, lng, mag: safeMagnitude(f.properties?.mag) });
  }
  if (pts.length < minEvents) return null;

  const visited = new Set();
  let bestCluster = null;

  // Grid bucket ~0.4 deg for fast neighbor lookup
  const grid = new Map();
  const cellKey = (lat, lng) => `${Math.floor(lat / 0.4)},${Math.floor(lng / 0.4)}`;
  for (let i = 0; i < pts.length; i++) {
    const k = cellKey(pts[i].lat, pts[i].lng);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }

  for (let i = 0; i < pts.length; i++) {
    if (visited.has(i)) continue;
    const p = pts[i];
    const baseLatCell = Math.floor(p.lat / 0.4);
    const baseLngCell = Math.floor(p.lng / 0.4);

    const neighbors = [];
    for (let dLat = -1; dLat <= 1; dLat++) {
      for (let dLng = -1; dLng <= 1; dLng++) {
        const bucket = grid.get(`${baseLatCell + dLat},${baseLngCell + dLng}`);
        if (!bucket) continue;
        for (const j of bucket) {
          if (haversineKm(p.lat, p.lng, pts[j].lat, pts[j].lng) <= radiusKm) {
            neighbors.push(j);
          }
        }
      }
    }

    if (neighbors.length >= minEvents) {
      for (const j of neighbors) visited.add(j);
      if (!bestCluster || neighbors.length > bestCluster.indices.length) {
        bestCluster = { indices: neighbors };
      }
    }
  }

  if (!bestCluster) return null;

  let sumLat = 0;
  let sumLng = 0;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let maxMag = -Infinity;
  let repPlace = "";

  for (const idx of bestCluster.indices) {
    const item = pts[idx];
    sumLat += item.lat;
    sumLng += item.lng;
    if (item.lat < minLat) minLat = item.lat;
    if (item.lat > maxLat) maxLat = item.lat;
    if (item.lng < minLng) minLng = item.lng;
    if (item.lng > maxLng) maxLng = item.lng;
    if (item.mag >= maxMag) {
      maxMag = item.mag;
      repPlace = item.f.properties?.localPlace || item.f.properties?.place || "";
    }
  }

  const n = bestCluster.indices.length;
  const shortPlace = repPlace
    .replace(/^\d+\s*km\s+[A-Z]+\s+of\s+/i, "")
    .split(",")[0]
    .trim();

  const clusterFeatures = bestCluster.indices.map((idx) => pts[idx].f);
  const bInfo = estimateBValue(clusterFeatures);

  return {
    count: n,
    maxMag: Number.isFinite(maxMag) ? maxMag : 0,
    bValue: bInfo ? bInfo.bValue : null,
    center: [sumLat / n, sumLng / n],
    bounds: [
      [minLat - 0.15, minLng - 0.15],
      [maxLat + 0.15, maxLng + 0.15]
    ],
    label: shortPlace || "Swarm"
  };
}

/**
 * Estimate Gutenberg–Richter b-value using Aki (1965) Maximum Likelihood:
 *   b = log10(e) / (meanMag - (Mc - deltaM / 2))
 */
export function estimateBValue(features, { minEvents = 8 } = {}) {
  const mags = [];
  for (const f of features || []) {
    const m = f?.properties?.mag;
    if (typeof m === "number" && Number.isFinite(m) && m >= 0) mags.push(m);
  }
  if (mags.length < minEvents) return null;

  // Use 25th percentile or min mag as completeness proxy for quick diagnostic
  const sorted = [...mags].sort((a, b) => a - b);
  const mc = sorted[Math.floor(sorted.length * 0.2)];
  const above = sorted.filter((m) => m >= mc);
  if (above.length < minEvents) return null;

  const mean = above.reduce((s, m) => s + m, 0) / above.length;
  const denom = mean - (mc - 0.05);
  if (denom <= 0.08) return null;

  const bValue = Math.LOG10E / denom;
  if (!Number.isFinite(bValue) || bValue < 0.2 || bValue > 3.5) return null;
  return { bValue: Number(bValue.toFixed(2)), mc, n: above.length };
}

/**
 * Compute cumulative Gutenberg–Richter radiated energy across features.
 */
export function computeTotalRadiatedEnergy(features) {
  if (!Array.isArray(features) || !features.length) {
    return { joules: 0, tntLabel: "0 kg TNT" };
  }
  let totalJ = 0;
  for (const f of features) {
    const m = f?.properties?.mag;
    if (typeof m === "number" && Number.isFinite(m)) {
      totalJ += Math.pow(10, 4.8 + 1.5 * m);
    }
  }
  const tonsTnt = totalJ / 4.184e9;
  let tntLabel;
  if (tonsTnt >= 1e6) tntLabel = `${(tonsTnt / 1e6).toFixed(1)} Mt TNT`;
  else if (tonsTnt >= 1e3) tntLabel = `${(tonsTnt / 1e3).toFixed(1)} kt TNT`;
  else if (tonsTnt >= 1) tntLabel = `${tonsTnt.toFixed(1)} t TNT`;
  else tntLabel = `${Math.max(1, Math.round(tonsTnt * 1000))} kg TNT`;

  return { joules: totalJ, tntLabel };
}

/**
 * Project point (lat, lng) onto a multi-vertex transect polyline.
 */
export function projectPointToPolyline(lat, lng, vertices) {
  if (!Array.isArray(vertices) || vertices.length < 2) return null;

  let cumKm = 0;
  let best = null;

  for (let i = 0; i < vertices.length - 1; i++) {
    const a = vertices[i];
    const b = vertices[i + 1];
    const meanLat = ((a.lat + b.lat) / 2) * DEG2RAD;
    const kmPerDegLon = KM_PER_DEG_LAT * Math.cos(meanLat);

    const bx = (b.lng - a.lng) * kmPerDegLon;
    const by = (b.lat - a.lat) * KM_PER_DEG_LAT;
    const segLen = Math.hypot(bx, by);
    if (segLen < 0.5) continue;

    const px = (lng - a.lng) * kmPerDegLon;
    const py = (lat - a.lat) * KM_PER_DEG_LAT;
    const rawAlong = (px * bx + py * by) / segLen;
    const clampedAlong = Math.max(0, Math.min(segLen, rawAlong));

    const cx = (clampedAlong / segLen) * bx;
    const cy = (clampedAlong / segLen) * by;
    const perpKm = Math.hypot(px - cx, py - cy);

    if (!best || perpKm < best.perpKm) {
      best = { alongKm: cumKm + rawAlong, perpKm, segIdx: i };
    }
    cumKm += segLen;
  }

  if (!best || cumKm < 1) return null;
  return { alongKm: best.alongKm, perpKm: best.perpKm, totalKm: cumKm };
}

/**
 * Interpolate geographic (lat, lng) at `targetKm` along a multi-vertex polyline.
 */
export function interpolateAlongPolyline(vertices, targetKm) {
  if (!Array.isArray(vertices) || vertices.length < 2) return null;
  let cumKm = 0;
  for (let i = 0; i < vertices.length - 1; i++) {
    const a = vertices[i];
    const b = vertices[i + 1];
    const segLen = haversineKm(a.lat, a.lng, b.lat, b.lng);
    if (targetKm <= cumKm + segLen || i === vertices.length - 2) {
      const ratio = segLen > 0 ? Math.max(0, Math.min(1, (targetKm - cumKm) / segLen)) : 0;
      return {
        lat: a.lat + (b.lat - a.lat) * ratio,
        lng: a.lng + (b.lng - a.lng) * ratio
      };
    }
    cumKm += segLen;
  }
  return null;
}

/**
 * Build a +/- `halfWidthKm` corridor polygon around a multi-vertex polyline.
 */
export function buildCorridorPolygon(vertices, halfWidthKm = 100) {
  if (!Array.isArray(vertices) || vertices.length < 2) return [];
  const leftSide = [];
  const rightSide = [];

  for (let i = 0; i < vertices.length; i++) {
    const curr = vertices[i];
    const prev = vertices[Math.max(0, i - 1)];
    const next = vertices[Math.min(vertices.length - 1, i + 1)];

    const meanLat = curr.lat * DEG2RAD;
    const kmPerDegLon = Math.max(1e-4, KM_PER_DEG_LAT * Math.cos(meanLat));

    const dx = (next.lng - prev.lng) * kmPerDegLon;
    const dy = (next.lat - prev.lat) * KM_PER_DEG_LAT;
    const len = Math.hypot(dx, dy) || 1;

    // Perpendicular unit vector in local km
    const nx = -dy / len;
    const ny = dx / len;

    const dLat = (ny * halfWidthKm) / KM_PER_DEG_LAT;
    const dLng = (nx * halfWidthKm) / kmPerDegLon;

    leftSide.push([curr.lat + dLat, curr.lng + dLng]);
    rightSide.push([curr.lat - dLat, curr.lng - dLng]);
  }

  return [...leftSide, ...rightSide.reverse()];
}

/**
 * Find the nearest active fault from `faultFeatures` to `(lat, lng)` within `maxRadiusKm`.
 */
export function findNearestFault(lat, lng, faultFeatures, maxRadiusKm = 500) {
  if (!Array.isArray(faultFeatures) || !faultFeatures.length) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const padDeg = maxRadiusKm / 100 + 0.5;
  let bestDist = Infinity;
  let bestFeature = null;

  for (const ft of faultFeatures) {
    const coords = ft?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;

    // Quick coarse check
    let minD = Infinity;
    const step = Math.max(1, Math.floor(coords.length / 24));
    for (let i = 0; i < coords.length; i += step) {
      const [vLng, vLat] = coords[i];
      if (Math.abs(vLat - lat) > padDeg || Math.abs(vLng - lng) > padDeg * 1.4) {
        continue;
      }
      const d = haversineKm(lat, lng, vLat, vLng);
      if (d < minD) minD = d;
    }

    if (minD < bestDist) {
      bestDist = minD;
      bestFeature = ft;
    }
  }

  if (!bestFeature || bestDist > maxRadiusKm) return null;
  const p = bestFeature.properties || {};
  const name =
    String(p.name || "").trim() ||
    (p.catalog_id ? `Falha ${String(p.catalog_id).trim()}` : "Falha ativa");

  return {
    distanceKm: Math.round(bestDist),
    name,
    slipType: translateSlipType(p.slip_type)
  };
}

/**
 * Play a clear, pleasant multi-harmonic Web Audio seismic notification chime
 * scaled by magnitude & depth (deeper = warmer/lower; M >= 4.0 = resonant double-tone).
 */
let sharedAudioCtx = null;

export function unlockSeismicAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playSeismicChime(mag = 3.5, depthKm = 15, { repeats = 3 } = {}) {
  try {
    const ctx = unlockSeismicAudio();
    if (!ctx) return;

    const clampedMag = Number.isFinite(Number(mag)) ? Math.max(0.5, Math.min(9.5, Number(mag))) : 3.5;
    const depthFactor = Math.min(1, Math.max(0, (Number(depthKm) || 15) / 300));

    const rootFreq = 540 - depthFactor * 200 + Math.min(180, Math.max(0, (clampedMag - 2) * 28));
    const peakGain = Math.min(0.22, 0.14 + Math.max(0, clampedMag - 2.5) * 0.018);
    const hasSecondTone = clampedMag >= 4.0;
    const repeatCount = Math.max(1, Math.min(5, Math.round(Number(repeats) || 3)));
    const repeatStepSec = hasSecondTone ? 0.78 : 0.58;

    const scheduleNote = (freq, startTime, duration, gainLevel, waveType = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = waveType;
      osc.frequency.setValueAtTime(freq, startTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, startTime + duration);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(gainLevel, startTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    };

    const baseStart = ctx.currentTime + 0.01;
    for (let i = 0; i < repeatCount; i++) {
      const t0 = baseStart + i * repeatStepSec;
      scheduleNote(rootFreq, t0, 0.46, peakGain, "sine");
      scheduleNote(rootFreq * 1.5, t0, 0.32, peakGain * 0.32, "triangle");

      if (hasSecondTone) {
        const secondFreq = clampedMag >= 5.5 ? rootFreq * 1.334 : rootFreq * 1.25;
        scheduleNote(secondFreq, t0 + 0.16, 0.54, peakGain * 0.92, "sine");
        scheduleNote(secondFreq * 1.5, t0 + 0.16, 0.36, peakGain * 0.28, "triangle");
      }
    }
  } catch {
    /* ignore audio restrictions */
  }
}
