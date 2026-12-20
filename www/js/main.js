/**
 * Atlas Sísmico Mobile & PWA Entry Point:
 * - Touch-first full-bleed Leaflet map with fat-finger proximity hit-testing & disambiguation
 * - Native Capacitor 8 integration (Back button stack, GPS, Share, Network, StatusBar, Haptics)
 * - Explicit offline / weak-connection / stale-data banner with one-tap Retry
 * - Smartphone Bottom Sheets + Tablet Master-Detail responsive architecture
 */

import { DATA_SOURCES, PORTUGAL_SEISMIC_BOUNDS } from "./config.js";
import { initI18nController, t } from "./i18n/index.js";
import { createEarthquakeLayer } from "./map/earthquakeLayer.js";
import { initGeolocation } from "./map/geolocation.js";
import { createMap, isolateMapGestures, resetGlobalView } from "./map/mapInit.js";
import { createOverlayManager } from "./map/overlayLayers.js";
import {
  hapticSelection,
  hideSplashScreen,
  initNetworkMonitor,
  registerBackButtonHandler,
  registerPwaServiceWorker,
  shareContent
} from "./platform/nativeBridge.js";
import {
  emit,
  setAppMode,
  setFeedData,
  setFeedError,
  setHistoricalData,
  setOnlineStatus,
  setSelectedItem,
  setSpatialFilter,
  state,
  subscribe
} from "./state.js";
import { initAlertsController } from "./ui/alertsController.js";
import { initCrossSection } from "./ui/crossSection.js";
import { initDetailSheet } from "./ui/detailSheet.js";
import { initDisambiguationPicker } from "./ui/disambiguationPicker.js";
import { initFileIO } from "./ui/fileIO.js";
import { initFiltersUI } from "./ui/filters.js";
import { initIosInstallBanner } from "./ui/iosInstallBanner.js";
import { initLayerPanelUI } from "./ui/layerPanel.js";
import { initLegendUI } from "./ui/legend.js";
import { initMethodologyModal } from "./ui/methodology.js";
import { initQuakeList } from "./ui/quakeList.js";
import { initSheetController } from "./ui/sheetController.js";
import { initThemeController } from "./ui/theme.js";
import { initTimelineDock } from "./ui/timelineDock.js";
import { showToast } from "./ui/toast.js";
import { initTutorial } from "./ui/tutorial.js";
import { formatCoords, haversineKm, translatePlateName } from "./utils/cartography.js";
import { formatInt, formatShortUtc } from "./utils/format.js";
import {
  computeTotalRadiatedEnergy,
  detectSeismicSwarm,
  playSeismicChime
} from "./utils/observatory.js";
import { alertPayloadToFeature, recordAlertHistory } from "./utils/seismicAlerts.js";
import { fetchUnifiedSeismicFeed, loadLastLiveSnapshot } from "./utils/seismicFeeds.js";
import { fetchHistoricalUsgsCatalog, fetchJsonAsset, getMmiColor } from "./utils/usgsArchive.js";

let activeRequestSeq = 0;

function syncConnectivityBanner() {
  const banner = document.getElementById("network-banner");
  const textEl = document.getElementById("network-banner-text");
  if (!banner || !textEl) return;

  if (!state.isOnline) {
    banner.hidden = false;
    banner.dataset.tone = state.isStaleData ? "stale" : "offline";
    textEl.textContent = state.isStaleData
      ? t("stale_banner", { time: formatShortUtc(state.staleSavedAt || state.lastUpdated) })
      : t("offline_banner");
    return;
  }

  if (state.isStaleData) {
    banner.hidden = false;
    banner.dataset.tone = "stale";
    textEl.textContent = t("stale_banner", {
      time: formatShortUtc(state.staleSavedAt || state.lastUpdated)
    });
    return;
  }

  if (state.feedError) {
    banner.hidden = false;
    banner.dataset.tone = "error";
    textEl.textContent = state.feedError;
    return;
  }

  banner.hidden = true;
}

function syncLoadingBar() {
  const bar = document.getElementById("loading-bar");
  if (!bar) return;
  bar.classList.toggle("is-loading", Boolean(state.isLoadingFeed));
}

