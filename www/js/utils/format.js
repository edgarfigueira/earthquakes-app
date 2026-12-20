/**
 * Locale-aware formatting, relative time across 8 languages,
 * distance formatting, and safe HTML escaping utilities.
 */

import { getLocale, t } from "../i18n/index.js";
import { getSlipTypeInfo } from "./cartography.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function translateSlipType(raw) {
  return getSlipTypeInfo(raw).label;
}

export function formatLocalDateTime(ts) {
  if (!Number.isFinite(ts)) return "—";
  return new Date(ts).toLocaleString(getLocale(), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatUtcDateTime(ts) {
  if (!Number.isFinite(ts)) return "—";
  const d = new Date(ts);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mi} UTC`;
}

export function formatShortUtc(ts) {
  if (!Number.isFinite(ts)) return "—";
  const d = new Date(ts);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mi}`;
}

export function formatRelativeTime(ts) {
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.round((ts - Date.now()) / 1000);
  try {
    const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: "auto" });
    if (Math.abs(diffSec) < 60) return rtf.format(diffSec, "second");
    const diffMin = Math.round(diffSec / 60);
    if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
    const diffHr = Math.round(diffMin / 60);
    if (Math.abs(diffHr) < 48) return rtf.format(diffHr, "hour");
    const diffDays = Math.round(diffHr / 24);
    return rtf.format(diffDays, "day");
  } catch {
    return t("detail_utc_time");
  }
}

export function formatInt(n) {
  return new Intl.NumberFormat(getLocale()).format(n);
}

export function formatDistanceKm(km) {
  if (!Number.isFinite(km) || km < 0) return "—";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${formatInt(Math.round(km))} km`;
}
