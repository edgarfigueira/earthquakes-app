/**
 * Basemap-Adaptive & 8-Language Cartographic Legend.
 */

import { BASEMAPS, DEPTH_CLASSES, MAG_CLASSES } from "../config.js";
import { t } from "../i18n/index.js";
import { state, subscribe } from "../state.js";
import {
  getActivePalette,
  getEffectiveFaultColor,
  getEffectivePlateColor,
  getMagnitudeColor,
  getMagnitudeRadius
} from "../utils/cartography.js";
import { escapeHtml } from "../utils/format.js";

function buildProportionalCirclesSvg(palette, eqStyle) {
  const samples = [6, 5, 3, 1];
  const maxR = getMagnitudeRadius(6);
  const cx = maxR + 6;
  const bottomY = maxR * 2 + 12;
  const elbowX = maxR * 2 + 16;
  const labelX = elbowX + 14;
  const svgW = labelX + 46;
  const svgH = bottomY + 8;
  const labelYs = [12, 27, 42, 57];

  const shapes = samples
    .map((mag, idx) => {
      const r = getMagnitudeRadius(mag);
      const cy = bottomY - r;
      const topY = bottomY - r * 2;
      const targetY = labelYs[idx];
      const fill =
        eqStyle.mode === "custom"
          ? eqStyle.customColor
          : eqStyle.mode === "depth"
            ? palette.depthColors.shallow
            : getMagnitudeColor(mag, state.activeBasemap);

      return `
        <circle cx="${cx}" cy="${cy}" r="${r}"
          fill="${fill}" fill-opacity="0.82"
          stroke="${palette.stroke}" stroke-width="1.1" />
        <polyline points="${cx},${topY} ${elbowX - 4},${topY} ${elbowX + 4},${targetY} ${labelX - 4},${targetY}"
          fill="none" stroke="${palette.previewInk}" stroke-opacity="0.45" stroke-width="1" />
        <text x="${labelX}" y="${targetY + 3.5}"
          font-family="ui-monospace, Menlo, Consolas, monospace" font-size="11" font-weight="600"
          fill="${palette.previewInk}">M ${mag}${mag === 6 ? "+" : ""}</text>
      `;
    })
    .join("");

  return `
    <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}"
      role="img" aria-label="${escapeHtml(t("legend_mag_title"))}">
      ${shapes}
    </svg>`;
}

function buildLinearGradientCss(stopsObj) {
  const entries = Object.entries(stopsObj)
    .map(([pos, col]) => `${col} ${Math.round(Number(pos) * 100)}%`)
    .join(", ");
  return `linear-gradient(90deg, ${entries})`;
}

