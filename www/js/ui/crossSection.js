/**
 * Touch-Native Multi-Vertex 2D Wadati–Benioff Depth Cross-Section:
 * - Tap map to place vertices with thumb-accessible floating Finish / Undo / Cancel bar
 *   (no desktop dblclick or Enter key required!)
 * - Full pointer/touch scrubbing across the SVG depth profile AND a thumb-friendly
 *   scrub range bar synced live with the map cursor marker
 * - Generous touch proximity snap to select individual hypocenters in the 2D profile
 */

import { t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { hapticSelection, hapticTap } from "../platform/nativeBridge.js";
import { state, subscribe } from "../state.js";
import {
  getActivePalette,
  getEarthquakeFillColor,
  getMagnitudeRadius,
  safeMagnitude
} from "../utils/cartography.js";
import { formatInt } from "../utils/format.js";
import {
  buildCorridorPolygon,
  estimateBValue,
  interpolateAlongPolyline,
  projectPointToPolyline
} from "../utils/observatory.js";
import { showToast } from "./toast.js";

const CORRIDOR_KM = 100;
const SVG_W = 560;
const SVG_H = 186;
const PAD_L = 44;
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 26;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export function initCrossSection({ map, eqLayer }) {
  const toggleBtns = Array.from(document.querySelectorAll("[data-action='cross-section']"));
  const drawBar = document.getElementById("xsec-draw-bar");
  const finishBtn = document.getElementById("xsec-finish-btn");
  const undoBtn = document.getElementById("xsec-undo-btn");
  const cancelBtn = document.getElementById("xsec-cancel-btn");
  const panel = document.getElementById("cross-section-panel");
  const metaEl = document.getElementById("cross-section-meta");
  const scrubReadoutEl = document.getElementById("xsec-scrub-readout");
  const svgEl = document.getElementById("cross-section-svg");
  const scrubSlider = document.getElementById("xsec-scrub-slider");
  const resetBtn = document.getElementById("cross-section-reset-btn");
  const closeBtn = document.getElementById("cross-section-close-btn");

  isolateMapGestures(drawBar);
  isolateMapGestures(panel);

  const transectGroup = L.layerGroup().addTo(map);
  const cursorGroup = L.layerGroup().addTo(map);
  let drawing = false;
  let finished = false;
  let vertices = [];
  let plottedPoints = [];
  let currentTotalKm = 0;
  let guideLineEl = null;
  let guideDotEl = null;
  let cursorMarker = null;

  function syncToggleButtons() {
    const active = drawing || finished;
    for (const btn of toggleBtns) {
      btn.setAttribute("aria-pressed", String(active));
      btn.classList.toggle("is-active", active);
    }
  }

  function syncDrawBar() {
    if (!drawBar) return;
    drawBar.hidden = !drawing;
    if (finishBtn) {
      finishBtn.disabled = vertices.length < 2;
      finishBtn.textContent = t("xsec_finish_btn", { count: vertices.length });
    }
    if (undoBtn) {
      undoBtn.disabled = vertices.length === 0;
    }
  }

  function setDrawingMode(active) {
    drawing = active;
    map.getContainer().style.cursor = active ? "crosshair" : "";
    syncToggleButtons();
    syncDrawBar();
  }

  function clearScrubCursor() {
    cursorGroup.clearLayers();
    cursorMarker = null;
    if (guideLineEl) guideLineEl.setAttribute("visibility", "hidden");
    if (guideDotEl) guideDotEl.setAttribute("visibility", "hidden");
    if (scrubReadoutEl) scrubReadoutEl.textContent = t("xsec_scrub_hint");
  }

  function clearTransect() {
    transectGroup.clearLayers();
    clearScrubCursor();
    vertices = [];
    plottedPoints = [];
    currentTotalKm = 0;
    finished = false;
    if (panel) panel.hidden = true;
    document.body.classList.remove("cross-section-open");
    setDrawingMode(false);
  }

  function drawMapTransect() {
    transectGroup.clearLayers();
    if (!vertices.length) return;

    const palette = getActivePalette(state.activeBasemap);

    if (vertices.length >= 2) {
      const polyCoords = buildCorridorPolygon(vertices, CORRIDOR_KM);
      if (polyCoords.length >= 3) {
        L.polygon(polyCoords, {
          pane: "impactPane",
          color: palette.highlight,
          weight: 1.2,
          opacity: 0.5,
          dashArray: "4 4",
          fill: true,
          fillColor: palette.highlight,
          fillOpacity: 0.09,
          interactive: false
        }).addTo(transectGroup);
      }

      L.polyline(
        vertices.map((v) => [v.lat, v.lng]),
        {
          pane: "impactPane",
          color: palette.highlight,
          weight: 2.8,
          dashArray: "7 5",
          interactive: false
        }
      ).addTo(transectGroup);
    }

    vertices.forEach((v, idx) => {
      const label =
        idx === 0 ? "A" : idx === vertices.length - 1 && finished ? "B" : `P${idx + 1}`;
      L.circleMarker([v.lat, v.lng], {
        pane: "impactPane",
        radius: idx === 0 || (idx === vertices.length - 1 && finished) ? 7 : 5,
        color: "#ffffff",
        weight: 2.2,
        fillColor: palette.highlight,
        fillOpacity: 1,
        interactive: false
      })
        .bindTooltip(label, { permanent: true, direction: "top", className: "geo-tooltip" })
        .addTo(transectGroup);
    });
  }

  function updateScrubAtRatio(ratio) {
    if (!finished || vertices.length < 2 || currentTotalKm <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const svgX = PAD_L + clamped * PLOT_W;
    const targetKm = clamped * currentTotalKm;

    if (scrubSlider) {
      scrubSlider.value = String(Math.round(clamped * 100));
    }
    if (guideLineEl) {
      guideLineEl.setAttribute("x1", svgX.toFixed(1));
      guideLineEl.setAttribute("x2", svgX.toFixed(1));
      guideLineEl.setAttribute("visibility", "visible");
    }

    // Highlight nearest earthquake along the scrubbed distance
    let nearestPt = null;
    let bestDx = 18;
    for (const pt of plottedPoints) {
      const dx = Math.abs(pt.cx - svgX);
      if (dx < bestDx) {
        bestDx = dx;
        nearestPt = pt;
      }
    }

    if (guideDotEl) {
      if (nearestPt) {
        guideDotEl.setAttribute("cx", nearestPt.cx.toFixed(1));
        guideDotEl.setAttribute("cy", nearestPt.cy.toFixed(1));
        guideDotEl.setAttribute("visibility", "visible");
      } else {
        guideDotEl.setAttribute("visibility", "hidden");
      }
    }

    if (scrubReadoutEl) {
      if (nearestPt) {
        const m = safeMagnitude(nearestPt.f.properties?.mag).toFixed(1);
        scrubReadoutEl.textContent = `M ${m} · ${t("xsec_scrub_readout", {
          km: formatInt(Math.round(nearestPt.alongKm)),
          depth: nearestPt.depth.toFixed(0)
        })}`;
      } else {
        scrubReadoutEl.textContent = `${formatInt(Math.round(targetKm))} km / ${formatInt(Math.round(currentTotalKm))} km`;
      }
    }

    const pos = interpolateAlongPolyline(vertices, targetKm);
    if (pos) {
      if (!cursorMarker) {
        cursorMarker = L.circleMarker([pos.lat, pos.lng], {
          pane: "selectionPane",
          radius: 8,
          color: "#ffffff",
          weight: 2.5,
          fillColor: "#0ea5e9",
          fillOpacity: 0.96,
          interactive: false
        }).addTo(cursorGroup);
      } else {
        cursorMarker.setLatLng([pos.lat, pos.lng]);
      }
    }
  }

  function renderPlot() {
    if (!panel || !svgEl || vertices.length < 2) return;

    const projected = [];
    let totalKm = 0;
    let maxDepth = 70;

    for (const f of state.filteredFeatures) {
      const c = f?.geometry?.coordinates;
      if (!Array.isArray(c) || c.length < 2) continue;
      const [lng, lat, rawDepth] = c;
      const proj = projectPointToPolyline(lat, lng, vertices);
      if (!proj) continue;
      totalKm = proj.totalKm;
      if (proj.alongKm < -20 || proj.alongKm > proj.totalKm + 20) continue;
      if (proj.perpKm > CORRIDOR_KM) continue;

      const depth =
        typeof rawDepth === "number" && Number.isFinite(rawDepth) && rawDepth >= 0 ? rawDepth : 5;
      if (depth > maxDepth) maxDepth = depth;
      projected.push({ f, alongKm: proj.alongKm, depth });
    }

    currentTotalKm = totalKm;
    const yMax = maxDepth > 320 ? 700 : maxDepth > 120 ? 350 : 120;

    const bInfo = estimateBValue(projected.map((p) => p.f));
    if (metaEl) {
      const baseMeta = t("xsec_meta", {
        km: formatInt(Math.round(totalKm)),
        corridor: CORRIDOR_KM,
        count: formatInt(projected.length)
      });
      metaEl.textContent = bInfo ? `${baseMeta} · b=${bInfo.bValue.toFixed(2)}` : baseMeta;
    }

    svgEl.innerHTML = "";
    svgEl.setAttribute("viewBox", `0 0 ${SVG_W} ${SVG_H}`);
    plottedPoints = [];

    const ns = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs = {}) => {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      return el;
    };

    const guides = [0, 70, 300, yMax].filter((d, i, arr) => d <= yMax && arr.indexOf(d) === i);
    for (const d of guides) {
      const y = PAD_T + (d / yMax) * PLOT_H;
      svgEl.appendChild(
        mk("line", {
          x1: PAD_L,
          y1: y,
          x2: SVG_W - PAD_R,
          y2: y,
          stroke: "currentColor",
          "stroke-opacity": d === 0 ? "0.35" : "0.14",
          "stroke-dasharray": d === 70 || d === 300 ? "4 3" : "none"
        })
      );
      const lbl = mk("text", {
        x: PAD_L - 6,
        y: y + 3,
        "text-anchor": "end",
        "font-size": "10",
        "font-family": "var(--font-mono)",
        fill: "currentColor",
        opacity: "0.72"
      });
      lbl.textContent = `${d}km`;
      svgEl.appendChild(lbl);
    }

    if (vertices.length > 2 && totalKm > 0) {
      let cum = 0;
      for (let i = 0; i < vertices.length - 2; i++) {
        const segProj = projectPointToPolyline(vertices[i + 1].lat, vertices[i + 1].lng, vertices);
        if (segProj) cum = segProj.alongKm;
        const vx = PAD_L + Math.min(1, Math.max(0, cum / totalKm)) * PLOT_W;
        svgEl.appendChild(
          mk("line", {
            x1: vx.toFixed(1),
            y1: PAD_T,
            x2: vx.toFixed(1),
            y2: PAD_T + PLOT_H,
            stroke: "currentColor",
            "stroke-opacity": "0.18",
            "stroke-dasharray": "2 3"
          })
        );
      }
    }

    const lblA = mk("text", {
      x: PAD_L,
      y: SVG_H - 6,
      "font-size": "10.5",
      "font-weight": "700",
      "font-family": "var(--font-mono)",
      fill: "currentColor",
      opacity: "0.82"
    });
    lblA.textContent = "A (0 km)";
    svgEl.appendChild(lblA);

    const lblB = mk("text", {
      x: SVG_W - PAD_R,
      y: SVG_H - 6,
      "text-anchor": "end",
      "font-size": "10.5",
      "font-weight": "700",
      "font-family": "var(--font-mono)",
      fill: "currentColor",
      opacity: "0.82"
    });
    lblB.textContent = `B (${formatInt(Math.round(totalKm))} km)`;
    svgEl.appendChild(lblB);

    const xSpan = Math.max(1, totalKm);
    for (const item of projected) {
      const cx = PAD_L + Math.min(1, Math.max(0, item.alongKm / xSpan)) * PLOT_W;
      const cy = PAD_T + Math.min(1, Math.max(0, item.depth / yMax)) * PLOT_H;
      const mag = safeMagnitude(item.f.properties?.mag);
      const r = Math.max(4, Math.min(12, getMagnitudeRadius(mag) * 0.7));
      const fill = getEarthquakeFillColor(
        item.f,
        state.activeBasemap,
        state.layerColors.earthquakes
      );

      plottedPoints.push({ ...item, cx, cy, r });

      svgEl.appendChild(
        mk("circle", {
          cx: cx.toFixed(1),
          cy: cy.toFixed(1),
          r: r.toFixed(1),
          fill,
          "fill-opacity": "0.88",
          stroke: "#0f172a",
          "stroke-width": "1"
        })
      );
    }

    guideLineEl = mk("line", {
      x1: PAD_L,
      y1: PAD_T,
      x2: PAD_L,
      y2: PAD_T + PLOT_H,
      stroke: "#0ea5e9",
      "stroke-width": "2",
      "stroke-dasharray": "4 2",
      visibility: "hidden",
      "pointer-events": "none"
    });
    svgEl.appendChild(guideLineEl);

    guideDotEl = mk("circle", {
      cx: PAD_L,
      cy: PAD_T,
      r: "9",
      fill: "none",
      stroke: "#0ea5e9",
      "stroke-width": "2.4",
      visibility: "hidden",
      "pointer-events": "none"
    });
    svgEl.appendChild(guideDotEl);

    if (scrubReadoutEl) scrubReadoutEl.textContent = t("xsec_scrub_hint");
    if (scrubSlider) scrubSlider.value = "50";

    panel.hidden = false;
    document.body.classList.add("cross-section-open");
  }

  function finishDrawing() {
    if (vertices.length < 2) return;
    hapticTap("MEDIUM");
    finished = true;
    setDrawingMode(false);
    drawMapTransect();
    renderPlot();
  }

  function startDrawing() {
    hapticTap("LIGHT");
    vertices = [];
    finished = false;
    if (panel) panel.hidden = true;
    document.body.classList.remove("cross-section-open");
    transectGroup.clearLayers();
    clearScrubCursor();
    setDrawingMode(true);
    showToast(t("xsec_tap_multi_touch"), "info", 3800);
  }

  /* ---------- Pointer / Touch Scrubbing & Proximity Tap on SVG Profile ---------- */

  let scrubbing = false;
  let scrubStartClientX = 0;
  let scrubMoved = false;

  function clientToSvgCoords(clientX, clientY) {
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * SVG_W,
      y: ((clientY - rect.top) / rect.height) * SVG_H
    };
  }

  svgEl?.addEventListener("pointerdown", (ev) => {
    if (!finished || currentTotalKm <= 0) return;
    scrubbing = true;
    scrubMoved = false;
    scrubStartClientX = ev.clientX;
    svgEl.setPointerCapture?.(ev.pointerId);
    const pt = clientToSvgCoords(ev.clientX, ev.clientY);
    if (pt) {
      updateScrubAtRatio((pt.x - PAD_L) / PLOT_W);
    }
  });

  svgEl?.addEventListener("pointermove", (ev) => {
    if (!scrubbing) return;
    if (Math.abs(ev.clientX - scrubStartClientX) > 6) scrubMoved = true;
    const pt = clientToSvgCoords(ev.clientX, ev.clientY);
    if (pt) {
      updateScrubAtRatio((pt.x - PAD_L) / PLOT_W);
    }
  });

  function endSvgPointer(ev) {
    if (!scrubbing) return;
    scrubbing = false;
    // If it was a clean tap (not a drag scrub), select the nearest hypocenter within 26 SVG units!
    if (!scrubMoved) {
      const pt = clientToSvgCoords(ev.clientX, ev.clientY);
      if (pt) {
        let best = null;
        let bestD = 26;
        for (const item of plottedPoints) {
          const d = Math.hypot(item.cx - pt.x, item.cy - pt.y);
          if (d < bestD) {
            bestD = d;
            best = item;
          }
        }
        if (best) {
          hapticSelection();
          eqLayer.selectEarthquake(best.f, { shouldFly: true });
        }
      }
    }
  }

  svgEl?.addEventListener("pointerup", endSvgPointer);
  svgEl?.addEventListener("pointercancel", () => {
    scrubbing = false;
  });

  scrubSlider?.addEventListener("input", (ev) => {
    const pct = Number(ev.target.value) / 100;
    updateScrubAtRatio(pct);
  });

  for (const btn of toggleBtns) {
    btn.addEventListener("click", () => {
      if (drawing || finished) clearTransect();
      else startDrawing();
    });
  }

  finishBtn?.addEventListener("click", finishDrawing);
  undoBtn?.addEventListener("click", () => {
    if (!vertices.length) return;
    hapticSelection();
    vertices.pop();
    drawMapTransect();
    syncDrawBar();
  });
  cancelBtn?.addEventListener("click", clearTransect);
  resetBtn?.addEventListener("click", startDrawing);
  closeBtn?.addEventListener("click", clearTransect);

  function handleMapTap(latlng) {
    if (!drawing) return false;
    hapticTap("LIGHT");
    vertices.push(latlng);
    drawMapTransect();
    syncDrawBar();
    if (vertices.length === 1) {
      showToast(t("xsec_pick_next"), "info", 2800);
    }
    return true;
  }

  subscribe("filter:changed", () => {
    if (finished && vertices.length >= 2 && panel && !panel.hidden) renderPlot();
  });
  subscribe("basemap:changed", () => {
    if (vertices.length >= 2) drawMapTransect();
    if (finished && panel && !panel.hidden) renderPlot();
  });
  subscribe("style:changed", () => {
    if (finished && panel && !panel.hidden) renderPlot();
  });
  subscribe("lang:changed", () => {
    syncDrawBar();
    if (finished && panel && !panel.hidden) renderPlot();
  });

  return {
    handleMapTap,
    clearTransect,
    startDrawing,
    isDrawing: () => drawing,
    isOpen: () => drawing || (finished && panel && !panel.hidden)
  };
}
