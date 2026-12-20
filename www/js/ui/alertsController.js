/**
 * Touch-First Seismic Alerts Settings & Lifecycle Controller (Option A — Zero Server):
 * - Manages minimum magnitude (All / M >= 2.5 .. 5.5), agency filters (IPMA, USGS, EMSC, GeoNet),
 *   global vs radius zone (with 1-tap GPS or current map center fallback), and background check interval.
 * - Syncs configuration and seen-earthquake history seamlessly with the native Android WorkManager plugin.
 * - Handles foreground refreshes, manual "Check now", "Test notification", and tap-to-epicenter routing.
 */

import { getLang, t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { fetchJsonExternal } from "../platform/httpClient.js";
import {
  alertsAddTapListener,
  alertsCheckNowNative,
  alertsCheckPermission,
  alertsConfigureNative,
  alertsGetNativeStatus,
  alertsGetPendingTapNative,
  alertsOpenNativeSettings,
  alertsRequestPermission,
  getCurrentLocationOnce,
  getPlatform,
  hapticSelection,
  hapticTap,
  hasNativeSeismicAlerts
} from "../platform/nativeBridge.js";
import { state, subscribe } from "../state.js";
import { formatCoords } from "../utils/cartography.js";
import { formatShortUtc } from "../utils/format.js";
import {
  ALL_ALERT_AGENCIES,
  ALERT_INTERVAL_PRESETS,
  ALERT_MAG_PRESETS,
  ALERT_RADIUS_PRESETS,
  dispatchSmartAlert,
  evaluateNewAlertMatches,
  featureToAlertPayload,
  featureToSeenEntry,
  loadAlertConfig,
  markFeaturesSeen,
  saveAlertConfig
} from "../utils/seismicAlerts.js";
import { showToast } from "./toast.js";

const AGENCY_LABELS = {
  ipma: "IPMA",
  usgs: "USGS",
  emsc: "EMSC",
  geonet: "GeoNet"
};

export function initAlertsController({
  map,
  onOpenAlertEvent,
  onRequestLiveRefresh,
  onBeforeOpen
}) {
  const sheet = document.getElementById("alerts-sheet");
  const backdrop = document.getElementById("alerts-backdrop");
  const closeBtn = document.getElementById("alerts-close-btn");
  const openBtns = Array.from(document.querySelectorAll("[data-action='alerts']"));
  const toolsSummaryEl = document.getElementById("tools-alerts-summary");

  const enableToggle = document.getElementById("alerts-enable-toggle");
  const statusPillEl = document.getElementById("alerts-status-pill");
  const permBannerEl = document.getElementById("alerts-perm-banner");
  const permActionBtn = document.getElementById("alerts-perm-btn");

  const magGroupEl = document.getElementById("alerts-mag-group");
  const allMagHintEl = document.getElementById("alerts-allmag-hint");
  const sourceGroupEl = document.getElementById("alerts-source-group");
  const zoneModeGroupEl = document.getElementById("alerts-zone-mode-group");
  const radiusBoxEl = document.getElementById("alerts-radius-box");
  const radiusGroupEl = document.getElementById("alerts-radius-group");
  const zoneLocationTextEl = document.getElementById("alerts-zone-location-text");
  const zoneGpsBtn = document.getElementById("alerts-zone-gps-btn");
  const zoneCenterBtn = document.getElementById("alerts-zone-center-btn");

  const intervalWrapEl = document.getElementById("alerts-interval-wrap");
  const intervalGroupEl = document.getElementById("alerts-interval-group");
  const checkNowBtn = document.getElementById("alerts-check-now-btn");
  const testBtn = document.getElementById("alerts-test-btn");
  const lastCheckEl = document.getElementById("alerts-last-check");
  const bgNoteEl = document.getElementById("alerts-bg-note");

  isolateMapGestures(sheet);
  isolateMapGestures(backdrop);

  let config = loadAlertConfig();
  let permissionState = "prompt"; // "granted" | "denied" | "prompt" | "unsupported"
  let lastCheckMs = 0;
  let openState = false;
  let initialBaselineDone = false;
  let lastHandledTapKey = "";
  let busyCheck = false;

  async function reverseGeocodeShort(lat, lng) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&accept-language=${encodeURIComponent(getLang())}`;
      const data = await fetchJsonExternal(url, { timeoutMs: 7000 });
      const addr = data?.address;
      if (addr) {
        const shortPlace = [
          addr.city || addr.town || addr.village || addr.municipality || addr.state,
          addr.country
        ]
          .filter(Boolean)
          .join(", ");
        if (shortPlace) return shortPlace;
      }
      return "";
    } catch {
      return "";
    }
  }

  function handleIncomingTap(payload) {
    if (!payload?.id) return;
    const key = `${payload.id}|${payload.time || ""}|${payload.alertCount || 1}`;
    if (key === lastHandledTapKey) return;
    lastHandledTapKey = key;
    window.setTimeout(() => {
      if (lastHandledTapKey === key) lastHandledTapKey = "";
    }, 3000);
    close();
    onOpenAlertEvent?.(payload);
  }

  async function syncWithNative({ includeSeed = false } = {}) {
    config = saveAlertConfig({ ...config, lang: getLang() });
    if (!hasNativeSeismicAlerts()) return;

    const seedSeen =
      includeSeed && state.features.length
        ? state.features
            .map(featureToSeenEntry)
            .filter(Boolean)
            .slice(0, 300)
        : [];
    const status = await alertsConfigureNative(config, seedSeen);
    if (status) {
      permissionState = status.permission || permissionState;
      if (typeof status.lastCheckMs === "number" && status.lastCheckMs > 0) {
        lastCheckMs = status.lastCheckMs;
      }
    }
  }

  function formatSummaryLine() {
    if (!config.enabled) return t("alerts_summary_off");
    const magLabel =
      config.minMag <= 0 ? t("alerts_mag_all") : `M ≥ ${Number(config.minMag).toFixed(1)}`;
    const srcLabel =
      config.sources.length >= ALL_ALERT_AGENCIES.length
        ? t("alerts_sources_all_short")
        : config.sources.map((s) => AGENCY_LABELS[s] || s.toUpperCase()).join("+");
    const zoneLabel =
      config.zoneMode === "radius"
        ? `${Math.round(config.radiusKm)} km`
        : t("alerts_zone_global");
    return `${t("alerts_status_on")} · ${magLabel} · ${srcLabel} · ${zoneLabel}`;
  }

  function renderTriggers() {
    const active = Boolean(config.enabled && permissionState === "granted");
    for (const btn of openBtns) {
      btn.classList.toggle("is-alert-enabled", active);
      if (!btn.classList.contains("tool-row-btn")) {
        btn.setAttribute("aria-pressed", String(openState));
      } else {
        btn.classList.toggle("is-live-active", active);
      }
    }
    if (toolsSummaryEl) {
      toolsSummaryEl.textContent = formatSummaryLine();
    }
  }

  function renderControls() {
    if (enableToggle) {
      enableToggle.checked = Boolean(config.enabled);
    }

    if (statusPillEl) {
      statusPillEl.className = "status-pill";
      if (permissionState === "denied") {
        statusPillEl.classList.add("status-pill--warn");
        statusPillEl.textContent = t("alerts_status_denied");
      } else if (config.enabled) {
        statusPillEl.classList.add("status-pill--ok");
        statusPillEl.textContent = t("alerts_status_on");
      } else {
        statusPillEl.textContent = t("alerts_status_off");
      }
    }

    if (permBannerEl) {
      permBannerEl.hidden = permissionState !== "denied";
    }

    // Magnitude pills
    if (magGroupEl) {
      magGroupEl.innerHTML = "";
      for (const mag of ALERT_MAG_PRESETS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seg-btn";
        const isActive = Math.abs(config.minMag - mag) < 0.05;
        btn.setAttribute("aria-pressed", String(isActive));
        btn.textContent = mag <= 0 ? t("alerts_mag_all") : `M ≥ ${mag.toFixed(1)}`;
        btn.addEventListener("click", async () => {
          hapticSelection();
          config.minMag = mag;
          await syncWithNative();
          renderControls();
        });
        magGroupEl.appendChild(btn);
      }
    }

    if (allMagHintEl) {
      allMagHintEl.hidden = !(config.minMag <= 0 && config.zoneMode === "global");
    }

    // Agency multi-select chips
    if (sourceGroupEl) {
      sourceGroupEl.innerHTML = "";
      const allActive = config.sources.length >= ALL_ALERT_AGENCIES.length;

      const allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className = "source-pill-btn";
      allBtn.setAttribute("aria-pressed", String(allActive));
      allBtn.textContent = t("alerts_sources_all");
      allBtn.addEventListener("click", async () => {
        hapticSelection();
        config.sources = [...ALL_ALERT_AGENCIES];
        await syncWithNative();
        renderControls();
      });
      sourceGroupEl.appendChild(allBtn);

      for (const agency of ALL_ALERT_AGENCIES) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "source-pill-btn";
        const selected = config.sources.includes(agency);
        btn.setAttribute("aria-pressed", String(selected));
        btn.textContent = AGENCY_LABELS[agency];
        btn.addEventListener("click", async () => {
          hapticSelection();
          const set = new Set(config.sources);
          if (set.size === ALL_ALERT_AGENCIES.length) {
            // Tapping one agency when all are active focuses directly on that single agency
            config.sources = [agency];
          } else if (set.has(agency)) {
            if (set.size > 1) {
              set.delete(agency);
              config.sources = Array.from(set);
            }
          } else {
            set.add(agency);
            config.sources = ALL_ALERT_AGENCIES.filter((a) => set.has(a));
          }
          await syncWithNative();
          renderControls();
        });
        sourceGroupEl.appendChild(btn);
      }
    }

    // Zone segmented control (Global vs Local Radius)
    if (zoneModeGroupEl) {
      for (const btn of zoneModeGroupEl.querySelectorAll("[data-alert-zone]")) {
        btn.setAttribute("aria-pressed", String(btn.dataset.alertZone === config.zoneMode));
      }
    }

    if (radiusBoxEl) {
      radiusBoxEl.hidden = config.zoneMode !== "radius";
    }

    if (radiusGroupEl) {
      radiusGroupEl.innerHTML = "";
      for (const km of ALERT_RADIUS_PRESETS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seg-btn";
        btn.setAttribute("aria-pressed", String(Math.round(config.radiusKm) === km));
        btn.textContent = `${km} km`;
        btn.addEventListener("click", async () => {
          hapticSelection();
          config.radiusKm = km;
          await syncWithNative();
          renderControls();
        });
        radiusGroupEl.appendChild(btn);
      }
    }

    if (zoneLocationTextEl) {
      if (Number.isFinite(config.zoneLat) && Number.isFinite(config.zoneLng)) {
        const coordStr = formatCoords(config.zoneLat, config.zoneLng);
        zoneLocationTextEl.textContent = config.zoneLabel
          ? `${config.zoneLabel} (${coordStr})`
          : coordStr;
      } else {
        zoneLocationTextEl.textContent = t("alerts_zone_unset");
      }
    }

    // Background interval presets (native Android WorkManager)
    const isNative = hasNativeSeismicAlerts();
    if (intervalWrapEl) {
      intervalWrapEl.hidden = !isNative;
    }
    if (intervalGroupEl && isNative) {
      intervalGroupEl.innerHTML = "";
      for (const mins of ALERT_INTERVAL_PRESETS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seg-btn";
        btn.setAttribute("aria-pressed", String(config.intervalMinutes === mins));
        btn.textContent = mins >= 60 ? `${Math.round(mins / 60)} h` : `${mins} min`;
        btn.addEventListener("click", async () => {
          hapticSelection();
          config.intervalMinutes = mins;
          await syncWithNative();
          renderControls();
        });
        intervalGroupEl.appendChild(btn);
      }
    }

    if (bgNoteEl) {
      if (!isNative) {
        bgNoteEl.textContent = t("alerts_bg_note_web");
      } else if (getPlatform() === "ios") {
        bgNoteEl.textContent = t("alerts_bg_note_ios");
      } else {
        bgNoteEl.textContent = t("alerts_bg_note_native");
      }
    }

    if (lastCheckEl) {
      lastCheckEl.textContent =
        lastCheckMs > 0
          ? t("alerts_last_check", { time: formatShortUtc(lastCheckMs) })
          : t("alerts_last_check_never");
    }

    renderTriggers();
  }

  async function setZoneAnchor(lat, lng, fallbackLabel = "") {
    config.zoneLat = Number(lat);
    config.zoneLng = Number(lng);
    config.zoneLabel = fallbackLabel;
    await syncWithNative();
    renderControls();

    const resolved = await reverseGeocodeShort(lat, lng);
    if (resolved && Math.abs(config.zoneLat - lat) < 1e-5 && Math.abs(config.zoneLng - lng) < 1e-5) {
      config.zoneLabel = resolved;
      await syncWithNative();
      renderControls();
    }
  }

  /* ---------- Event Wiring ---------- */

  enableToggle?.addEventListener("change", async () => {
    hapticTap("LIGHT");
    const wantsEnable = Boolean(enableToggle.checked);
    if (!wantsEnable) {
      config.enabled = false;
      await syncWithNative();
      renderControls();
      showToast(t("alerts_disabled_toast"), "info", 2000);
      return;
    }

    // Request permission cleanly before enabling
    let perm = await alertsCheckPermission();
    if (perm === "prompt") {
      perm = await alertsRequestPermission();
    }
    permissionState = perm;

    if (perm !== "granted") {
      config.enabled = false;
      enableToggle.checked = false;
      await syncWithNative();
      renderControls();
      showToast(
        perm === "unsupported" ? t("alerts_unsupported_toast") : t("alerts_perm_denied_toast"),
        "warn",
        3800
      );
      return;
    }

    // If user chose local radius without setting an anchor yet, seed automatically
    if (config.zoneMode === "radius" && !Number.isFinite(config.zoneLat)) {
      if (state.userLocation) {
        config.zoneLat = state.userLocation.lat;
        config.zoneLng = state.userLocation.lng;
      } else if (map) {
        const c = map.getCenter();
        config.zoneLat = c.lat;
        config.zoneLng = c.lng;
      }
    }

    config.enabled = true;
    markFeaturesSeen(state.features, { syncNative: false });
    await syncWithNative({ includeSeed: true });
    renderControls();
    showToast(t("alerts_enabled_toast"), "success", 2600);
  });

  permActionBtn?.addEventListener("click", async () => {
    hapticSelection();
    if (hasNativeSeismicAlerts()) {
      await alertsOpenNativeSettings();
    } else {
      permissionState = await alertsRequestPermission();
      renderControls();
    }
  });

  zoneModeGroupEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-alert-zone]");
    if (!btn) return;
    hapticSelection();
    const nextMode = btn.dataset.alertZone === "radius" ? "radius" : "global";
    config.zoneMode = nextMode;

    if (nextMode === "radius" && !Number.isFinite(config.zoneLat)) {
      if (state.userLocation) {
        await setZoneAnchor(state.userLocation.lat, state.userLocation.lng);
        return;
      }
      if (map) {
        const c = map.getCenter();
        await setZoneAnchor(c.lat, c.lng);
        return;
      }
    }

    await syncWithNative();
    renderControls();
  });

  zoneGpsBtn?.addEventListener("click", async () => {
    hapticTap("LIGHT");
    if (state.userLocation) {
      await setZoneAnchor(state.userLocation.lat, state.userLocation.lng);
      showToast(t("alerts_zone_saved_toast"), "success", 2000);
      return;
    }
    zoneGpsBtn.disabled = true;
    showToast(t("geo_locating"), "info", 1800);
    try {
      const loc = await getCurrentLocationOnce();
      await setZoneAnchor(loc.lat, loc.lng);
      showToast(t("alerts_zone_saved_toast"), "success", 2200);
    } catch (err) {
      const denied = err?.code === 1;
      showToast(t(denied ? "geo_err_denied" : "geo_err_unavail"), "warn", 3400);
    } finally {
      zoneGpsBtn.disabled = false;
    }
  });

  zoneCenterBtn?.addEventListener("click", async () => {
    if (!map) return;
    hapticSelection();
    const c = map.getCenter();
    await setZoneAnchor(c.lat, c.lng);
    showToast(t("alerts_zone_saved_toast"), "success", 2000);
  });

  checkNowBtn?.addEventListener("click", async () => {
    if (busyCheck) return;
    hapticTap("LIGHT");
    busyCheck = true;
    checkNowBtn.disabled = true;
    try {
      if (hasNativeSeismicAlerts()) {
        await syncWithNative();
        const res = await alertsCheckNowNative();
        if (res?.checkedAtMs) lastCheckMs = res.checkedAtMs;
        renderControls();
        if (res?.error) {
          showToast(t("feed_error_toast"), "error", 3200);
        } else if (res?.newMatchCount > 0) {
          showToast(
            t("alerts_check_found_toast", { count: res.newMatchCount }),
            "success",
            3200
          );
        } else {
          showToast(t("alerts_check_none_toast"), "info", 2600);
        }
      } else {
        await onRequestLiveRefresh?.();
        lastCheckMs = Date.now();
        renderControls();
        showToast(t("alerts_check_none_toast"), "info", 2400);
      }
    } catch {
      showToast(t("feed_error_toast"), "error", 3200);
    } finally {
      busyCheck = false;
      checkNowBtn.disabled = false;
    }
  });

  testBtn?.addEventListener("click", async () => {
    hapticTap("MEDIUM");
    let perm = await alertsCheckPermission();
    if (perm === "prompt") perm = await alertsRequestPermission();
    permissionState = perm;
    renderControls();

    if (perm !== "granted") {
      showToast(
        perm === "unsupported" ? t("alerts_unsupported_toast") : t("alerts_perm_denied_toast"),
        "warn",
        3600
      );
      return;
    }

    // Use up to 2 real matching earthquakes from the loaded catalog (tests smart summary + real epicenter!)
    const matching = evaluateNewAlertMatches(state.features, config, { ignoreSeen: true }).slice(
      0,
      2
    );
    const samplePayloads = matching.length
      ? matching.map((f) => featureToAlertPayload(f, config))
      : [
          {
            id: `test-azores-${Date.now()}`,
            lat: 38.72,
            lng: -27.22,
            mag: Math.max(4.6, config.minMag || 4.6),
            depth: 12,
            place: "Terceira, Açores",
            time: Date.now(),
            source: "IPMA",
            url: "https://www.ipma.pt/pt/geofisica/sismicidade/"
          }
        ];

    const res = await dispatchSmartAlert(samplePayloads, config, {
      isTest: true,
      onWebTap: handleIncomingTap
    });
    if (res?.posted) {
      showToast(t("alerts_test_sent_toast"), "success", 3200);
    } else {
      showToast(t("alerts_perm_denied_toast"), "warn", 3200);
    }
  });

  /* ---------- Sheet Open / Close Lifecycle ---------- */

  async function open() {
    if (!sheet) return;
    onBeforeOpen?.();
    openState = true;
    sheet.classList.add("is-open");
    backdrop?.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
    backdrop?.setAttribute("aria-hidden", "false");

    permissionState = await alertsCheckPermission();
    if (hasNativeSeismicAlerts()) {
      const nativeStatus = await alertsGetNativeStatus();
      if (nativeStatus?.lastCheckMs > 0) lastCheckMs = nativeStatus.lastCheckMs;
      if (nativeStatus?.permission) permissionState = nativeStatus.permission;
    }
    renderControls();
  }

  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    permissionState = await alertsCheckPermission();
    if (hasNativeSeismicAlerts()) {
      const nativeStatus = await alertsGetNativeStatus();
      if (nativeStatus?.permission) permissionState = nativeStatus.permission;
      if (nativeStatus?.lastCheckMs > 0) lastCheckMs = nativeStatus.lastCheckMs;
    }
    renderControls();
  });

  function close() {
    if (!openState) return;
    openState = false;
    sheet?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
    sheet?.setAttribute("aria-hidden", "true");
    backdrop?.setAttribute("aria-hidden", "true");
    renderTriggers();
  }

  function toggle() {
    hapticSelection();
    if (openState) close();
    else open();
  }

  for (const btn of openBtns) btn.addEventListener("click", toggle);
  closeBtn?.addEventListener("click", close);
  backdrop?.addEventListener("click", close);

  /* ---------- Reactive Subscriptions & Startup Sync ---------- */

  subscribe("feed:loaded", async ({ isStale }) => {
    if (state.appMode !== "live" || isStale) return;

    if (!initialBaselineDone) {
      initialBaselineDone = true;
      markFeaturesSeen(state.features, { syncNative: true });
      return;
    }

    if (config.enabled && permissionState === "granted") {
      const freshMatches = evaluateNewAlertMatches(state.features, config, { ignoreSeen: false });
      markFeaturesSeen(state.features, { syncNative: true });
      if (freshMatches.length > 0) {
        lastCheckMs = Date.now();
        await dispatchSmartAlert(freshMatches, config, {
          isTest: false,
          onWebTap: handleIncomingTap
        });
        if (openState) renderControls();
      }
    } else {
      markFeaturesSeen(state.features, { syncNative: false });
    }
  });

  subscribe("lang:changed", async () => {
    config.lang = getLang();
    await syncWithNative();
    renderControls();
  });

  // Listen for notification taps (both warm-start events & cold-start pending taps)
  alertsAddTapListener(handleIncomingTap);

  async function initStartupState() {
    permissionState = await alertsCheckPermission();
    if (hasNativeSeismicAlerts()) {
      const nativeStatus = await alertsGetNativeStatus();
      if (nativeStatus) {
        permissionState = nativeStatus.permission || permissionState;
        if (nativeStatus.config && typeof nativeStatus.config === "object") {
          // Prefer saved config, keeping language synced with current UI
          config = saveAlertConfig({
            ...config,
            ...nativeStatus.config,
            lang: getLang()
          });
        }
        if (typeof nativeStatus.lastCheckMs === "number" && nativeStatus.lastCheckMs > 0) {
          lastCheckMs = nativeStatus.lastCheckMs;
        }
      }
      const pending = await alertsGetPendingTapNative();
      if (pending?.id) {
        handleIncomingTap(pending);
      }
    }
    renderControls();
  }

  initStartupState();

  return {
    open,
    close,
    toggle,
    isOpen: () => openState
  };
}
