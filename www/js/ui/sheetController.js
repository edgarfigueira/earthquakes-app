/**
 * Unified Responsive Master Sheet & Tablet Side Drawer Controller:
 * - Smartphone (< 768px): Draggable 3-snap Bottom Sheet (closed / half / full)
 *   with drag handle + header drag zone, swipe velocity detection, and gesture isolation.
 * - Tablet (768px–1023px): Collapsible Master-Detail side drawer (closed by default).
 * - Wide Tablet / Desktop (>= 1024px): Master-Detail side drawer (open by default).
 */

import { isolateMapGestures } from "../map/mapInit.js";
import { hapticSelection } from "../platform/nativeBridge.js";

export function initSheetController({ onSnapChange } = {}) {
  const sheet = document.getElementById("control-sheet");
  const scrim = document.getElementById("sheet-scrim");
  const handleZone = document.getElementById("sheet-handle");
  const headerZone = sheet?.querySelector(".sheet-header");
  const toggleBtn = document.getElementById("panel-toggle-btn");
  const closeBtn = document.getElementById("sheet-close-btn");
  const tabBtns = Array.from(document.querySelectorAll("#control-sheet .tab-btn"));
  const tabPanels = Array.from(document.querySelectorAll("#control-sheet .tab-panel"));
  const mobileNavBtns = Array.from(document.querySelectorAll(".mobile-nav-btn[data-sheet-tab]"));

  isolateMapGestures(sheet);
  isolateMapGestures(scrim);

  let snap = window.innerWidth >= 1024 ? "full" : "closed";
  let activeTab = "list";

  function isMobile() {
    return window.innerWidth < 768;
  }

  function syncMobileNav() {
    const isOpen = snap !== "closed";
    for (const btn of mobileNavBtns) {
      const isCurrent = isOpen && btn.dataset.sheetTab === activeTab;
      btn.setAttribute("aria-pressed", String(isCurrent));
      btn.classList.toggle("is-active", isCurrent);
    }
  }

  function applySnap(nextSnap) {
    const changed = snap !== nextSnap;
    snap = nextSnap;
    sheet.dataset.snap = snap;
    sheet.style.transform = "";

    const isOpen = snap !== "closed";
    document.body.classList.toggle("panel-open", isOpen);
    toggleBtn?.setAttribute("aria-expanded", String(isOpen));
    sheet.setAttribute("aria-hidden", String(!isOpen));

    const showScrim = isMobile() && snap === "full";
    scrim?.classList.toggle("is-visible", showScrim);

    syncMobileNav();
    if (changed) onSnapChange?.(snap);
  }

  function open(preferredSnap) {
    const target = preferredSnap || (isMobile() ? "half" : "full");
    applySnap(target);
  }

  function close() {
    applySnap("closed");
  }

  function toggle() {
    if (snap === "closed") open();
    else close();
  }

  function setActiveTab(tabId) {
    activeTab = tabId;
    for (const btn of tabBtns) {
      const selected = btn.dataset.tab === tabId;
      btn.setAttribute("aria-selected", String(selected));
    }
    for (const panel of tabPanels) {
      panel.classList.toggle("is-active", panel.dataset.panel === tabId);
    }
    const body = sheet?.querySelector(".sheet-body");
    if (body) body.scrollTop = 0;
    syncMobileNav();
  }

  toggleBtn?.addEventListener("click", () => {
    hapticSelection();
    toggle();
  });
  closeBtn?.addEventListener("click", () => {
    hapticSelection();
    close();
  });
  scrim?.addEventListener("click", close);

  for (const btn of tabBtns) {
    btn.addEventListener("click", () => {
      hapticSelection();
      setActiveTab(btn.dataset.tab);
      if (snap === "closed") open();
    });
  }

  // Smartphone Bottom Thumb Navigation Bar integration
  for (const btn of mobileNavBtns) {
    btn.addEventListener("click", () => {
      hapticSelection();
      const targetTab = btn.dataset.sheetTab;
      if (snap !== "closed" && activeTab === targetTab) {
        close();
      } else {
        setActiveTab(targetTab);
        open(targetTab === "list" ? "half" : "half");
      }
    });
  }

  /* ---------- Smooth Touch Drag with Flick Velocity Detection ---------- */

  let dragging = false;
  let startY = 0;
  let lastY = 0;
  let lastTs = 0;
  let velocityPxMs = 0;
  let startTranslatePct = 0;
  let currentTranslatePct = 0;

  function snapToPct(s) {
    if (s === "full") return 0;
    if (s === "half") return 44;
    return 105;
  }

  function bindDragZone(zone) {
    if (!zone) return;

    zone.addEventListener("pointerdown", (e) => {
      if (!isMobile()) return;
      if (e.target.closest("button, input, select, a")) return;
      dragging = true;
      startY = e.clientY;
      lastY = e.clientY;
      lastTs = performance.now();
      velocityPxMs = 0;
      startTranslatePct = snapToPct(snap);
      currentTranslatePct = startTranslatePct;
      sheet.classList.add("is-dragging");
      zone.setPointerCapture?.(e.pointerId);
    });

    zone.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastTs);
      velocityPxMs = (e.clientY - lastY) / dt;
      lastY = e.clientY;
      lastTs = now;

      const sheetH = sheet.getBoundingClientRect().height || 1;
      const deltaPct = ((e.clientY - startY) / sheetH) * 100;
      currentTranslatePct = Math.max(0, Math.min(105, startTranslatePct + deltaPct));
      sheet.style.transform = `translateY(${currentTranslatePct}%)`;
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      sheet.classList.remove("is-dragging");

      // Fast flick gesture overrides threshold
      if (velocityPxMs > 0.55) {
        applySnap(snap === "full" && currentTranslatePct < 60 ? "half" : "closed");
        hapticSelection();
        return;
      }
      if (velocityPxMs < -0.55) {
        applySnap("full");
        hapticSelection();
        return;
      }

      if (currentTranslatePct < 24) {
        applySnap("full");
      } else if (currentTranslatePct < 72) {
        applySnap("half");
      } else {
        applySnap("closed");
      }
      hapticSelection();
    }

    zone.addEventListener("pointerup", endDrag);
    zone.addEventListener("pointercancel", endDrag);
  }

  bindDragZone(handleZone);
  bindDragZone(headerZone);

  handleZone?.addEventListener("click", () => {
    if (!isMobile()) return;
    hapticSelection();
    applySnap(snap === "full" ? "half" : "full");
  });

  window.addEventListener("resize", () => {
    if (!isMobile() && snap === "half") {
      applySnap("full");
    } else {
      applySnap(snap);
    }
  });

  setActiveTab(activeTab);
  applySnap(snap);

  return {
    open,
    close,
    toggle,
    setActiveTab,
    getActiveTab: () => activeTab,
    getSnap: () => snap
  };
}
