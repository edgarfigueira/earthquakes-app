/**
 * Scientific Transparency Modal — Methodology, Data Sources & Equations (8 languages).
 */

import { getLang, subscribe } from "../i18n/index.js";
import { METHODOLOGY_CONTENT } from "../i18n/translations-science.js";
import { isolateMapGestures } from "../map/mapInit.js";

export function initMethodologyModal() {
  const backdrop = document.getElementById("methodology-backdrop");
  const modal = document.getElementById("methodology-modal");
  const bodyEl = document.getElementById("methodology-body");
  const closeBtn = document.getElementById("methodology-close-btn");

  isolateMapGestures(modal);
  isolateMapGestures(backdrop);

  function renderContent() {
    if (!bodyEl) return;
    const lang = getLang();
    bodyEl.innerHTML = METHODOLOGY_CONTENT[lang] || METHODOLOGY_CONTENT.en || METHODOLOGY_CONTENT.pt;
  }

  function open(focusSection = "all") {
    if (!modal || !backdrop) return;
    renderContent();
    backdrop.classList.add("is-open");
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    backdrop.setAttribute("aria-hidden", "false");

    if (bodyEl) {
      if (focusSection && focusSection !== "all") {
        const target = bodyEl.querySelector(`[data-section="${focusSection}"]`);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          bodyEl.scrollTop = 0;
        }
      } else {
        bodyEl.scrollTop = 0;
      }
    }
  }

  function close() {
    if (!modal || !backdrop) return;
    backdrop.classList.remove("is-open");
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    backdrop.setAttribute("aria-hidden", "true");
  }

  function isOpen() {
    return modal?.classList.contains("is-open") || false;
  }

  closeBtn?.addEventListener("click", close);
  backdrop?.addEventListener("click", close);

  subscribe("lang:changed", () => {
    if (isOpen()) renderContent();
  });

  renderContent();

  return { open, close, isOpen };
}
