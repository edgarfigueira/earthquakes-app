/**
 * Touch-Ergonomic Seismic Source Multi-Selector, Period Selector,
 * Magnitude Filter Chips with Live Counts, and Feed Status/Refresh Controls.
 */

import { MAG_CLASSES, USGS_FEEDS } from "../config.js";
import { t } from "../i18n/index.js";
import { hapticSelection } from "../platform/nativeBridge.js";
import { recomputeFilteredFeatures, state, subscribe } from "../state.js";
import { getActivePalette, getMagnitudeClassId } from "../utils/cartography.js";
import { formatInt, formatShortUtc } from "../utils/format.js";

const AGENCY_KEYS = ["usgs", "ipma", "emsc", "geonet"];
const AGENCY_LABELS = { usgs: "USGS", ipma: "IPMA", emsc: "EMSC", geonet: "GeoNet" };
const SOURCE_ORDER = ["combined", ...AGENCY_KEYS];

export function initFiltersUI({
  onSelectSource,
  onSelectFeed,
  onRefresh,
  onFocusPortugal
}) {
  const sourceGroup = document.getElementById("source-group");
  const sourceBreakdownEl = document.getElementById("source-breakdown");
  const focusPtBtn = document.getElementById("focus-portugal-btn");
  const periodGroup = document.getElementById("period-group");
  const magGrid = document.getElementById("mag-grid");
  const selectAllBtn = document.getElementById("mag-select-all");
  const selectMajorBtn = document.getElementById("mag-select-major");
  const feedStatusText = document.getElementById("feed-status-text");
  const refreshBtn = document.getElementById("refresh-feed-btn");
  const subtitleEl = document.getElementById("brand-subtitle");
  const countPillEl = document.getElementById("count-pill-text");

  function getActiveSourcesSet() {
    return state.activeSources instanceof Set && state.activeSources.size > 0
      ? state.activeSources
      : new Set(AGENCY_KEYS);
  }

  function getActiveBadge() {
    const active = getActiveSourcesSet();
    return AGENCY_KEYS.filter((k) => active.has(k))
      .map((k) => AGENCY_LABELS[k])
      .join(" + ");
  }

  function renderSourceButtons() {
    if (!sourceGroup) return;
    sourceGroup.innerHTML = "";
    const active = getActiveSourcesSet();
    const isCombined = active.size === AGENCY_KEYS.length;

    for (const key of SOURCE_ORDER) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "period-btn";
      btn.dataset.source = key;
      const isPressed = key === "combined" ? isCombined : !isCombined && active.has(key);
      btn.setAttribute("aria-pressed", String(isPressed));

      const title = document.createElement("span");
      title.textContent = t(`source_${key}`);

      const sub = document.createElement("span");
      sub.className = "period-btn-sub";
      sub.textContent = t(`source_${key}_sub`);

      btn.append(title, sub);
      btn.addEventListener("click", () => {
        hapticSelection();
        if (key === "combined") {
          if (!isCombined) onSelectSource?.(new Set(AGENCY_KEYS));
          return;
        }
        const next = new Set(active);
        if (isCombined) {
          onSelectSource?.(new Set([key]));
          return;
        }
        if (next.has(key)) {
          if (next.size > 1) {
            next.delete(key);
            onSelectSource?.(next);
          }
        } else {
          next.add(key);
          onSelectSource?.(next);
        }
      });
      sourceGroup.appendChild(btn);
    }
  }

  function renderSourceBreakdown() {
    if (!sourceBreakdownEl) return;
    if (!state.rawGeoJson) {
      sourceBreakdownEl.textContent = "";
      return;
    }

    const active = getActiveSourcesSet();
    const {
      usgsCount = 0,
      ipmaCount = 0,
      emscCount = 0,
      geonetCount = 0,
      mergedDuplicates = 0
    } = state.feedStats || {};

    if (active.size > 1) {
      const countsMap = { usgs: usgsCount, ipma: ipmaCount, emsc: emscCount, geonet: geonetCount };
      const parts = AGENCY_KEYS.filter((k) => active.has(k)).map(
        (k) => `${AGENCY_LABELS[k]}: ${formatInt(countsMap[k])}`
      );
      if (mergedDuplicates > 0) {
        parts.push(t("source_stats_merged_short", { dedup: formatInt(mergedDuplicates) }));
      }
      sourceBreakdownEl.textContent = parts.join(" · ");
    } else if (active.has("ipma")) {
      sourceBreakdownEl.textContent = t("source_stats_ipma", { ipma: formatInt(ipmaCount) });
    } else if (active.has("emsc")) {
      sourceBreakdownEl.textContent = t("source_stats_emsc", { emsc: formatInt(emscCount) });
    } else if (active.has("geonet")) {
      sourceBreakdownEl.textContent = t("source_stats_geonet", { geonet: formatInt(geonetCount) });
    } else {
      sourceBreakdownEl.textContent = t("source_stats_usgs", { usgs: formatInt(usgsCount) });
    }
  }

  function renderPeriodButtons() {
    if (!periodGroup) return;
    periodGroup.innerHTML = "";
    const badge = getActiveBadge();

    for (const feed of Object.values(USGS_FEEDS)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "period-btn";
      btn.dataset.feed = feed.key;
      btn.setAttribute("aria-pressed", String(state.feedKey === feed.key));

      const title = document.createElement("span");
      title.textContent = t(`period_${feed.key}`);
      const sub = document.createElement("span");
      sub.className = "period-btn-sub";
      sub.textContent = badge;

      btn.append(title, sub);
      btn.addEventListener("click", () => {
        hapticSelection();
        if (state.feedKey !== feed.key) onSelectFeed?.(feed.key);
      });
      periodGroup.appendChild(btn);
    }
  }

  function countByMagClass() {
    const counts = new Map(MAG_CLASSES.map((c) => [c.id, 0]));
    for (const feature of state.features) {
      const id = getMagnitudeClassId(feature.properties?.mag);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    return counts;
  }

  function renderMagChips() {
    if (!magGrid) return;
    const counts = countByMagClass();
    const palette = getActivePalette(state.activeBasemap);
    const eqCfg = state.layerColors.earthquakes;
    magGrid.innerHTML = "";

    for (const cls of MAG_CLASSES) {
      const isActive = state.activeMagClasses.has(cls.id);
      const count = counts.get(cls.id) || 0;
      const swatchColor =
        eqCfg.mode === "custom"
          ? eqCfg.customColor
          : palette.magColors[cls.id]?.color || "#f59e0b";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mag-chip";
      btn.setAttribute("aria-pressed", String(isActive));

      const left = document.createElement("span");
      left.className = "mag-chip-left";

      const swatch = document.createElement("span");
      swatch.className = "mag-swatch";
      swatch.style.backgroundColor = swatchColor;

      const label = document.createElement("span");
      label.className = "mag-label";
      label.textContent = cls.label;

      left.append(swatch, label);

      const badge = document.createElement("span");
      badge.className = "mag-count";
      badge.textContent = formatInt(count);

      btn.append(left, badge);
      btn.addEventListener("click", () => {
        hapticSelection();
        if (state.activeMagClasses.has(cls.id)) state.activeMagClasses.delete(cls.id);
        else state.activeMagClasses.add(cls.id);
        renderMagChips();
        recomputeFilteredFeatures();
      });

      magGrid.appendChild(btn);
    }
  }

  focusPtBtn?.addEventListener("click", () => {
    hapticSelection();
    onFocusPortugal?.();
  });

  selectAllBtn?.addEventListener("click", () => {
    hapticSelection();
    state.activeMagClasses = new Set(MAG_CLASSES.map((c) => c.id));
    renderMagChips();
    recomputeFilteredFeatures();
  });

  selectMajorBtn?.addEventListener("click", () => {
    hapticSelection();
    state.activeMagClasses = new Set(MAG_CLASSES.filter((c) => c.id >= 4).map((c) => c.id));
    renderMagChips();
    recomputeFilteredFeatures();
  });

  refreshBtn?.addEventListener("click", () => {
    hapticSelection();
    onRefresh?.();
  });

  function updateStatus() {
    const feed = USGS_FEEDS[state.feedKey] || USGS_FEEDS.day;
    const badge = getActiveBadge();
    if (subtitleEl) {
      subtitleEl.textContent =
        state.appMode === "historical"
          ? `${t("mode_hist_short")} · USGS`
          : `${t(`period_${feed.key}_sub`)} · ${badge}`;
    }
    if (feedStatusText) {
      if (state.isLoadingFeed) {
        feedStatusText.textContent = t("feed_loading");
      } else if (state.lastUpdated) {
        feedStatusText.textContent = t("feed_updated_at", {
          time: formatShortUtc(state.lastUpdated)
        });
      } else {
        feedStatusText.textContent = t("feed_empty");
      }
    }
    refreshBtn?.classList.toggle("is-spinning", state.isLoadingFeed);
  }

  function updateCountPill({ filtered, total }) {
    if (!countPillEl) return;
    if (filtered.length === total) {
      countPillEl.textContent = `${formatInt(total)}`;
    } else {
      countPillEl.textContent = `${formatInt(filtered.length)}/${formatInt(total)}`;
    }
  }

  subscribe("feed:loading", updateStatus);
  subscribe("mode:changed", updateStatus);
  subscribe("feed:loaded", () => {
    renderSourceButtons();
    renderSourceBreakdown();
    renderPeriodButtons();
    renderMagChips();
    updateStatus();
  });
  subscribe("basemap:changed", renderMagChips);
  subscribe("style:changed", renderMagChips);
  subscribe("filter:changed", updateCountPill);
  subscribe("lang:changed", () => {
    renderSourceButtons();
    renderSourceBreakdown();
    renderPeriodButtons();
    renderMagChips();
    updateStatus();
    if (state.rawGeoJson) {
      updateCountPill({ filtered: state.filteredFeatures, total: state.features.length });
    }
  });

  renderSourceButtons();
  renderSourceBreakdown();
  renderPeriodButtons();
  renderMagChips();
  updateStatus();
}
