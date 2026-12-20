/**
 * Seismological Focal Mechanism ("Beachball") fetcher & lower-hemisphere stereographic renderer.
 */

import { fetchJsonExternal } from "../platform/httpClient.js";

const tensorCache = new Map();
const DEG2RAD = Math.PI / 180;

export async function fetchMomentTensor(detailUrl) {
  if (typeof detailUrl !== "string" || !detailUrl.startsWith("https://earthquake.usgs.gov/")) {
    return null;
  }
  if (tensorCache.has(detailUrl)) {
    return tensorCache.get(detailUrl);
  }

  try {
    const data = await fetchJsonExternal(detailUrl, { cache: "force-cache" });
    const mt = data?.properties?.products?.["moment-tensor"]?.[0]?.properties;
    if (!mt) {
      tensorCache.set(detailUrl, null);
      return null;
    }

    const s1 = Number(mt["nodal-plane-1-strike"]);
    const d1 = Number(mt["nodal-plane-1-dip"]);
    const r1 = Number(mt["nodal-plane-1-rake"]);
    const s2 = Number(mt["nodal-plane-2-strike"]);
    const d2 = Number(mt["nodal-plane-2-dip"]);
    const r2 = Number(mt["nodal-plane-2-rake"]);

    if (![s1, d1, r1].every(Number.isFinite)) {
      tensorCache.set(detailUrl, null);
      return null;
    }

    const result = {
      strike1: s1,
      dip1: d1,
      rake1: r1,
      strike2: Number.isFinite(s2) ? s2 : null,
      dip2: Number.isFinite(d2) ? d2 : null,
      rake2: Number.isFinite(r2) ? r2 : null
    };
    tensorCache.set(detailUrl, result);
    return result;
  } catch {
    return null;
  }
}

function faultAndSlipVectors(strikeDeg, dipDeg, rakeDeg) {
  const s = strikeDeg * DEG2RAD;
  const d = dipDeg * DEG2RAD;
  const r = rakeDeg * DEG2RAD;

  const n = [-Math.sin(d) * Math.sin(s), Math.sin(d) * Math.cos(s), -Math.cos(d)];
  const u = [
    Math.cos(r) * Math.cos(s) + Math.cos(d) * Math.sin(r) * Math.sin(s),
    Math.cos(r) * Math.sin(s) - Math.cos(d) * Math.sin(r) * Math.cos(s),
    -Math.sin(d) * Math.sin(r)
  ];
  return { n, u };
}

export function renderBeachballCanvas(canvas, tensor, fillColor = "#ea580c", strokeColor = "#1a1a19") {
  if (!canvas || !tensor) return;
  const size = 112;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const { n, u } = faultAndSlipVectors(tensor.strike1, tensor.dip1, tensor.rake1);
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.44;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  const cleanHex = fillColor.replace("#", "");
  const rCol = parseInt(cleanHex.slice(0, 2), 16) || 234;
  const gCol = parseInt(cleanHex.slice(2, 4), 16) || 88;
  const bCol = parseInt(cleanHex.slice(4, 6), 16) || 12;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px - cx) / R;
      const y = (cy - py) / R;
      const r2 = x * x + y * y;
      if (r2 > 1) continue;

      const sinTheta = Math.sqrt(r2) * Math.sqrt(Math.max(0, 2 - r2));
      const cosTheta = 1 - r2;
      const phi = Math.atan2(x, y);

      const rayN = sinTheta * Math.cos(phi);
      const rayE = sinTheta * Math.sin(phi);
      const rayD = cosTheta;

      const dotN = rayN * n[0] + rayE * n[1] + rayD * n[2];
      const dotU = rayN * u[0] + rayE * u[1] + rayD * u[2];
      const polarity = dotN * dotU;

      const idx = (py * size + px) * 4;
      if (polarity >= 0) {
        data[idx] = rCol;
        data[idx + 1] = gCol;
        data[idx + 2] = bCol;
        data[idx + 3] = 235;
      } else {
        data[idx] = 250;
        data[idx + 1] = 250;
        data[idx + 2] = 248;
        data[idx + 3] = 240;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();
}
