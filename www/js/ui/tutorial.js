/**
 * Touch-Friendly Mode-Contextualized Guided Walkthrough (Live vs Historical):
 * - Starts strictly AFTER mode selection
 * - Scrolls only `.sheet-body` internally so full-bleed map stage never shifts
 */

import { subscribe, t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { state } from "../state.js";

const STORAGE_KEY_PREFIX = "atlas-sismico-tutorial-v1";

export function initTutorial({ sheetController, timelineDock }) {
  const root = document.getElementById("tutorial-root");
  const spotlight = document.getElementById("tutorial-spotlight");
  const card = document.getElementById("tutorial-card");
  const stepBadge = document.getElementById("tutorial-step-badge");
  const titleEl = document.getElementById("tutorial-title");
  const bodyEl = document.getElementById("tutorial-desc");
  const dotsEl = document.getElementById("tutorial-dots");
  const prevBtn = document.getElementById("tutorial-prev-btn");
  const nextBtn = document.getElementById("tutorial-next-btn");
  const skipBtn = document.getElementById("tutorial-skip-btn");

  isolateMapGestures(root);

  let activeIndex = -1;

  function getSteps() {
    const isHist = state.appMode === "historical";
    return [
      {
        titleKey: "tut_1_title",
        bodyKey: "tut_1_body",
        selector: ".mode-switcher",
        prepare: () => {
          timelineDock?.close();
          if (window.innerWidth < 1024) sheetController.close();
        }
      },
      {
        titleKey: isHist ? "tut_hist_2_title" : "tut_2_title",
        bodyKey: isHist ? "tut_hist_2_body" : "tut_2_body",
        selector: isHist ? "#hist-preset-group" : "#period-group",
        prepare: () => {
          timelineDock?.close();
          sheetController.setActiveTab("filters");
          sheetController.open(window.innerWidth < 768 ? "half" : "full");
        }
      },
      {
        titleKey: "tut_3_title",
        bodyKey: "tut_3_body",
        selector: "#basemap-grid",
        prepare: () => {
          timelineDock?.close();
          sheetController.setActiveTab("layers");
          sheetController.open(window.innerWidth < 768 ? "half" : "full");
        }
      },
      {
        titleKey: "tut_4_title",
        bodyKey: "tut_4_body",
        selector: ".carto-meta-box",
        prepare: () => {
          timelineDock?.close();
          sheetController.setActiveTab("legend");
          sheetController.open(window.innerWidth < 768 ? "half" : "full");
        }
      },
      {
        titleKey: isHist ? "tut_hist_5_title" : "tut_5_title",
        bodyKey: isHist ? "tut_hist_5_body" : "tut_5_body",
        selector: "#timeline-dock",
        prepare: () => {
          if (window.innerWidth < 768) sheetController.close();
          timelineDock?.open();
        }
      },
      {
        titleKey: "tut_7_title",
        bodyKey: "tut_7_body",
        selector: null,
        prepare: () => {
          timelineDock?.close();
          if (window.innerWidth < 768) sheetController.close();
        }
      }
    ];
  }

  function storageKey(mode = state.appMode) {
    return `${STORAGE_KEY_PREFIX}-${mode === "historical" ? "historical" : "live"}`;
  }

  function markCompleted() {
    try {
      window.localStorage.setItem(storageKey(), "1");
    } catch {
      /* ignore */
    }
  }

  function hasCompletedBefore(mode = state.appMode) {
    try {
      return window.localStorage.getItem(storageKey(mode)) === "1";
    } catch {
      return false;
    }
  }

  function positionSpotlightAndCard(selector) {
    if (!spotlight || !card) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const target = selector ? document.querySelector(selector) : null;

    if (target) {
      const sheetBody = target.closest(".sheet-body");
      if (sheetBody) {
        const bodyRect = sheetBody.getBoundingClientRect();
        const tRect = target.getBoundingClientRect();
        if (tRect.bottom > bodyRect.bottom - 12 || tRect.top < bodyRect.top + 8) {
          const offset = tRect.top - bodyRect.top + sheetBody.scrollTop - 16;
          sheetBody.scrollTop = Math.max(0, offset);
        }
      }
    }

    let rect = target ? target.getBoundingClientRect() : null;
    if (rect && target) {
      const sheetBody = target.closest(".sheet-body");
      if (sheetBody) {
        const br = sheetBody.getBoundingClientRect();
        const top = Math.max(rect.top, br.top);
        const bottom = Math.min(rect.bottom, br.bottom);
        const left = Math.max(rect.left, br.left);
        const right = Math.min(rect.right, br.right);
        rect = {
          top,
          bottom,
          left,
          right,
          width: Math.max(0, right - left),
          height: Math.max(0, bottom - top)
        };
      }
    }

    const validRect =
      rect &&
      rect.width > 8 &&
      rect.height > 8 &&
      rect.bottom > 0 &&
      rect.top < vh &&
      rect.right > 0 &&
      rect.left < vw;

    const pad = 6;
    if (validRect) {
      spotlight.hidden = false;
      spotlight.style.left = `${Math.max(4, rect.left - pad)}px`;
      spotlight.style.top = `${Math.max(4, rect.top - pad)}px`;
      spotlight.style.width = `${Math.min(vw - 8, rect.width + pad * 2)}px`;
      spotlight.style.height = `${Math.min(vh - 8, rect.height + pad * 2)}px`;
    } else {
      spotlight.hidden = true;
    }

    card.style.left = "0px";
    card.style.top = "0px";
    const cardRect = card.getBoundingClientRect();
    const cw = cardRect.width || Math.min(340, vw - 24);
    const ch = cardRect.height || 210;
    const margin = 14;

    let left = Math.round((vw - cw) / 2);
    let top = Math.round((vh - ch) / 2);

    if (validRect) {
      if (vw < 768) {
        if (rect.top > vh * 0.42) {
          top = Math.max(margin + 56, rect.top - ch - 14);
        } else {
          top = Math.min(vh - ch - margin - 64, rect.bottom + 14);
        }
        left = Math.round((vw - cw) / 2);
      } else {
        if (rect.left > cw + margin * 2 + 12) {
          left = rect.left - cw - 16;
          top = rect.top;
        } else if (vw - rect.right > cw + margin * 2 + 12) {
          left = rect.right + 16;
          top = rect.top;
        } else if (rect.top > ch + margin * 2 + 12) {
          left = rect.left + (rect.width - cw) / 2;
          top = rect.top - ch - 16;
        } else {
          left = rect.left + (rect.width - cw) / 2;
          top = rect.bottom + 16;
        }
      }
    }

    left = Math.max(margin, Math.min(vw - cw - margin, Math.round(left)));
    top = Math.max(margin + 12, Math.min(vh - ch - margin - 12, Math.round(top)));

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  function renderStep(idx) {
    const steps = getSteps();
    activeIndex = idx;
    const step = steps[idx];
    if (!step) return;

    step.prepare?.();

    stepBadge.textContent = t("tut_step_badge", { current: idx + 1, total: steps.length });
    titleEl.textContent = t(step.titleKey);
    bodyEl.textContent = t(step.bodyKey);

    prevBtn.textContent = t("tut_prev");
    prevBtn.disabled = idx === 0;
    nextBtn.textContent = idx === steps.length - 1 ? t("tut_finish") : t("tut_next");
    if (skipBtn) skipBtn.textContent = t("tut_skip");

    dotsEl.innerHTML = "";
    for (let i = 0; i < steps.length; i++) {
      const dot = document.createElement("span");
      dot.className = `tutorial-dot${i === idx ? " is-active" : ""}`;
      dotsEl.appendChild(dot);
    }

    window.requestAnimationFrame(() => {
      positionSpotlightAndCard(step.selector);
      window.setTimeout(() => {
        if (activeIndex === idx) positionSpotlightAndCard(step.selector);
      }, 300);
    });
  }

  function start() {
    if (!root) return;
    root.hidden = false;
    root.classList.add("is-active");
    root.setAttribute("aria-hidden", "false");
    renderStep(0);
  }

  function maybeAutoStart(mode = state.appMode) {
    if (activeIndex >= 0 || hasCompletedBefore(mode)) return;
    window.setTimeout(() => {
      if (activeIndex < 0 && !hasCompletedBefore(mode)) start();
    }, 420);
  }

  function close({ persist = true } = {}) {
    if (!root) return;
    if (document.activeElement && root.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    activeIndex = -1;
    root.classList.remove("is-active");
    root.setAttribute("aria-hidden", "true");
    root.hidden = true;
    if (persist) markCompleted();
  }

  function isOpen() {
    return activeIndex >= 0;
  }

  prevBtn?.addEventListener("click", () => {
    if (activeIndex > 0) renderStep(activeIndex - 1);
  });

  nextBtn?.addEventListener("click", () => {
    const steps = getSteps();
    if (activeIndex < steps.length - 1) renderStep(activeIndex + 1);
    else close({ persist: true });
  });

  skipBtn?.addEventListener("click", () => close({ persist: true }));

  window.addEventListener("resize", () => {
    if (activeIndex >= 0) {
      const steps = getSteps();
      positionSpotlightAndCard(steps[activeIndex]?.selector);
    }
  });

  subscribe("lang:changed", () => {
    if (activeIndex >= 0) renderStep(activeIndex);
  });

  return { start, maybeAutoStart, close, isOpen };
}
