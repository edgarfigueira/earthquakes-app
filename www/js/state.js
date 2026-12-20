/**
 * Centralized reactive application state (pub/sub) for Atlas Sísmico Mobile/PWA.
 * Tracks live/historical datasets, filters, touch selections, user GPS location,
 * network connectivity, stale-cache indicators, and list sort/search.
 */

import { DATA_SOURCES, MAG_CLASSES, USGS_FEEDS } from "./config.js";
import {
  getMagnitudeClassId,
  isPointNearLine,
  pointInGeoJsonPolygon
} from "./utils/cartography.js";

const listeners = new Map();

export const state = {
  lang: "pt",
  uiTheme: "light", // "light" | "dark"

  // Network & data freshness
  isOnline: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
  feedError: null,
  isStaleData: false,
  staleSavedAt: null,

  // User GPS position (optional, when enabled)
  userLocation: null, // null | { lat, lng, accuracy }

  // Mode
  appMode: "live", // "live" | "historical"
  historicalQuery: {
    preset: "10y",
    startYear: 2016,
    endYear: new Date().getUTCFullYear(),
    minMag: 6.5,
    scope: "global",
    totalMatched: 0
  },

  // Seismic feeds
  dataSource: "combined",
  activeSources: new Set(["usgs", "ipma", "emsc", "geonet"]),
  feedKey: "day",
  rawGeoJson: null,
  feedStats: { usgsCount: 0, ipmaCount: 0, emscCount: 0, geonetCount: 0, mergedDuplicates: 0 },
  features: [],
  filteredFeatures: [],
  lastUpdated: null,
  isLoadingFeed: false,

  // List view state (smartphone bottom sheet & tablet master-detail)
  listSort: "time", // "time" | "mag" | "distance"
  listSearch: "",

  // Temporal scrubber
  minTime: Date.now() - USGS_FEEDS.day.durationMs,
  maxTime: Date.now(),
  stepMs: USGS_FEEDS.day.stepMs,
  totalSteps: 24,
  currentStep: 24,
  timelineMode: "cumulative", // "cumulative" | "window"
  isPlaying: false,

  // Active magnitude classes
  activeMagClasses: new Set(MAG_CLASSES.map((c) => c.id)),

  // Unified selection: null | { type: "earthquake" | "fault" | "plate", id, feature, stats }
  selectedItem: null,

  // Basemap & overlays
  activeBasemap: "light",
  overlays: {
    earthquakes: { visible: true, opacity: 0.9, loaded: true, loading: false },
    heatmap: { visible: false, opacity: 0.75, loaded: true, loading: false },
    plates: { visible: true, opacity: 0.85, loaded: false, loading: false },
    faults: { visible: false, opacity: 0.85, loaded: false, loading: false }
  },

  // Customizable layer styles
  layerColors: {
    earthquakes: {
      mode: "magnitude", // "magnitude" | "depth" | "custom"
      customColor: "#ea580c"
    },
    plates: null,
    faults: null
  },

  customLayers: [],

  // Spatial & geological vector filters
  spatialFilter: null,
  faultFilters: {
    catalog: "all",
    regime: "all"
  }
};

export function subscribe(event, callback) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(callback);
  return () => listeners.get(event)?.delete(callback);
}

export function emit(event, payload) {
  const set = listeners.get(event);
  if (!set) return;
  for (const fn of set) fn(payload);
}

export function setOnlineStatus(online) {
  const next = Boolean(online);
  if (state.isOnline === next) return;
  state.isOnline = next;
  emit("network:changed", next);
}

export function setFeedError(errMsg) {
  state.feedError = errMsg || null;
  emit("feed:error", state.feedError);
}

export function setUserLocation(loc) {
  state.userLocation = loc || null;
  emit("location:changed", state.userLocation);
}

export function setSelectedItem(item) {
  state.selectedItem = item || null;
  emit("selection:changed", state.selectedItem);
}

export function setLayerColor(layerKey, colorOrNull) {
  if (layerKey === "plates" || layerKey === "faults") {
    state.layerColors[layerKey] = colorOrNull || null;
    emit("style:changed", { layerKey, color: state.layerColors[layerKey] });
  }
}

export function setEarthquakeColorStyle({ mode, customColor }) {
  if (mode) state.layerColors.earthquakes.mode = mode;
  if (customColor) state.layerColors.earthquakes.customColor = customColor;
  emit("style:changed", {
    layerKey: "earthquakes",
    style: state.layerColors.earthquakes
  });
}

export function setSpatialFilter(filter) {
  state.spatialFilter = filter || null;
  emit("spatialFilter:changed", state.spatialFilter);
  recomputeFilteredFeatures();
}

export function setFaultFilters(patch) {
  state.faultFilters = {
    ...state.faultFilters,
    ...(patch || {})
  };
  emit("faultFilters:changed", state.faultFilters);
}