async function loadSeismicFeed({
  feedKey = state.feedKey,
  dataSource = state.dataSource,
  activeSources = state.activeSources,
  forceRefresh = false,
  silent = false
} = {}) {
  const reqId = ++activeRequestSeq;
  state.isLoadingFeed = true;
  emit("feed:loading", true);
  syncLoadingBar();

  try {
    const result = await fetchUnifiedSeismicFeed({
      feedKey,
      dataSource,
      activeSources,
      forceRefresh
    });
    if (reqId !== activeRequestSeq) return;

    setFeedData(result.feed.key, result.geojson, {
      dataSource: result.dataSource,
      activeSources: result.activeSources,
      stats: result.stats,
      nowMs: result.nowMs,
      isStale: false
    });

    if (result.partialWarning === "ipma_unavailable") {
      showToast(t("feed_partial_ipma_warn"), "warn", 4000);
    } else if (result.partialWarning === "usgs_unavailable") {
      showToast(t("feed_partial_usgs_warn"), "warn", 4000);
    } else if (!silent) {
      const badge = result.badge || DATA_SOURCES[result.dataSource]?.badge || "USGS + IPMA";
      showToast(
        t("feed_loaded_toast", {
          count: result.geojson.features?.length ?? 0,
          period: `${t(`period_${result.feed.key}_sub`)} · ${badge}`
        }),
        "success",
        2200
      );
    }
  } catch (err) {
    if (reqId !== activeRequestSeq) return;
    console.error("Seismic feed fetch error:", err);

    // If offline or weak connection fails, show last saved snapshot ONLY with an explicit stale banner
    const snapshot = state.features.length === 0 ? loadLastLiveSnapshot() : null;
    if (snapshot) {
      setFeedData(snapshot.feed.key, snapshot.geojson, {
        dataSource: snapshot.dataSource,
        activeSources: snapshot.activeSources,
        stats: snapshot.stats,
        nowMs: snapshot.savedAt,
        isStale: true,
        savedAt: snapshot.savedAt
      });
    } else if (state.features.length > 0) {
      state.isStaleData = true;
      state.staleSavedAt = state.lastUpdated;
    }

    setFeedError(state.isOnline ? t("feed_error_toast") : t("offline_banner"));
    if (!silent) showToast(t("feed_error_toast"), "error", 4000);
  } finally {
    if (reqId === activeRequestSeq) {
      state.isLoadingFeed = false;
      emit("feed:loading", false);
      syncLoadingBar();
      syncConnectivityBanner();
    }
  }
}

async function loadHistoricalArchive(map, { queryPatch = null, silent = false } = {}) {
  const reqId = ++activeRequestSeq;
  const query = { ...state.historicalQuery, ...(queryPatch || {}) };
  state.isLoadingFeed = true;
  emit("feed:loading", true);
  syncLoadingBar();

  const histStatusEl = document.getElementById("hist-status-text");
  if (histStatusEl) histStatusEl.textContent = t("hist_loading");

  try {
    const result = await fetchHistoricalUsgsCatalog({
      ...query,
      bounds: query.scope === "viewport" ? map.getBounds() : null
    });
    if (reqId !== activeRequestSeq) return;

    setHistoricalData(result.geojson, {
      minTime: result.minTime,
      maxTime: result.maxTime,
      query,
      totalMatched: result.totalMatched,
      nowMs: result.nowMs
    });

    const count = result.geojson.features?.length ?? 0;
    if (histStatusEl) {
      histStatusEl.textContent = t("hist_loaded_status", {
        count: formatInt(count),
        mag: Number(query.minMag).toFixed(1)
      });
    }
    if (!silent) {
      showToast(t("hist_loaded_toast", { count: formatInt(count) }), "success", 2200);
    }
  } catch (err) {
    if (reqId !== activeRequestSeq) return;
    console.error("Historical USGS fetch error:", err);
    if (histStatusEl) histStatusEl.textContent = t("feed_error_toast");
    setFeedError(state.isOnline ? t("feed_error_toast") : t("offline_banner"));
    showToast(t("feed_error_toast"), "error", 4000);
  } finally {
    if (reqId === activeRequestSeq) {
      state.isLoadingFeed = false;
      emit("feed:loading", false);
      syncLoadingBar();
      syncConnectivityBanner();
    }
  }
}

function initToolsSheet() {
  const sheet = document.getElementById("tools-sheet");
  const backdrop = document.getElementById("tools-backdrop");
  const openBtns = Array.from(document.querySelectorAll("[data-action='tools-sheet']"));
  const closeBtn = document.getElementById("tools-close-btn");

  isolateMapGestures(sheet);
  isolateMapGestures(backdrop);

  let openState = false;

  function syncBtns() {
    for (const btn of openBtns) {
      btn.setAttribute("aria-pressed", String(openState));
      btn.classList.toggle("is-active", openState);
    }
  }

  function open() {
    if (!sheet) return;
    openState = true;
    sheet.classList.add("is-open");
    backdrop?.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
    backdrop?.setAttribute("aria-hidden", "false");
    syncBtns();
  }

  function close() {
    if (!openState) return;
    openState = false;
    sheet?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
    sheet?.setAttribute("aria-hidden", "true");
    backdrop?.setAttribute("aria-hidden", "true");
    syncBtns();
  }

  function toggle() {
    hapticSelection();
    if (openState) close();
    else open();
  }

  for (const btn of openBtns) btn.addEventListener("click", toggle);
  closeBtn?.addEventListener("click", close);
  backdrop?.addEventListener("click", close);

  return { open, close, toggle, isOpen: () => openState };
}

