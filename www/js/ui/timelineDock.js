/**
 * Thumb-Reachable, Gesture-Isolated Collapsible Timeline Scrubber Dock:
 * - Independently toggleable from the thumb bar so users can animate seismic chronology
 *   while watching the full map live (not buried inside Layers tab!)
 * - Dragging the range knob never drags or zooms the Leaflet map underneath
 */

import { USGS_FEEDS } from "../config.js";
import { t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { hapticSelection } from "../platform/nativeBridge.js";
import { getActiveTimeWindow, recomputeFilteredFeatures, state, subscribe } from "../state.js";
import { formatShortUtc, formatUtcDateTime } from "../utils/format.js";

const PLAY_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>`;
const PAUSE_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;

export function initTimelineDock({ onVisibilityChange } = {}) {
  const dock = document.getElementById("timeline-dock");
  const toggleBtns = Array.from(document.querySelectorAll("[data-action='timeline']"));
  const closeBtn = document.getElementById("timeline-close-btn");
  const slider = document.getElementById("time-slider");
  const playBtn = document.getElementById("play-btn");
  const readoutEl = document.getElementById("timeline-readout");
  const modeBtn = document.getElementById("timeline-mode-btn");

  isolateMapGestures(dock);

  let playTimer = null;
  let openState = false;

  function syncToggleButtons() {
    for (const btn of toggleBtns) {
      btn.setAttribute("aria-pressed", String(openState));
      btn.classList.toggle("is-active", openState);
    }
  }

  function open() {
    if (!dock) return;
    openState = true;
    dock.hidden = false;
    document.body.classList.add("timeline-open");
    syncToggleButtons();
    onVisibilityChange?.(true);
  }

  function close() {
    if (!dock) return;
    stopAnim();
    openState = false;
    dock.hidden = true;
    document.body.classList.remove("timeline-open");
    syncToggleButtons();
    onVisibilityChange?.(false);
  }

  function toggle() {
    hapticSelection();
    if (openState) close();
    else open();
  }

  function renderReadout() {
    if (!readoutEl || !modeBtn) return;
    const { start, end } = getActiveTimeWindow();

    if (state.appMode === "historical") {
      const fmtDate = (ms) => new Date(ms).toISOString().slice(0, 10);
      if (state.timelineMode === "window") {
        modeBtn.textContent = t("timeline_window_hist");
        readoutEl.textContent = `${fmtDate(start)} → ${fmtDate(end)}`;
      } else {
        modeBtn.textContent = t("timeline_cumulative");
        if (state.currentStep >= state.totalSteps) {
          readoutEl.textContent = t("timeline_full", { period: t("mode_hist_short") });
        } else {
          readoutEl.textContent = t("timeline_until", { time: fmtDate(end) });
        }
      }
      return;
    }

    const feed = USGS_FEEDS[state.feedKey] || USGS_FEEDS.day;
    const periodSub = t(`period_${feed.key}_sub`);

    if (state.timelineMode === "window") {
      modeBtn.textContent = t(`timeline_window_${feed.key}`);
      if (state.feedKey === "week") {
        readoutEl.textContent = `${formatUtcDateTime(start)} → ${formatShortUtc(end)}`;
      } else {
        readoutEl.textContent = `${formatShortUtc(start)}–${formatShortUtc(end)} UTC`;
      }
    } else {
      modeBtn.textContent = t("timeline_cumulative");
      if (state.currentStep >= state.totalSteps) {
        readoutEl.textContent = t("timeline_full", { period: periodSub });
      } else {
        readoutEl.textContent = t("timeline_until", { time: formatUtcDateTime(end) });
      }
    }
  }

  function syncSliderAttributes() {
    if (!slider) return;
    slider.min = "1";
    slider.max = String(state.totalSteps);
    slider.step = "1";
    slider.value = String(state.currentStep);
    renderReadout();
  }

  function setStep(step) {
    state.currentStep = Math.max(1, Math.min(state.totalSteps, step));
    if (slider) slider.value = String(state.currentStep);
    renderReadout();
    recomputeFilteredFeatures();
  }

  function stopAnim() {
    if (playTimer !== null) {
      window.clearInterval(playTimer);
      playTimer = null;
    }
    state.isPlaying = false;
    if (playBtn) {
      playBtn.innerHTML = PLAY_ICON;
      playBtn.setAttribute("aria-label", t("timeline_play"));
    }
  }

  function startAnim() {
    stopAnim();
    state.isPlaying = true;
    if (playBtn) {
      playBtn.innerHTML = PAUSE_ICON;
      playBtn.setAttribute("aria-label", t("timeline_pause"));
    }
    if (state.currentStep >= state.totalSteps) {
      setStep(1);
    }
    playTimer = window.setInterval(() => {
      const next = state.currentStep >= state.totalSteps ? 1 : state.currentStep + 1;
      setStep(next);
    }, 750);
  }

  slider?.addEventListener("input", (e) => {
    if (state.isPlaying) stopAnim();
    setStep(Number(e.target.value));
  });

  playBtn?.addEventListener("click", () => {
    hapticSelection();
    if (state.isPlaying) stopAnim();
    else startAnim();
  });

  modeBtn?.addEventListener("click", () => {
    hapticSelection();
    state.timelineMode = state.timelineMode === "cumulative" ? "window" : "cumulative";
    renderReadout();
    recomputeFilteredFeatures();
  });

  closeBtn?.addEventListener("click", close);
  for (const btn of toggleBtns) {
    btn.addEventListener("click", toggle);
  }

  subscribe("feed:loaded", () => {
    stopAnim();
    syncSliderAttributes();
  });

  subscribe("lang:changed", () => {
    renderReadout();
    if (playBtn) {
      playBtn.setAttribute("aria-label", state.isPlaying ? t("timeline_pause") : t("timeline_play"));
    }
  });

  syncSliderAttributes();

  return {
    open,
    close,
    toggle,
    stopAnim,
    isOpen: () => openState
  };
}
