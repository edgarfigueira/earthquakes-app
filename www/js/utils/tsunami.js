/**
 * Didactic Tsunami Wave Propagation Physics:
 * - Linear shallow-water wave speed c = sqrt(g * H)
 * - Green's Law coastal shoaling amplification A2 / A1 = (H1 / H2)^(1/4)
 * - Isotropic arrival-time isochrones (15 min, 30 min, 1 h, 2 h, 3 h)
 */

const G = 9.81;
export const DEEP_OCEAN_DEPTH_M = 4000;
export const SHELF_DEPTH_M = 200;
export const COAST_DEPTH_M = 10;

export const DEEP_SPEED_MS = Math.sqrt(G * DEEP_OCEAN_DEPTH_M);
export const DEEP_SPEED_KMH = DEEP_SPEED_MS * 3.6;
export const SHELF_SPEED_KMH = Math.sqrt(G * SHELF_DEPTH_M) * 3.6;
export const GREEN_SHOALING_FACTOR = Math.pow(DEEP_OCEAN_DEPTH_M / COAST_DEPTH_M, 0.25);

export const TSUNAMI_ISOCHRONES_MIN = [15, 30, 60, 120, 180];

export function getTsunamiRadiusKm(minutes) {
  return (DEEP_SPEED_KMH * minutes) / 60;
}

export function assessTsunamiPotential(mag, depthKm, tsunamiFlag = 0) {
  const m = typeof mag === "number" && Number.isFinite(mag) ? mag : 0;
  const d = typeof depthKm === "number" && Number.isFinite(depthKm) ? depthKm : 10;

  if (tsunamiFlag === 1 || (m >= 7.0 && d <= 70)) return "high";
  if (m >= 5.5 && d <= 70) return "moderate";
  return "low";
}
