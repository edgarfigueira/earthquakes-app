/**
 * Mobile & PWA Geolocation Controller:
 * - Uses native `@capacitor/geolocation` permissions on Android/iOS with clean web fallback
 * - Publishes user coordinates to reactive state for real-time distance-to-epicenter calculation
 * - Graceful permission denial handling without breaking the map
 */

import { getLang, t } from "../i18n/index.js";
import { fetchJsonExternal } from "../platform/httpClient.js";
import { hapticTap, startLocationWatch, stopLocationWatch } from "../platform/nativeBridge.js";
import { setUserLocation } from "../state.js";
import { formatCoords } from "../utils/cartography.js";
import { showToast } from "../ui/toast.js";

const MOVE_THRESHOLD_DEG = 0.0004;

export function initGeolocation(map, buttonEls = []) {
  const buttons = Array.isArray(buttonEls) ? buttonEls.filter(Boolean) : [buttonEls].filter(Boolean);
  let watchHandle = null;
  let deviceMarker = null;
  let accuracyCircle = null;
  let hasCenteredOnce = false;
  let lastLookup = { lat: null, lng: null };

  function syncButtons(active) {
    for (const btn of buttons) {
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  }

  function movedEnough(lat, lng) {
    return (
      lastLookup.lat === null ||
      Math.abs(lat - lastLookup.lat) > MOVE_THRESHOLD_DEG ||
      Math.abs(lng - lastLookup.lng) > MOVE_THRESHOLD_DEG
    );
  }

  async function reverseGeocode(lat, lng) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&accept-language=${encodeURIComponent(getLang())}`;
      const data = await fetchJsonExternal(url, { timeoutMs: 8000 });
      const addr = data?.address;
      if (addr) {
        const shortPlace = [addr.city || addr.town || addr.village || addr.municipality, addr.country]
          .filter(Boolean)
          .join(", ");
        if (shortPlace) return shortPlace;
      }
      return data?.display_name || null;
    } catch {
      return null;
    }
  }

  async function onPosition(pos) {
    const coords = pos?.coords;
    if (!coords) return;
    const { latitude: lat, longitude: lng, accuracy } = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    setUserLocation({ lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null });
    const ll = [lat, lng];

    if (!accuracyCircle) {
      accuracyCircle = L.circle(ll, {
        pane: "impactPane",
        radius: Math.min(accuracy || 60, 5000),
        color: "#0284c7",
        weight: 1.5,
        fillColor: "#0284c7",
        fillOpacity: 0.14,
        interactive: false
      }).addTo(map);
    } else {
      accuracyCircle.setLatLng(ll);
      if (Number.isFinite(accuracy)) {
        accuracyCircle.setRadius(Math.min(accuracy, 5000));
      }
    }

    if (!deviceMarker) {
      deviceMarker = L.marker(ll, {
        pane: "selectionPane",
        interactive: false,
        icon: L.divIcon({
          className: "gps-user-dot-wrap",
          html: '<span class="gps-user-dot"><span class="gps-user-pulse"></span></span>',
          iconSize: [0, 0]
        })
      }).addTo(map);
    } else {
      deviceMarker.setLatLng(ll);
    }

    if (!hasCenteredOnce) {
      hasCenteredOnce = true;
      map.flyTo(ll, Math.max(map.getZoom(), 7.5), { duration: 0.7 });
      if (movedEnough(lat, lng)) {
        lastLookup = { lat, lng };
        const place = await reverseGeocode(lat, lng);
        showToast(
          place ? `${t("geo_your_location")}: ${place}` : `${t("geo_your_location")} (${formatCoords(lat, lng)})`,
          "success",
          2800
        );
      }
    }
  }

  function onError(err) {
    console.warn("Geolocation error:", err);
    const keys = {
      0: "geo_unsupported",
      1: "geo_err_denied",
      2: "geo_err_unavail",
      3: "geo_err_timeout"
    };
    showToast(t(keys[err?.code] || "geo_err_generic"), "error", 3800);
    stop();
  }

  async function start() {
    hapticTap("LIGHT");
    hasCenteredOnce = false;
    lastLookup = { lat: null, lng: null };
    syncButtons(true);
    showToast(t("geo_locating"), "info", 2000);

    const handle = await startLocationWatch(onPosition, onError);
    if (!handle) {
      syncButtons(false);
      return;
    }
    watchHandle = handle;
  }

  async function stop() {
    if (watchHandle) {
      const h = watchHandle;
      watchHandle = null;
      await stopLocationWatch(h);
    }
    if (deviceMarker) {
      map.removeLayer(deviceMarker);
      deviceMarker = null;
    }
    if (accuracyCircle) {
      map.removeLayer(accuracyCircle);
      accuracyCircle = null;
    }
    setUserLocation(null);
    hasCenteredOnce = false;
    syncButtons(false);
  }

  function toggle() {
    if (watchHandle) stop();
    else start();
  }

  for (const btn of buttons) {
    btn.addEventListener("click", toggle);
  }

  return {
    start,
    stop,
    toggle,
    isActive: () => Boolean(watchHandle)
  };
}
