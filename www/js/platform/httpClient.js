/**
 * CORS-resilient HTTP client for external GIS & seismic APIs:
 * - Inside Capacitor native Android/iOS: calls native `CapacitorHttp.request` so
 *   IPMA, GeoNet (custom Accept header), EMSC, USGS, and Nominatim never fail due
 *   to WebView CORS/preflight restrictions and always send an app User-Agent.
 * - On Web PWA: uses standard `fetch()` with AbortController timeout.
 */

import { APP_USER_AGENT, isNativeApp } from "./nativeBridge.js";

function parseResponseData(raw, url) {
  if (raw != null && typeof raw === "object") return raw;
  if (typeof raw === "string") {
    return JSON.parse(raw);
  }
  throw new Error(`Empty response body from ${url}`);
}

export async function fetchJsonExternal(
  url,
  { headers = {}, timeoutMs = 15000, cache = "no-cache" } = {}
) {
  const nativeHttp = window.Capacitor?.Plugins?.CapacitorHttp;
  const isRemote = /^https?:\/\//i.test(url);

  if (isRemote && isNativeApp() && nativeHttp?.request) {
    try {
      const resp = await nativeHttp.request({
        url,
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": APP_USER_AGENT,
          ...headers
        },
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs
      });

      const status = Number(resp?.status ?? 0);
      if (status < 200 || status >= 300) {
        throw new Error(`HTTP ${status} (${url})`);
      }
      return parseResponseData(resp.data, url);
    } catch (nativeErr) {
      // Only fall back to WebView fetch if native plugin itself failed to bridge
      if (/^HTTP \d{3}/.test(String(nativeErr?.message || ""))) {
        throw nativeErr;
      }
      console.warn("Native CapacitorHttp failed, falling back to fetch:", nativeErr);
    }
  }

  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const resp = await fetch(url, {
      cache,
      headers,
      signal: controller?.signal
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} (${url})`);
    }
    return await resp.json();
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}