function bootstrap() {
  registerPwaServiceWorker();
  initI18nController();
  initThemeController(Array.from(document.querySelectorAll("[data-action='theme-toggle']")));

  const { map, renderers } = createMap("map");
  const eqLayer = createEarthquakeLayer(map, renderers.quakes);
  const overlayManager = createOverlayManager(map, renderers, eqLayer);

  // Isolate all floating HUD containers from Leaflet drag/scroll/click
  for (const sel of [
    ".masthead",
    ".carto-hud",
    ".map-tools",
    ".mobile-bottom-bar",
    ".mobile-map-fabs",
    "#network-banner",
    "#mode-entry-overlay"
  ]) {
    document.querySelectorAll(sel).forEach(isolateMapGestures);
  }

  const toolsSheet = initToolsSheet();
  const sheetController = initSheetController({
    onSnapChange: (snap) => {
      if (snap !== "closed") {
        toolsSheet.close();
        if (window.innerWidth < 768) {
          timelineDock?.close();
          if (state.selectedItem) setSelectedItem(null);
        }
      }
    }
  });

  const timelineDock = initTimelineDock({
    onVisibilityChange: (visible) => {
      if (visible && window.innerWidth < 768) {
        sheetController.close();
        toolsSheet.close();
        if (state.selectedItem) setSelectedItem(null);
      }
    }
  });

  const methodology = initMethodologyModal();
  const tutorial = initTutorial({ sheetController, timelineDock });
  const disambigPicker = initDisambiguationPicker({
    onSelect: (feature) => {
      eqLayer.selectEarthquake(feature, { shouldFly: true });
    }
  });

  const geolocation = initGeolocation(
    map,
    Array.from(document.querySelectorAll("[data-action='locate']"))
  );

  initFiltersUI({
    onSelectSource: (nextSources) =>
      loadSeismicFeed({ feedKey: state.feedKey, activeSources: nextSources }),
    onSelectFeed: (feedKey) =>
      loadSeismicFeed({ feedKey, activeSources: state.activeSources }),
    onRefresh: () =>
      loadSeismicFeed({
        feedKey: state.feedKey,
        activeSources: state.activeSources,
        forceRefresh: true
      }),
    onFocusPortugal: () => {
      map.flyToBounds(PORTUGAL_SEISMIC_BOUNDS, { padding: [28, 28], duration: 0.8 });
      if (window.innerWidth < 768) sheetController.close();
    }
  });

  initQuakeList({
    onSelectFeature: (feature) => {
      if (window.innerWidth < 768) sheetController.close();
      eqLayer.selectEarthquake(feature, { shouldFly: true });
    },
    onRequestLocation: () => {
      if (!geolocation.isActive()) geolocation.start();
    }
  });

  initLayerPanelUI(overlayManager);
  initLegendUI({
    onOpenMethodology: (section) => methodology.open(section),
    onStartTutorial: () => tutorial.start()
  });
  initFileIO(overlayManager, sheetController);

  const shakeMapLayerGroup = window.L ? window.L.layerGroup().addTo(map) : null;

  async function renderShakeMapOverlay(prod, active) {
    if (!shakeMapLayerGroup || !window.L) return;
    shakeMapLayerGroup.clearLayers();
    if (!active || !prod) return;

    try {
      const tasks = [];
      if (prod.mmiContoursUrl) {
        tasks.push(
          fetchJsonAsset(prod.mmiContoursUrl).then((geojson) => {
            if (!geojson) return;
            window.L.geoJSON(geojson, {
              style: (feat) => {
                const mmi = feat?.properties?.value ?? feat?.properties?.mmi ?? 4;
                return {
                  color: getMmiColor(mmi),
                  weight: Number(mmi) >= 6 ? 2.4 : 1.4,
                  opacity: 0.85,
                  fillOpacity: 0.08
                };
              }
            }).addTo(shakeMapLayerGroup);
          })
        );
      }
      if (prod.ruptureUrl) {
        tasks.push(
          fetchJsonAsset(prod.ruptureUrl).then((geojson) => {
            if (!geojson) return;
            window.L.geoJSON(geojson, {
              style: {
                color: "#ef4444",
                weight: 3,
                dashArray: "6 4",
                opacity: 0.95,
                fillColor: "#ef4444",
                fillOpacity: 0.14
              }
            }).addTo(shakeMapLayerGroup);
          })
        );
      }
      await Promise.all(tasks);
      showToast(t("usgs_shakemap_loaded"), "success", 2000);
    } catch {
      showToast(t("feed_error_toast"), "error", 3200);
    }
  }

  const detailSheet = initDetailSheet({
    onClose: () => setSelectedItem(null),
    onRecenter: (item) => {
      if (item.type === "earthquake") eqLayer.flyToFeature(item.feature);
      else overlayManager.fitSelectedVectorFeature(item);
    },
    onToggleSpatialFilter: (item) => {
      if (!item) return;
      const isSame =
        state.spatialFilter?.type === item.type && state.spatialFilter.id === item.id;
      if (isSame) {
        setSpatialFilter(null);
        return;
      }
      if (item.type === "plate") {
        const features = overlayManager.getPlateFeatures(item.id);
        setSpatialFilter({
          type: "plate",
          id: item.id,
          label: translatePlateName(item.id),
          features
        });
      } else if (item.type === "fault") {
        const coords = item.feature?.geometry?.coordinates || [];
        setSpatialFilter({
          type: "fault",
          id: item.id,
          label: item.stats?.name || item.id,
          coords,
          radiusKm: 100
        });
      }
    },
    onOpenMethodology: (section) => methodology.open(section),
    onStartTsunamiSim: (feature, onTick) => eqLayer.startTsunamiSimulation(feature, onTick),
    onStopTsunamiSim: () => eqLayer.stopTsunamiSimulation(),
    onToggleShakeMap: (prod, active) => renderShakeMapOverlay(prod, active),
    getFaultFeatures: () => overlayManager.getFaultFeatures()
  });

  const crossSection = initCrossSection({ map, eqLayer });

  /* ---------- Unified Touch Map Tap Resolver (Fat-Finger + Disambiguation + Vectors) ---------- */

  map.on("click", (ev) => {
    if (crossSection.handleMapTap(ev.latlng)) return;

    // 1. Check earthquakes within generous 48×48 px touch target
    const hits = eqLayer.findQuakesNearPoint(ev.containerPoint);
    if (hits.length === 1) {
      if (window.innerWidth < 768) {
        sheetController.close();
        toolsSheet.close();
      }
      eqLayer.selectEarthquake(hits[0], { shouldFly: true });
      return;
    }
    if (hits.length >= 2) {
      if (window.innerWidth < 768) {
        sheetController.close();
        toolsSheet.close();
      }
      disambigPicker.open(hits);
      return;
    }

    // 2. Check active faults or tectonic plate boundaries within 44 px touch corridor
    if (overlayManager.trySelectVectorAt(ev.containerPoint)) {
      if (window.innerWidth < 768) {
        sheetController.close();
        toolsSheet.close();
      }
      return;
    }

    // 3. Empty map tap -> dismiss active overlays/selections cleanly
    if (disambigPicker.isOpen()) disambigPicker.close();
    if (toolsSheet.isOpen()) toolsSheet.close();
    if (state.selectedItem) setSelectedItem(null);
    if (window.innerWidth < 768 && sheetController.getSnap() !== "closed") {
      sheetController.close();
    }
  });

  /* ---------- Spatial Filter Chip & Swarm Radar ---------- */

  const spatialChip = document.getElementById("spatial-filter-chip");
  function syncSpatialFilterChip() {
    if (!spatialChip) return;
    const sf = state.spatialFilter;
    if (!sf) {
      spatialChip.hidden = true;
      spatialChip.textContent = "";
      return;
    }
    const label =
      sf.type === "plate"
        ? t("spatial_filter_plate", { name: translatePlateName(sf.id) })
        : t("spatial_filter_fault", { name: sf.label });
    spatialChip.textContent = `${label} ×`;
    spatialChip.hidden = false;
  }
  spatialChip?.addEventListener("click", () => setSpatialFilter(null));
  subscribe("spatialFilter:changed", syncSpatialFilterChip);
  subscribe("lang:changed", syncSpatialFilterChip);

  const swarmChip = document.getElementById("swarm-radar-chip");
  let currentSwarm = null;
  function syncSwarmRadar() {
    if (!swarmChip) return;
    currentSwarm = detectSeismicSwarm(state.filteredFeatures, { radiusKm: 35, minEvents: 5 });
    if (!currentSwarm) {
      swarmChip.hidden = true;
      swarmChip.textContent = "";
      return;
    }
    const baseText = t("obs_swarm_badge", {
      count: formatInt(currentSwarm.count),
      label: currentSwarm.label,
      mag: currentSwarm.maxMag.toFixed(1)
    });
    swarmChip.textContent =
      currentSwarm.bValue != null ? `${baseText} · b=${currentSwarm.bValue.toFixed(2)}` : baseText;
    swarmChip.hidden = false;
  }
  swarmChip?.addEventListener("click", () => {
    if (!currentSwarm) return;
    hapticSelection();
    map.flyToBounds(currentSwarm.bounds, { padding: [48, 48], maxZoom: 9, duration: 0.8 });
  });
  subscribe("filter:changed", syncSwarmRadar);
  subscribe("lang:changed", syncSwarmRadar);

  /* ---------- Map Chrome Buttons & Tools Sheet Actions ---------- */

  document.getElementById("zoom-in-btn")?.addEventListener("click", () => map.zoomIn());
  document.getElementById("zoom-out-btn")?.addEventListener("click", () => map.zoomOut());
  document.querySelectorAll("[data-action='reset-view']").forEach((btn) =>
    btn.addEventListener("click", () => {
      hapticSelection();
      toolsSheet.close();
      resetGlobalView(map);
    })
  );
  document.querySelectorAll("[data-action='tutorial']").forEach((btn) =>
    btn.addEventListener("click", () => {
      toolsSheet.close();
      tutorial.start();
    })
  );
  document.querySelectorAll("[data-action='methodology']").forEach((btn) =>
    btn.addEventListener("click", () => {
      toolsSheet.close();
      methodology.open("all");
    })
  );
  document.querySelectorAll("[data-action='open-legend']").forEach((btn) =>
    btn.addEventListener("click", () => {
      toolsSheet.close();
      sheetController.setActiveTab("legend");
      sheetController.open("full");
    })
  );
  document.querySelectorAll("[data-action='cross-section']").forEach((btn) =>
    btn.addEventListener("click", () => toolsSheet.close())
  );

  // Share current map view via native Share Sheet / Web Share / Clipboard
  function buildShareUrl() {
    const c = map.getCenter();
    const z = map.getZoom().toFixed(1);
    const sources = Array.from(state.activeSources || []).join(",");
    const hash = `#lat=${c.lat.toFixed(3)}&lng=${c.lng.toFixed(3)}&z=${z}&feed=${state.feedKey}&sources=${sources}&mode=${state.appMode}`;
    const base = /^https?:$/i.test(window.location.protocol) && window.location.hostname !== "localhost"
      ? `${window.location.origin}${window.location.pathname}`
      : "https://edgarfigueira.github.io/portfolio/earthquakes.html";
    return `${base}${hash}`;
  }

  document.querySelectorAll("[data-action='share']").forEach((btn) =>
    btn.addEventListener("click", async () => {
      toolsSheet.close();
      const url = buildShareUrl();
      const res = await shareContent({
        title: t("brand_title"),
        text: `${t("brand_title")} (${formatInt(state.filteredFeatures.length)})`,
        url
      });
      if (res.ok) showToast(t("share_view_copied"), "success", 2200);
    })
  );

  // Coords readout (updated on map moveend — touch-friendly, no desktop mousemove spam!)
  const coordsEl = document.getElementById("coords-readout");
  if (coordsEl) {
    const updateCenter = () => {
      const c = map.getCenter();
      coordsEl.textContent = formatCoords(c.lat, c.lng);
    };
    map.on("moveend", updateCenter);
    updateCenter();
  }

  // Localize collapsible credits label
  function syncMapCreditsLabel() {
    const el = document.querySelector("#app-stage .leaflet-control-attribution .attr-toggle");
    if (el) el.textContent = t("map_credits");
  }
  subscribe("lang:changed", syncMapCreditsLabel);
  syncMapCreditsLabel();

  /* ---------- Live Observatory Mode (60s auto-refresh + audio chime) ---------- */

  const liveBtns = Array.from(document.querySelectorAll("[data-action='observatory']"));
  const soundBtns = Array.from(document.querySelectorAll("[data-action='sound']"));
  const tickerEl = document.getElementById("observatory-ticker");
  let liveMode = false;
  let soundEnabled = false;
  let liveTimer = null;
  let knownIds = new Set();

  function syncObservatoryTicker() {
    if (!tickerEl) return;
    if (!liveMode) {
      tickerEl.hidden = true;
      tickerEl.textContent = "";
      return;
    }
    const energy = computeTotalRadiatedEnergy(state.filteredFeatures);
    const latest = state.filteredFeatures[0];
    const latestStr = latest
      ? `M ${(latest.properties?.mag ?? 0).toFixed(1)} · ${latest.properties?.localPlace || latest.properties?.place || ""}`
      : "—";
    tickerEl.textContent = t("obs_ticker_text", { energy: energy.tntLabel, latest: latestStr });
    tickerEl.hidden = false;
  }

  function setLiveMode(enabled) {
    liveMode = enabled;
    for (const b of liveBtns) {
      b.setAttribute("aria-pressed", String(enabled));
      b.classList.toggle("is-live-active", enabled);
    }
    for (const s of soundBtns) s.hidden = !enabled;
    if (liveTimer) {
      clearInterval(liveTimer);
      liveTimer = null;
    }
    if (enabled) {
      knownIds = new Set(state.features.map((f) => f.id).filter(Boolean));
      syncObservatoryTicker();
      showToast(t("obs_live_on"), "success", 2400);
      liveTimer = setInterval(() => {
        if (state.isOnline) {
          loadSeismicFeed({
            feedKey: state.feedKey,
            activeSources: state.activeSources,
            forceRefresh: true,
            silent: true
          });
        }
      }, 60000);
    } else {
      syncObservatoryTicker();
    }
  }

  for (const b of liveBtns) {
    b.addEventListener("click", () => {
      hapticSelection();
      setLiveMode(!liveMode);
    });
  }
  for (const s of soundBtns) {
    s.addEventListener("click", () => {
      hapticSelection();
      soundEnabled = !soundEnabled;
      for (const sb of soundBtns) {
        sb.setAttribute("aria-pressed", String(soundEnabled));
        sb.classList.toggle("is-live-active", soundEnabled);
      }
      if (soundEnabled) playSeismicChime(4.0, 15);
    });
  }

  subscribe("feed:loaded", () => {
    if (liveMode) {
      const fresh = state.features.filter((f) => f.id && !knownIds.has(f.id));
      for (const f of state.features) if (f.id) knownIds.add(f.id);
      if (fresh.length > 0) {
        recordAlertHistory(fresh, { isTest: false, markUnread: true });
        const top = fresh[0];
        const mag = Number(top.properties?.mag ?? 0);
        const depth = top.geometry?.coordinates?.[2] ?? 10;
        showToast(
          t("obs_new_quake", {
            mag: mag.toFixed(1),
            place: top.properties?.localPlace || top.properties?.place || ""
          }),
          "warn",
          10000,
          {
            actionLabel: t("alerts_toast_view_btn"),
            onClick: () => eqLayer.selectEarthquake(top, { shouldFly: true })
          }
        );
        if (soundEnabled) playSeismicChime(mag, depth);
      }
    }
    syncObservatoryTicker();
    syncConnectivityBanner();
  });
  subscribe("filter:changed", syncObservatoryTicker);
  subscribe("lang:changed", () => {
    syncObservatoryTicker();
    syncConnectivityBanner();
  });
  subscribe("network:changed", syncConnectivityBanner);
  subscribe("feed:error", syncConnectivityBanner);

  // Retry button in Offline / Stale / Error Banner
  document.getElementById("network-retry-btn")?.addEventListener("click", () => {
    hapticSelection();
    if (state.appMode === "historical") {
      loadHistoricalArchive(map, { silent: false });
    } else {
      loadSeismicFeed({
        feedKey: state.feedKey,
        activeSources: state.activeSources,
        forceRefresh: true,
        silent: false
      });
    }
  });

  // Live Network Status Monitoring (Capacitor Network + browser online/offline)
  initNetworkMonitor((online) => {
    setOnlineStatus(online);
    if (online && (state.isStaleData || state.feedError)) {
      if (state.appMode === "historical") {
        loadHistoricalArchive(map, { silent: true });
      } else {
        loadSeismicFeed({
          feedKey: state.feedKey,
          activeSources: state.activeSources,
          forceRefresh: true,
          silent: true
        });
      }
    }
  });

  /* ---------- Live vs Historical Mode Switcher & Entry Overlay ---------- */

  const modeLiveBtn = document.getElementById("mode-live-btn");
  const modeHistBtn = document.getElementById("mode-hist-btn");
  const liveFiltersWrap = document.getElementById("live-filters-wrap");
  const histFiltersWrap = document.getElementById("historical-filters-wrap");
  const entryOverlay = document.getElementById("mode-entry-overlay");
  const entryLiveBtn = document.getElementById("entry-choose-live");
  const entryHistBtn = document.getElementById("entry-choose-hist");

  const histPresetGroup = document.getElementById("hist-preset-group");
  const histCustomYears = document.getElementById("hist-custom-years");
  const histStartYear = document.getElementById("hist-start-year");
  const histEndYear = document.getElementById("hist-end-year");
  const histMinMagGroup = document.getElementById("hist-minmag-group");
  const histScopeGroup = document.getElementById("hist-scope-group");
  const histSearchBtn = document.getElementById("hist-search-btn");

  let initialFeed = "day";
  let initialSources = state.activeSources;
  let initialMode = null;

  function syncModeUI(mode) {
    const isHist = mode === "historical";
    modeLiveBtn?.setAttribute("aria-pressed", String(!isHist));
    modeHistBtn?.setAttribute("aria-pressed", String(isHist));
    if (liveFiltersWrap) liveFiltersWrap.hidden = isHist;
    if (histFiltersWrap) histFiltersWrap.hidden = !isHist;
    for (const b of liveBtns) b.hidden = isHist;
    if (isHist && liveMode) setLiveMode(false);
    document.body.classList.toggle("eq-mode-historical", isHist);
    shakeMapLayerGroup?.clearLayers();
  }

  function activateMode(mode, { silent = false } = {}) {
    const next = mode === "historical" ? "historical" : "live";
    setAppMode(next);
    syncModeUI(next);
    if (entryOverlay) entryOverlay.hidden = true;
    if (next === "historical") {
      loadHistoricalArchive(map, { silent });
    } else {
      loadSeismicFeed({
        feedKey: state.feedKey || initialFeed,
        activeSources: state.activeSources || initialSources,
        silent
      });
    }
    tutorial.maybeAutoStart(next);
  }

  modeLiveBtn?.addEventListener("click", () => {
    hapticSelection();
    if (state.appMode !== "live") activateMode("live");
  });
  modeHistBtn?.addEventListener("click", () => {
    hapticSelection();
    if (state.appMode !== "historical") activateMode("historical");
  });
  entryLiveBtn?.addEventListener("click", () => {
    hapticSelection();
    activateMode("live", { silent: true });
  });
  entryHistBtn?.addEventListener("click", () => {
    hapticSelection();
    activateMode("historical", { silent: false });
    if (window.innerWidth >= 768) {
      sheetController.setActiveTab("filters");
      sheetController.open("full");
    }
  });

  // Historical controls
  histPresetGroup?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hist-preset]");
    if (!btn) return;
    hapticSelection();
    const preset = btn.dataset.histPreset;
    state.historicalQuery.preset = preset;
    for (const b of histPresetGroup.querySelectorAll("[data-hist-preset]")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    if (histCustomYears) histCustomYears.hidden = preset !== "custom";
    if (preset !== "custom") loadHistoricalArchive(map, { queryPatch: { preset } });
  });

  histMinMagGroup?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hist-mag]");
    if (!btn) return;
    hapticSelection();
    const minMag = parseFloat(btn.dataset.histMag);
    if (!Number.isFinite(minMag)) return;
    state.historicalQuery.minMag = minMag;
    for (const b of histMinMagGroup.querySelectorAll("[data-hist-mag]")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    loadHistoricalArchive(map, { queryPatch: { minMag } });
  });

  histScopeGroup?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hist-scope]");
    if (!btn) return;
    hapticSelection();
    const scope = btn.dataset.histScope === "viewport" ? "viewport" : "global";
    state.historicalQuery.scope = scope;
    for (const b of histScopeGroup.querySelectorAll("[data-hist-scope]")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    loadHistoricalArchive(map, { queryPatch: { scope } });
  });

  histSearchBtn?.addEventListener("click", () => {
    hapticSelection();
    const sYear = parseInt(histStartYear?.value || "2000", 10);
    const eYear = parseInt(histEndYear?.value || String(new Date().getUTCFullYear()), 10);
    loadHistoricalArchive(map, {
      queryPatch: {
        startYear: Number.isFinite(sYear) ? sYear : 2000,
        endYear: Number.isFinite(eYear) ? eYear : new Date().getUTCFullYear()
      }
    });
    if (window.innerWidth < 768) sheetController.close();
  });

  /* ---------- Seismic Alerts Controller & Tap-to-Epicenter Deep Linking ---------- */

  async function openAlertEpicenter(payload) {
    if (!payload) return;
    if (entryOverlay) entryOverlay.hidden = true;
    toolsSheet.close();
    disambigPicker.close();
    methodology.close();
    if (tutorial.isOpen()) tutorial.close({ persist: false });
    if (window.innerWidth < 768) {
      sheetController.close();
      timelineDock.close();
    }

    if (state.appMode !== "live") {
      setAppMode("live");
      syncModeUI("live");
    }

    const srcParts = String(payload.source || "")
      .toLowerCase()
      .split("+")
      .map((s) => s.trim())
      .filter((s) => ["usgs", "ipma", "emsc", "geonet"].includes(s));
    let sourcesChanged = false;
    const nextSources = new Set(state.activeSources);
    for (const s of srcParts) {
      if (!nextSources.has(s)) {
        nextSources.add(s);
        sourcesChanged = true;
      }
    }

    const findMatch = () => {
      if (!state.features.length) return null;
      const byId = state.features.find((f) => f.id === payload.id);
      if (byId) return byId;
      const pLat = Number(payload.lat);
      const pLng = Number(payload.lng);
      const pTime = Number(payload.time || 0);
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) return null;
      return (
        state.features.find((f) => {
          const [lng, lat] = f.geometry?.coordinates || [];
          const dt = Math.abs((f.properties?.time || 0) - pTime);
          return dt <= 90_000 && haversineKm(pLat, pLng, lat, lng) <= 50;
        }) || null
      );
    };

    const targetFeature = findMatch() || alertPayloadToFeature(payload);
    if (targetFeature) {
      eqLayer.selectEarthquake(targetFeature, { shouldFly: true });
    }

    if (payload.alertCount > 1) {
      showToast(
        t("alerts_opened_group_toast", {
          count: payload.alertCount,
          mag: Number(payload.mag ?? 0).toFixed(1)
        }),
        "info",
        3400
      );
    }

    if (!payload.isTest && state.isOnline && (sourcesChanged || !findMatch())) {
      await loadSeismicFeed({
        feedKey: state.feedKey || "day",
        activeSources: nextSources,
        forceRefresh: true,
        silent: true
      });
      const hydrated = findMatch() || targetFeature;
      if (hydrated) {
        eqLayer.selectEarthquake(hydrated, { shouldFly: false });
      }
    }
  }

  const alertsController = initAlertsController({
    map,
    onBeforeOpen: () => {
      toolsSheet.close();
      disambigPicker.close();
      if (window.innerWidth < 768) {
        sheetController.close();
        timelineDock.close();
      }
    },
    onOpenAlertEvent: openAlertEpicenter,
    onRequestLiveRefresh: () =>
      loadSeismicFeed({
        feedKey: state.feedKey || "day",
        activeSources: state.activeSources,
        forceRefresh: true,
        silent: true
      })
  });

  const iosInstallBanner = initIosInstallBanner();

  /* ---------- Android Back Button & Keyboard Escape Stack ---------- */

  let lastBackPressMs = 0;

  function handleDismissAction({ allowExitPrompt = false } = {}) {
    if (iosInstallBanner.isOpen()) {
      iosInstallBanner.close({ persist: true });
      return true;
    }
    if (tutorial.isOpen()) {
      tutorial.close({ persist: true });
      return true;
    }
    if (methodology.isOpen()) {
      methodology.close();
      return true;
    }
    if (alertsController.isOpen()) {
      alertsController.close();
      return true;
    }
    if (disambigPicker.isOpen()) {
      disambigPicker.close();
      return true;
    }
    if (toolsSheet.isOpen()) {
      toolsSheet.close();
      return true;
    }
    if (detailSheet.isOpen()) {
      return detailSheet.collapseOrClose();
    }
    if (crossSection.isOpen()) {
      crossSection.clearTransect();
      return true;
    }
    if (timelineDock.isOpen()) {
      timelineDock.close();
      return true;
    }
    if (window.innerWidth < 1024 && sheetController.getSnap() !== "closed") {
      sheetController.close();
      return true;
    }
    if (entryOverlay && !entryOverlay.hidden) {
      activateMode("live", { silent: true });
      return true;
    }

    if (allowExitPrompt) {
      const now = Date.now();
      if (now - lastBackPressMs < 2000) {
        return false; // Let Android exit app
      }
      lastBackPressMs = now;
      showToast(t("back_exit_hint"), "info", 1900);
      return true;
    }
    return false;
  }

  registerBackButtonHandler(() => handleDismissAction({ allowExitPrompt: true }));

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") handleDismissAction({ allowExitPrompt: false });
  });

  // Keep Leaflet viewport synced on orientation change / dynamic viewport resize
  const stageEl = document.getElementById("app-stage");
  if (typeof ResizeObserver === "function" && stageEl) {
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(stageEl);
  }
  window.addEventListener("orientationchange", () => {
    window.setTimeout(() => map.invalidateSize({ pan: false }), 200);
  });

  /* ---------- Deep-link Hash Restore & Initial Load ---------- */

  if (window.location.hash && window.location.hash.includes("=")) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const lat = parseFloat(params.get("lat"));
    const lng = parseFloat(params.get("lng"));
    const z = parseFloat(params.get("z"));
    if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(z)) {
      map.setView([lat, lng], z);
    }
    const fKey = params.get("feed");
    if (fKey === "hour" || fKey === "day" || fKey === "week") initialFeed = fKey;
    const srcParam = params.get("sources");
    if (srcParam) {
      const valid = srcParam
        .split(",")
        .filter((s) => ["usgs", "ipma", "emsc", "geonet"].includes(s));
      if (valid.length) initialSources = new Set(valid);
    }
    const mParam = params.get("mode");
    if (mParam === "historical" || mParam === "live") initialMode = mParam;
  }

  // If opened from the portfolio's iOS install button (?install=ios), show the live map right behind the install card
  try {
    if (!initialMode && new URLSearchParams(window.location.search).get("install") === "ios") {
      initialMode = "live";
    }
  } catch {
    /* ignore */
  }

  if (initialMode) {
    activateMode(initialMode, { silent: true });
  } else {
    syncModeUI("live");
    loadSeismicFeed({ feedKey: initialFeed, activeSources: initialSources, silent: true });
  }

  hideSplashScreen();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap);
} else {
  bootstrap();
}
