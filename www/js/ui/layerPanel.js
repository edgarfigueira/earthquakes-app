/**
 * Touch-Friendly Basemap Gallery, Overlay Toggles, Opacity Sliders,
 * Generous Color Swatches (>= 36-44px hit areas), Plate Selector & Fault Filters.
 */

import { BASEMAPS, LAYER_SWATCHES } from "../config.js";
import { t } from "../i18n/index.js";
import { hapticSelection } from "../platform/nativeBridge.js";
import {
  setEarthquakeColorStyle,
  setFaultFilters,
  setLayerColor,
  state,
  subscribe
} from "../state.js";
import { getEffectiveFaultColor, getEffectivePlateColor } from "../utils/cartography.js";

const OVERLAY_KEYS = ["earthquakes", "heatmap", "plates", "faults"];

export function initLayerPanelUI(overlayManager) {
  const basemapGrid = document.getElementById("basemap-grid");
  const overlayList = document.getElementById("overlay-list");
  const customSection = document.getElementById("custom-layers-section");
  const customList = document.getElementById("custom-layers-list");

  function renderBasemaps() {
    if (!basemapGrid) return;
    basemapGrid.innerHTML = "";

    for (const bm of Object.values(BASEMAPS)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "basemap-card";
      btn.setAttribute("aria-pressed", String(state.activeBasemap === bm.id));

      const thumb = document.createElement("span");
      thumb.className = `basemap-thumb ${bm.thumbClass}`;
      thumb.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.className = "basemap-name";
      name.textContent = t(`basemap_${bm.id}`);

      btn.append(thumb, name);
      btn.addEventListener("click", () => {
        hapticSelection();
        overlayManager.setBasemap(bm.id);
      });
      basemapGrid.appendChild(btn);
    }
  }

  function buildOpacitySlider(initialVal, ariaLabel, onInput) {
    const row = document.createElement("div");
    row.className = "layer-opacity-row";

    const lbl = document.createElement("span");
    lbl.className = "layer-opacity-label";
    lbl.textContent = t("layer_opacity");

    const range = document.createElement("input");
    range.type = "range";
    range.className = "touch-range";
    range.min = "0.1";
    range.max = "1";
    range.step = "0.05";
    range.value = String(initialVal);
    range.setAttribute("aria-label", ariaLabel);

    const valEl = document.createElement("span");
    valEl.className = "layer-opacity-val";
    valEl.textContent = `${Math.round(initialVal * 100)}%`;

    range.addEventListener("input", (e) => {
      const v = parseFloat(e.target.value);
      valEl.textContent = `${Math.round(v * 100)}%`;
      onInput(v);
    });

    row.append(lbl, range, valEl);
    return row;
  }

  function buildLineColorControl({
    swatches,
    currentCustomColor,
    effectiveColor,
    ariaLabel,
    onPickColor,
    onResetAuto
  }) {
    const row = document.createElement("div");
    row.className = "layer-color-row";

    const swatchWrap = document.createElement("div");
    swatchWrap.className = "color-swatches";

    for (const hex of swatches) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch-btn";
      btn.style.backgroundColor = hex;
      btn.title = hex;
      btn.setAttribute("aria-label", `${ariaLabel}: ${hex}`);
      if (currentCustomColor && currentCustomColor.toLowerCase() === hex.toLowerCase()) {
        btn.classList.add("is-selected");
      }
      btn.addEventListener("click", () => {
        hapticSelection();
        onPickColor(hex);
      });
      swatchWrap.appendChild(btn);
    }

    const pickerWrap = document.createElement("label");
    pickerWrap.className = "color-picker-wrap";
    pickerWrap.title = t("layer_color_free_title");

    const picker = document.createElement("input");
    picker.type = "color";
    picker.className = "color-picker-input";
    picker.value = effectiveColor;
    picker.setAttribute("aria-label", `${ariaLabel} (${t("layer_color_free_title")})`);
    picker.addEventListener("input", (e) => onPickColor(e.target.value));

    pickerWrap.appendChild(picker);
    swatchWrap.appendChild(pickerWrap);
    row.appendChild(swatchWrap);

    if (onResetAuto) {
      const autoBtn = document.createElement("button");
      autoBtn.type = "button";
      autoBtn.className = "btn-auto-color";
      autoBtn.textContent = t("layer_color_auto");
      autoBtn.title = t("layer_color_auto_title");
      if (!currentCustomColor) autoBtn.classList.add("is-active");
      autoBtn.addEventListener("click", () => {
        hapticSelection();
        onResetAuto();
      });
      row.appendChild(autoBtn);
    }

    return row;
  }

  function buildEarthquakeStyleControl() {
    const wrap = document.createElement("div");
    wrap.className = "eq-style-stack";

    const mode = state.layerColors.earthquakes.mode;
    const pills = document.createElement("div");
    pills.className = "color-mode-pills";

    const modes = [
      { id: "magnitude", label: t("eq_mode_mag") },
      { id: "depth", label: t("eq_mode_depth") },
      { id: "custom", label: t("eq_mode_custom") }
    ];

    for (const m of modes) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-mode-btn";
      btn.textContent = m.label;
      btn.setAttribute("aria-pressed", String(mode === m.id));
      btn.addEventListener("click", () => {
        hapticSelection();
        setEarthquakeColorStyle({ mode: m.id });
      });
      pills.appendChild(btn);
    }
    wrap.appendChild(pills);

    if (mode === "custom") {
      wrap.appendChild(
        buildLineColorControl({
          swatches: LAYER_SWATCHES.earthquakes,
          currentCustomColor: state.layerColors.earthquakes.customColor,
          effectiveColor: state.layerColors.earthquakes.customColor,
          ariaLabel: t("layer_earthquakes"),
          onPickColor: (hex) => setEarthquakeColorStyle({ mode: "custom", customColor: hex })
        })
      );
    }

    return wrap;
  }

  function renderOverlays() {
    if (!overlayList) return;
    overlayList.innerHTML = "";

    for (const key of OVERLAY_KEYS) {
      const cfg = state.overlays[key];
      const layerName = t(`layer_${key}`);
      const item = document.createElement("div");
      item.className = "layer-item";

      const head = document.createElement("div");
      head.className = "layer-item-head";

      const labelGroup = document.createElement("label");
      labelGroup.className = "layer-label-group";
      const inputId = `overlay-toggle-${key}`;
      labelGroup.htmlFor = inputId;

      const titleStack = document.createElement("div");
      titleStack.className = "layer-title-stack";

      const nameEl = document.createElement("span");
      nameEl.className = "layer-name";
      nameEl.textContent = layerName;

      const metaEl = document.createElement("span");
      metaEl.className = "layer-meta";
      if (cfg.loading) {
        metaEl.textContent = t("layer_loading");
      } else if (key === "faults" && cfg.loaded) {
        const meta = overlayManager.getFaultFilterMeta?.();
        metaEl.textContent =
          meta && meta.visibleCount < meta.totalCount
            ? `${meta.visibleCount} / ${meta.totalCount} · ${t("layer_faults_loaded_meta")}`
            : t("layer_faults_loaded_meta");
      } else {
        metaEl.textContent = t(`layer_${key}_meta`);
      }

      titleStack.append(nameEl, metaEl);
      labelGroup.appendChild(titleStack);

      const switchWrap = document.createElement("span");
      switchWrap.className = "toggle-switch";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = inputId;
      checkbox.checked = cfg.visible;
      checkbox.disabled = cfg.loading;
      checkbox.addEventListener("change", () => {
        hapticSelection();
        overlayManager.setOverlayVisibility(key, checkbox.checked);
      });

      const track = document.createElement("span");
      track.className = "toggle-track";
      track.setAttribute("aria-hidden", "true");

      switchWrap.append(checkbox, track);
      head.append(labelGroup, switchWrap);
      item.appendChild(head);

      if (cfg.visible && !cfg.loading) {
        item.appendChild(
          buildOpacitySlider(cfg.opacity, `${t("layer_opacity")} — ${layerName}`, (val) =>
            overlayManager.setOverlayOpacity(key, val)
          )
        );

        if (key === "earthquakes") {
          item.appendChild(buildEarthquakeStyleControl());
        } else if (key === "plates") {
          item.appendChild(
            buildLineColorControl({
              swatches: LAYER_SWATCHES.plates,
              currentCustomColor: state.layerColors.plates,
              effectiveColor: getEffectivePlateColor(
                state.activeBasemap,
                state.layerColors.plates
              ),
              ariaLabel: layerName,
              onPickColor: (hex) => setLayerColor("plates", hex),
              onResetAuto: () => setLayerColor("plates", null)
            })
          );

          if (cfg.loaded && overlayManager.getPlateOptions) {
            const plateRow = document.createElement("div");
            plateRow.className = "layer-select-row";
            const plateSel = document.createElement("select");
            plateSel.className = "layer-select";
            plateSel.setAttribute("aria-label", t("plate_select_placeholder"));

            const defaultOpt = document.createElement("option");
            defaultOpt.value = "";
            defaultOpt.textContent = t("plate_select_placeholder");
            plateSel.appendChild(defaultOpt);

            const activePlateId =
              state.selectedItem?.type === "plate" ? state.selectedItem.id : "";
            for (const opt of overlayManager.getPlateOptions()) {
              const o = document.createElement("option");
              o.value = opt.id;
              o.textContent = opt.label;
              if (opt.id === activePlateId) o.selected = true;
              plateSel.appendChild(o);
            }
            plateSel.addEventListener("change", (e) => {
              if (e.target.value) overlayManager.selectPlateByName(e.target.value);
            });
            plateRow.appendChild(plateSel);
            item.appendChild(plateRow);
          }
        } else if (key === "faults") {
          item.appendChild(
            buildLineColorControl({
              swatches: LAYER_SWATCHES.faults,
              currentCustomColor: state.layerColors.faults,
              effectiveColor: getEffectiveFaultColor(
                state.activeBasemap,
                state.layerColors.faults
              ),
              ariaLabel: layerName,
              onPickColor: (hex) => setLayerColor("faults", hex),
              onResetAuto: () => setLayerColor("faults", null)
            })
          );

          if (cfg.loaded && overlayManager.getFaultFilterMeta) {
            const { catalogs } = overlayManager.getFaultFilterMeta();
            const filterRow = document.createElement("div");
            filterRow.className = "layer-select-row layer-select-row--split";

            const catSel = document.createElement("select");
            catSel.className = "layer-select";
            catSel.setAttribute("aria-label", t("fault_filter_catalog"));
            const catAll = document.createElement("option");
            catAll.value = "all";
            catAll.textContent = `${t("fault_filter_catalog")}: ${t("fault_filter_all")}`;
            catSel.appendChild(catAll);
            for (const c of catalogs) {
              const o = document.createElement("option");
              o.value = c;
              o.textContent = c;
              if (state.faultFilters?.catalog === c) o.selected = true;
              catSel.appendChild(o);
            }
            catSel.addEventListener("change", (e) => setFaultFilters({ catalog: e.target.value }));

            const regSel = document.createElement("select");
            regSel.className = "layer-select";
            regSel.setAttribute("aria-label", t("fault_filter_regime"));
            const regimes = [
              { id: "all", label: `${t("fault_filter_regime")}: ${t("fault_filter_all")}` },
              { id: "reverse", label: t("fault_regime_reverse") },
              { id: "normal", label: t("fault_regime_normal") },
              { id: "strike-slip", label: t("fault_regime_strike") },
              { id: "oblique", label: t("fault_regime_oblique") }
            ];
            for (const r of regimes) {
              const o = document.createElement("option");
              o.value = r.id;
              o.textContent = r.label;
              if (state.faultFilters?.regime === r.id) o.selected = true;
              regSel.appendChild(o);
            }
            regSel.addEventListener("change", (e) => setFaultFilters({ regime: e.target.value }));

            filterRow.append(catSel, regSel);
            item.appendChild(filterRow);
          }
        }
      }

      overlayList.appendChild(item);
    }

    renderCustomLayers();
  }

  function renderCustomLayers() {
    if (!customSection || !customList) return;
    if (state.customLayers.length === 0) {
      customSection.hidden = true;
      customList.innerHTML = "";
      return;
    }

    customSection.hidden = false;
    customList.innerHTML = "";

    for (const c of state.customLayers) {
      const item = document.createElement("div");
      item.className = "layer-item";

      const head = document.createElement("div");
      head.className = "layer-item-head";

      const labelGroup = document.createElement("label");
      labelGroup.className = "layer-label-group";
      labelGroup.htmlFor = `toggle-${c.id}`;

      const titleStack = document.createElement("div");
      titleStack.className = "layer-title-stack";

      const nameEl = document.createElement("span");
      nameEl.className = "layer-name";
      nameEl.textContent = c.name;

      const metaEl = document.createElement("span");
      metaEl.className = "layer-meta";
      metaEl.textContent = t("custom_layer_count", { count: c.featureCount });

      titleStack.append(nameEl, metaEl);
      labelGroup.appendChild(titleStack);

      const actions = document.createElement("div");
      actions.className = "layer-custom-actions";

      const zoomBtn = document.createElement("button");
      zoomBtn.type = "button";
      zoomBtn.className = "icon-btn-sm";
      zoomBtn.title = t("custom_layer_fit");
      zoomBtn.setAttribute("aria-label", `${t("custom_layer_fit")}: ${c.name}`);
      zoomBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>`;
      zoomBtn.addEventListener("click", () => overlayManager.zoomToCustomLayer(c.id));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn-sm icon-btn-sm--danger";
      delBtn.title = t("custom_layer_remove");
      delBtn.setAttribute("aria-label", `${t("custom_layer_remove")}: ${c.name}`);
      delBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>`;
      delBtn.addEventListener("click", () => overlayManager.removeCustomLayer(c.id));

      const switchWrap = document.createElement("span");
      switchWrap.className = "toggle-switch";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = `toggle-${c.id}`;
      checkbox.checked = c.visible;
      checkbox.addEventListener("change", () =>
        overlayManager.setCustomLayerVisibility(c.id, checkbox.checked)
      );

      const track = document.createElement("span");
      track.className = "toggle-track";
      track.setAttribute("aria-hidden", "true");

      switchWrap.append(checkbox, track);
      actions.append(zoomBtn, delBtn, switchWrap);
      head.append(labelGroup, actions);
      item.appendChild(head);

      if (c.visible) {
        item.appendChild(
          buildOpacitySlider(c.opacity, `${t("layer_opacity")} — ${c.name}`, (val) =>
            overlayManager.setCustomLayerOpacity(c.id, val)
          )
        );
        item.appendChild(
          buildLineColorControl({
            swatches: LAYER_SWATCHES.faults,
            currentCustomColor: c.color,
            effectiveColor: c.color,
            ariaLabel: c.name,
            onPickColor: (hex) => overlayManager.setCustomLayerColor(c.id, hex)
          })
        );
      }

      customList.appendChild(item);
    }
  }

  subscribe("basemap:changed", () => {
    renderBasemaps();
    renderOverlays();
  });
  subscribe("overlays:changed", renderOverlays);
  subscribe("style:changed", () => {
    if (overlayList?.querySelector(".color-picker-input:focus")) {
      overlayList
        .querySelectorAll(".color-swatch-btn.is-selected, .btn-auto-color.is-active")
        .forEach((el) => el.classList.remove("is-selected", "is-active"));
      return;
    }
    renderOverlays();
  });
  subscribe("selection:changed", renderOverlays);
  subscribe("lang:changed", () => {
    renderBasemaps();
    renderOverlays();
  });

  renderBasemaps();
  renderOverlays();
}
