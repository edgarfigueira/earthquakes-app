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
import {
  formatCoords,
  getMagnitudeColor,
  shouldUseDarkText
} from "../utils/cartography.js";
import { formatDistanceKm, formatRelativeTime, formatShortUtc } from "../utils/format.js";
import {
  ALL_ALERT_AGENCIES,
  ALERT_INTERVAL_PRESETS,
  ALERT_MAG_PRESETS,
  ALERT_RADIUS_PRESETS,
  clearAlertHistory,
  dispatchSmartAlert,
  evaluateNewAlertMatches,
  featureToAlertPayload,
  featureToSeenEntry,
  getUnreadAlertCount,
  loadAlertConfig,
  loadAlertHistory,
  markAlertEntryRead,
  markAlertHistoryRead,
  markFeaturesSeen,
  mergeNativeAlertHistory,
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
  const unreadBadges = Array.from(document.querySelectorAll("[data-alert-unread-badge]"));
  const toolsSummaryEl = document.getElementById("tools-alerts-summary");

  const tabBtns = Array.from(document.querySelectorAll("[data-alert-tab]"));
  const tabPanels = Array.from(document.querySelectorAll("[data-alert-panel]"));
  const histTabBadgeEl = document.getElementById("alerts-hist-tab-badge");
  const historyListEl = document.getElementById("alerts-history-list");
  const historySummaryEl = document.getElementById("alerts-history-summary");
  const historyClearBtn = document.getElementById("alerts-history-clear-btn");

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
  let activeAlertTab = "settings";
  let viewedHistoryInSession = false;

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
    markAlertEntryRead(payload.id);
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
      if (Array.isArray(status.history) && status.history.length) {
        mergeNativeAlertHistory(status.history);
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

  function setAlertTab(tabId) {
    activeAlertTab = tabId === "history" ? "history" : "settings";
    if (activeAlertTab === "history") viewedHistoryInSession = true;
    for (const btn of tabBtns) {
      btn.setAttribute("aria-selected", String(btn.dataset.alertTab === activeAlertTab));
    }
    for (const panel of tabPanels) {
      panel.hidden = panel.dataset.alertPanel !== activeAlertTab;
    }
    if (activeAlertTab === "history") {
      renderHistory();
    }
  }

  function renderTriggers() {
    const active = Boolean(config.enabled && permissionState === "granted");
    const unread = getUnreadAlertCount();
    const total = loadAlertHistory().length;

    for (const btn of openBtns) {
      btn.classList.toggle("is-alert-enabled", active);
      btn.classList.toggle("has-unread-alerts", unread > 0);
      if (!btn.classList.contains("tool-row-btn")) {
        btn.setAttribute("aria-pressed", String(openState));
      } else {
        btn.classList.toggle("is-live-active", active);
      }
    }
    for (const badge of unreadBadges) {
      badge.textContent = unread > 9 ? "9+" : String(unread);
      badge.hidden = unread === 0;
    }
    if (histTabBadgeEl) {
      if (unread > 0) {
        histTabBadgeEl.textContent = unread > 99 ? "99+" : String(unread);
        histTabBadgeEl.classList.add("is-unread");
        histTabBadgeEl.hidden = false;
      } else if (total > 0) {
        histTabBadgeEl.textContent = String(total);
        histTabBadgeEl.classList.remove("is-unread");
        histTabBadgeEl.hidden = false;
      } else {
        histTabBadgeEl.hidden = true;
      }
    }
    if (toolsSummaryEl) {
      toolsSummaryEl.textContent = formatSummaryLine();
    }
  }

  function renderHistory() {
    if (!historyListEl) return;
    const history = loadAlertHistory();
    const unread = history.reduce((acc, e) => acc + (e.unread ? 1 : 0), 0);

    if (historySummaryEl) {
      if (history.length === 0) {
        historySummaryEl.textContent = t("alerts_hist_count_zero");
      } else if (unread > 0) {
        historySummaryEl.textContent = t("alerts_hist_count_unread", {
          count: history.length,
          unread
        });
      } else {
        historySummaryEl.textContent = t("alerts_hist_count", { count: history.length });
      }
    }
    if (historyClearBtn) {
      historyClearBtn.hidden = history.length === 0;
    }

    historyListEl.innerHTML = "";
    if (history.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "alerts-history-empty";
      const title = document.createElement("strong");
      title.textContent = t("alerts_hist_empty_title");
      const desc = document.createElement("p");
      desc.textContent = t("alerts_hist_empty_desc");
      emptyBox.append(title, desc);
      historyListEl.appendChild(emptyBox);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const item of history) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `alerts-history-item${item.unread ? " is-unread" : ""}`;

      const magHex = getMagnitudeColor(item.mag, state.activeBasemap);
      const badge = document.createElement("span");
      badge.className = "quake-row-mag mono";
      badge.style.backgroundColor = magHex;
      badge.style.color = shouldUseDarkText(magHex) ? "#141923" : "#ffffff";
      badge.textContent = Number.isFinite(item.mag) ? item.mag.toFixed(1) : "—";

      const info = document.createElement("span");
      info.className = "alerts-history-info";

      const topRow = document.createElement("span");
      topRow.className = "alerts-history-top";

      const place = document.createElement("span");
      place.className = "alerts-history-place";
      place.textContent = item.place || t("detail_no_place");
      topRow.appendChild(place);

      if (item.unread) {
        const newTag = document.createElement("span");
        newTag.className = "mini-tag mini-tag--accent";
        newTag.textContent = t("alerts_hist_new_badge");
        topRow.appendChild(newTag);
      }
      if (item.isTest) {
        const testTag = document.createElement("span");
        testTag.className = "mini-tag mini-tag--muted";
        testTag.textContent = t("alerts_test_prefix");
        topRow.appendChild(testTag);
      }

      const metaParts = [formatRelativeTime(item.time)];
      if (item.depth != null) metaParts.push(`${Math.round(item.depth)} km`);
      if (item.distanceKm != null) metaParts.push(formatDistanceKm(item.distanceKm));
      metaParts.push(item.source || "USGS");

      const meta = document.createElement("span");
      meta.className = "alerts-history-meta";
      meta.textContent = metaParts.filter(Boolean).join(" · ");

      const alertedLine = document.createElement("span");
      alertedLine.className = "alerts-history-alerted mono";
      alertedLine.textContent = t("alerts_hist_notified_at", {
        rel: formatRelativeTime(item.alertedAt),
        utc: formatShortUtc(item.alertedAt)
      });

      info.append(topRow, meta, alertedLine);

      const action = document.createElement("span");
      action.className = "alerts-history-go";
      action.setAttribute("aria-hidden", "true");
      action.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>';

      btn.append(badge, info, action);
      btn.addEventListener("click", () => {
        hapticSelection();
        markAlertEntryRead(item.entryId);
        close();
        onOpenAlertEvent?.(item);
      });
      frag.appendChild(btn);
    }

    historyListEl.appendChild(frag);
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
        if (Array.isArray(res?.history) && res.history.length) {
          mergeNativeAlertHistory(res.history);
        }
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

    if (hasNativeSeismicAlerts() && perm !== "granted") {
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
    if (hasNativeSeismicAlerts()) {
      if (res?.posted) {
        showToast(t("alerts_test_sent_toast"), "success", 3200);
      } else {
        showToast(t("alerts_perm_denied_toast"), "warn", 3200);
      }
    }
  });

  for (const btn of tabBtns) {
    btn.addEventListener("click", () => {
      hapticSelection();
      setAlertTab(btn.dataset.alertTab);
    });
  }

  historyClearBtn?.addEventListener("click", async () => {
    hapticSelection();
    await clearAlertHistory();
    renderHistory();
    renderTriggers();
    showToast(t("alerts_hist_cleared_toast"), "info", 2000);
  });

  /* ---------- Sheet Open / Close Lifecycle ---------- */

  async function open(preferredTab = null) {
    if (!sheet) return;
    onBeforeOpen?.();
    openState = true;
    viewedHistoryInSession = false;
    sheet.classList.add("is-open");
    backdrop?.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
    backdrop?.setAttribute("aria-hidden", "false");

    permissionState = await alertsCheckPermission();
    if (hasNativeSeismicAlerts()) {
      const nativeStatus = await alertsGetNativeStatus();
      if (nativeStatus?.lastCheckMs > 0) lastCheckMs = nativeStatus.lastCheckMs;
      if (nativeStatus?.permission) permissionState = nativeStatus.permission;
      if (Array.isArray(nativeStatus?.history) && nativeStatus.history.length) {
        mergeNativeAlertHistory(nativeStatus.history);
      }
    }
    const defaultTab =
      preferredTab || (getUnreadAlertCount() > 0 ? "history" : "settings");
    setAlertTab(defaultTab);
    renderControls();
  }

  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    permissionState = await alertsCheckPermission();
    if (hasNativeSeismicAlerts()) {
      const nativeStatus = await alertsGetNativeStatus();
      if (nativeStatus?.permission) permissionState = nativeStatus.permission;
      if (nativeStatus?.lastCheckMs > 0) lastCheckMs = nativeStatus.lastCheckMs;
      if (Array.isArray(nativeStatus?.history) && nativeStatus.history.length) {
        mergeNativeAlertHistory(nativeStatus.history);
      }
    }
    renderControls();
    if (openState && activeAlertTab === "history") renderHistory();
  });

  function close() {
    if (!openState) return;
    openState = false;
    sheet?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
    sheet?.setAttribute("aria-hidden", "true");
    backdrop?.setAttribute("aria-hidden", "true");
    if (viewedHistoryInSession) {
      viewedHistoryInSession = false;
      markAlertHistoryRead();
    }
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

  subscribe("alerts:historyChanged", () => {
    renderTriggers();
    if (openState && activeAlertTab === "history") {
      renderHistory();
    }
  });

  subscribe("basemap:changed", () => {
    if (openState && activeAlertTab === "history") renderHistory();
  });

  subscribe("feed:loaded", async ({ isStale }) => {
    if (state.appMode !== "live" || isStale) return;

    if (!initialBaselineDone) {
      initialBaselineDone = true;
      markFeaturesSeen(state.features, { syncNative: true });
      return;
    }

    if (config.enabled && (permissionState === "granted" || !hasNativeSeismicAlerts())) {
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
    if (openState && activeAlertTab === "history") renderHistory();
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
        if (Array.isArray(nativeStatus.history) && nativeStatus.history.length) {
          mergeNativeAlertHistory(nativeStatus.history);
        }
      }
      const pending = await alertsGetPendingTapNative();
      if (pending?.id) {
        handleIncomingTap(pending);
      }
    }
    renderControls();
    renderHistory();
    setAlertTab("settings");
  }

  initStartupState();

  return {
    open,
    close,
    toggle,
    isOpen: () => openState,
    isEnabled: () => Boolean(config.enabled)
  };
}