export function getActiveTimeWindow() {
  const end =
    state.currentStep >= state.totalSteps
      ? state.maxTime
      : state.minTime + state.currentStep * state.stepMs;

  if (state.timelineMode === "window") {
    const start = Math.max(state.minTime, end - state.stepMs);
    return { start, end };
  }
  return { start: state.minTime, end };
}

export function recomputeFilteredFeatures() {
  const { start, end } = getActiveTimeWindow();
  const isFullRange =
    state.timelineMode === "cumulative" && state.currentStep >= state.totalSteps;
  const sf = state.spatialFilter;

  state.filteredFeatures = state.features.filter((feature) => {
    const magClass = getMagnitudeClassId(feature.properties?.mag);
    if (!state.activeMagClasses.has(magClass)) return false;

    if (!isFullRange) {
      const t = feature.properties?.time;
      if (typeof t === "number" && (t < start || t > end)) return false;
    }

    if (sf) {
      const coords = feature?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return false;
      const [lng, lat] = coords;
      if (sf.type === "plate" && Array.isArray(sf.features)) {
        if (!sf.features.some((pf) => pointInGeoJsonPolygon(lng, lat, pf.geometry))) {
          return false;
        }
      } else if (sf.type === "fault" && Array.isArray(sf.coords)) {
        if (!isPointNearLine(lng, lat, sf.coords, sf.radiusKm || 100)) {
          return false;
        }
      }
    }

    return true;
  });

  emit("filter:changed", {
    filtered: state.filteredFeatures,
    total: state.features.length
  });
}

export function setFeedData(
  feedKey,
  geojson,
  { dataSource, activeSources, stats, nowMs, isStale = false, savedAt = null } = {}
) {
  const feed = USGS_FEEDS[feedKey] || USGS_FEEDS.day;
  const sourceCfg =
    DATA_SOURCES[dataSource] || DATA_SOURCES[state.dataSource] || DATA_SOURCES.combined;
  const now = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
  const features = Array.isArray(geojson?.features) ? geojson.features : [];

  if (activeSources instanceof Set && activeSources.size > 0) {
    state.activeSources = new Set(activeSources);
  }
  state.dataSource = state.activeSources.size === 4 ? "combined" : sourceCfg.key;
  state.feedKey = feed.key;
  state.rawGeoJson = geojson;
  state.feedStats = stats || {
    usgsCount: 0,
    ipmaCount: 0,
    emscCount: 0,
    geonetCount: 0,
    mergedDuplicates: 0
  };
  state.features = features;
  state.lastUpdated = savedAt || now;
  state.isStaleData = Boolean(isStale);
  state.staleSavedAt = isStale ? savedAt || now : null;
  state.feedError = null;
  state.maxTime = now;
  state.minTime = now - feed.durationMs;
  state.stepMs = feed.stepMs;
  state.totalSteps = Math.max(1, Math.round(feed.durationMs / feed.stepMs));
  state.currentStep = state.totalSteps;

  if (
    state.selectedItem?.type === "earthquake" &&
    !features.some((f) => f.id === state.selectedItem.id)
  ) {
    setSelectedItem(null);
  }

  emit("feed:loaded", {
    feed,
    dataSource: state.dataSource,
    stats: state.feedStats,
    count: features.length,
    isStale: state.isStaleData
  });
  recomputeFilteredFeatures();
}

export function setAppMode(mode) {
  const next = mode === "historical" ? "historical" : "live";
  if (state.appMode === next) return;
  state.appMode = next;
  emit("mode:changed", next);
}

export function setHistoricalData(
  geojson,
  { minTime, maxTime, query, totalMatched, nowMs } = {}
) {
  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  const now = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
  const minT =
    typeof minTime === "number" && Number.isFinite(minTime)
      ? minTime
      : now - 365 * 24 * 3600 * 1000;
  const maxT =
    typeof maxTime === "number" && Number.isFinite(maxTime) && maxTime > minT ? maxTime : now;
  const steps = 24;

  state.appMode = "historical";
  state.isStaleData = false;
  state.staleSavedAt = null;
  state.feedError = null;
  if (query) {
    state.historicalQuery = {
      ...state.historicalQuery,
      ...query,
      totalMatched: Number(totalMatched ?? features.length)
    };
  }
  state.rawGeoJson = geojson;
  state.features = features;
  state.lastUpdated = now;
  state.minTime = minT;
  state.maxTime = maxT;
  state.totalSteps = steps;
  state.stepMs = Math.max(1, (maxT - minT) / steps);
  state.currentStep = steps;
  state.feedStats = {
    usgsCount: features.length,
    ipmaCount: 0,
    emscCount: 0,
    geonetCount: 0,
    mergedDuplicates: 0
  };

  if (
    state.selectedItem?.type === "earthquake" &&
    !features.some((f) => f.id === state.selectedItem.id)
  ) {
    setSelectedItem(null);
  }

  emit("feed:loaded", {
    feed: { key: "historical" },
    dataSource: "usgs_archive",
    stats: state.feedStats,
    count: features.length,
    isStale: false
  });
  recomputeFilteredFeatures();
}