export function initLegendUI({ onOpenMethodology, onStartTutorial } = {}) {
  const container = document.getElementById("carto-legend-container");
  if (!container) return;

  function render() {
    const bm = BASEMAPS[state.activeBasemap] || BASEMAPS.light;
    const bmLabel = t(`basemap_${bm.id}`);
    const palette = getActivePalette(state.activeBasemap);
    const eqStyle = state.layerColors.earthquakes;
    const plateColor = getEffectivePlateColor(state.activeBasemap, state.layerColors.plates);
    const faultColor = getEffectiveFaultColor(state.activeBasemap, state.layerColors.faults);

    const magGradientStops = MAG_CLASSES.map((cls, i) => {
      const pct = Math.round((i / (MAG_CLASSES.length - 1)) * 100);
      const col = palette.magColors[cls.id]?.color || "#f59e0b";
      return `${col} ${pct}%`;
    }).join(", ");

    let quakeColorSection = "";
    if (eqStyle.mode === "magnitude") {
      quakeColorSection = `
        <div>
          <div class="legend-ramp-bar" style="background: linear-gradient(90deg, ${magGradientStops})" aria-hidden="true"></div>
          <div class="legend-ramp-ticks">
            <span>&lt;2</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6+</span>
          </div>
        </div>`;
    } else if (eqStyle.mode === "depth") {
      const rows = DEPTH_CLASSES.map(
        (d) => `
          <div class="legend-depth-row">
            <span class="legend-depth-dot" style="background:${palette.depthColors[d.key]};border-color:${palette.stroke}"></span>
            <span>${escapeHtml(t(`depth_${d.key}_range`))}</span>
          </div>`
      ).join("");
      quakeColorSection = `<div class="legend-depth-list">${rows}</div>`;
    } else {
      quakeColorSection = `
        <div class="legend-depth-row">
          <span class="legend-depth-dot" style="background:${escapeHtml(eqStyle.customColor)};border-color:${palette.stroke}"></span>
          <span>${escapeHtml(t("legend_custom_color", { hex: eqStyle.customColor.toUpperCase() }))}</span>
        </div>`;
    }

    const eqSubtitle =
      eqStyle.mode === "depth"
        ? t("legend_depth_title")
        : eqStyle.mode === "custom"
          ? t("legend_custom_title")
          : t("legend_mag_title");

    const heatmapCss = buildLinearGradientCss(palette.heatmapGradient);

    const customRows = state.customLayers
      .map(
        (c) => `
        <div class="legend-line-row">
          <span class="legend-swatch-chip" style="background:${palette.previewBg}">
            <span class="legend-line-swatch" style="border-top:2.5px solid ${escapeHtml(c.color)}"></span>
          </span>
          <span>${escapeHtml(c.name)}</span>
        </div>`
      )
      .join("");

    container.innerHTML = `
      <div class="legend-card">
        <div class="legend-head-row">
          <h3 class="legend-subtitle">${escapeHtml(eqSubtitle)}</h3>
          <span class="legend-context-badge">${escapeHtml(bmLabel)}</span>
        </div>
        <div class="legend-map-preview" style="background:${palette.previewBg}">
          <div class="legend-prop-wrap">
            ${buildProportionalCirclesSvg(palette, eqStyle)}
          </div>
        </div>
        ${quakeColorSection}
      </div>

      <div class="legend-card">
        <div class="legend-head-row">
          <h3 class="legend-subtitle">${escapeHtml(t("legend_heat_title"))}</h3>
          <span class="legend-context-badge">${escapeHtml(palette.label)}</span>
        </div>
        <div>
          <div class="legend-ramp-bar" style="background:${heatmapCss}" aria-hidden="true"></div>
          <div class="legend-ramp-ticks">
            <span>${escapeHtml(t("legend_heat_low"))}</span>
            <span>${escapeHtml(t("legend_heat_mid"))}</span>
            <span>${escapeHtml(t("legend_heat_high"))}</span>
          </div>
        </div>
      </div>

      <div class="legend-card">
        <div class="legend-head-row">
          <h3 class="legend-subtitle">${escapeHtml(t("legend_tectonic_title"))}</h3>
          <span class="legend-context-badge">${escapeHtml(
            state.layerColors.plates || state.layerColors.faults
              ? t("legend_badge_custom")
              : t("legend_badge_auto")
          )}</span>
        </div>
        <div class="legend-line-list">
          <div class="legend-line-row">
            <span class="legend-swatch-chip" style="background:${palette.previewBg}">
              <span class="legend-line-swatch" style="border-top:2.5px dashed ${escapeHtml(plateColor)}"></span>
            </span>
            <span>${escapeHtml(t("legend_plates"))}</span>
          </div>
          <div class="legend-line-row">
            <span class="legend-swatch-chip" style="background:${palette.previewBg}">
              <span class="legend-line-swatch" style="border-top:2px solid ${escapeHtml(faultColor)}"></span>
            </span>
            <span>${escapeHtml(t("legend_faults"))}</span>
          </div>
          <div class="legend-line-row">
            <span class="legend-swatch-chip" style="background:${palette.previewBg}">
              <span class="legend-line-swatch" style="border-top:2px dashed ${escapeHtml(palette.impact)}"></span>
            </span>
            <span>${escapeHtml(t("legend_impact"))}</span>
          </div>
          ${customRows}
        </div>
      </div>

      <div class="carto-meta-box">
        <strong>${escapeHtml(t("legend_ref_title"))}</strong><br>
        ${escapeHtml(t("legend_ref_crs"))}<br>
        ${escapeHtml(t("legend_ref_body", { basemap: bmLabel }))}
        <div class="meta-action-row">
          <button id="open-methodology-btn" type="button" class="btn-secondary">
            ${escapeHtml(t("btn_equations"))}
          </button>
          <button id="legend-restart-tutorial-btn" type="button" class="btn-secondary">
            ${escapeHtml(t("btn_restart_tutorial"))}
          </button>
        </div>
      </div>
    `;

    container
      .querySelector("#open-methodology-btn")
      ?.addEventListener("click", () => onOpenMethodology?.("all"));
    container
      .querySelector("#legend-restart-tutorial-btn")
      ?.addEventListener("click", () => onStartTutorial?.());
  }

  subscribe("basemap:changed", render);
  subscribe("style:changed", render);
  subscribe("theme:changed", render);
  subscribe("overlays:changed", render);
  subscribe("lang:changed", render);

  render();
}
