/**
 * Touch-First Basemaps, Tectonic Plate Boundaries & Geological Active Faults:
 * - Zero mouse hover / sticky tooltip traps (pure tap-to-select with wide >= 44px hit corridor)
 * - Canvas-rendered plates & faults for silky mobile frame rates
 * - Adaptive heatmap & custom GeoJSON/KML overlay support
 */

import { BASEMAPS, DATA_URLS } from "../config.js";
import { t } from "../i18n/index.js";
import { hapticTap } from "../platform/nativeBridge.js";
import { emit, setSelectedItem, state, subscribe } from "../state.js";
import {
  EARTH_SURFACE_KM2,
  computeGeometryAreaKm2,
  computeGeometryBoundaryKm,
  computeLineLengthKm,
  computeLineMidpoint,
  countQuakesNearLine,
  estimateFaultMaxMagnitude,
  getActivePalette,
  getEffectiveFaultColor,
  getEffectivePlateColor,
  getFaultCatalogInfo,
  getFaultRegimeGroup,
  getPlateContext,
  getSlipTypeInfo,
  pointInGeoJsonPolygon,
  safeMagnitude,
  translatePlateName
} from "../utils/cartography.js";
import { escapeHtml } from "../utils/format.js";
import { showToast } from "../ui/toast.js";

const VECTOR_TOUCH_TOLERANCE_PX = 22; // 44px full touch corridor along plate & fault lines

function distPointToSegmentPx(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  let tVal = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  tVal = Math.max(0, Math.min(1, tVal));
  return Math.hypot(px - (x1 + tVal * dx), py - (y1 + tVal * dy));
}

export function createOverlayManager(map, renderers, eqLayer) {
  const tileLayers = {};
  let currentTileLayer = null;
  let heatmapLayer = null;
  let platesLayer = null;
  let faultsLayer = null;

  const plateGroupsByName = new Map();
  const faultLayersById = new Map();
  const customLayerRefs = new Map();
  const faultBufferGroup = L.layerGroup().addTo(map);
  const faultCatalogs = new Set();
  let visibleFaultCount = 0;

  /* ---------- Basemaps ---------- */

  function getOrCreateBasemap(id) {
    if (!tileLayers[id]) {
      const cfg = BASEMAPS[id] || BASEMAPS.light;
      const base = L.tileLayer(cfg.url, cfg.options);
      if (cfg.referenceUrl) {
        const ref = L.tileLayer(cfg.referenceUrl, {
          ...cfg.options,
          attribution: "",
          opacity: 0.85
        });
        tileLayers[id] = L.layerGroup([base, ref]);
      } else {
        tileLayers[id] = base;
      }
    }
    return tileLayers[id];
  }

  function isDarkTheme() {
    return BASEMAPS[state.activeBasemap]?.theme === "dark";
  }

  function setBasemap(id) {
    if (!BASEMAPS[id]) return;
    if (currentTileLayer && map.hasLayer(currentTileLayer)) {
      map.removeLayer(currentTileLayer);
    }
    currentTileLayer = getOrCreateBasemap(id);
    currentTileLayer.addTo(map);
    state.activeBasemap = id;

    map.getContainer().classList.toggle("basemap-dark", isDarkTheme());

    restyleVectorOverlays();
    if (state.overlays.heatmap.visible) {
      rebuildHeatmapGradient();
    }
    emit("basemap:changed", id);
  }

  /* ---------- Adaptive Vector Styles (Selection Only, Zero Hover Flicker) ---------- */

  function getSelectedPlateName() {
    return state.selectedItem?.type === "plate" ? state.selectedItem.id : null;
  }

  function getSelectedFaultId() {
    return state.selectedItem?.type === "fault" ? state.selectedItem.id : null;
  }

  function getPlateStyle(plateName) {
    const op = state.overlays.plates.opacity;
    const isSelected = plateName && plateName === getSelectedPlateName();

    if (isSelected) {
      return {
        color: "#0ea5e9",
        weight: 4.0,
        opacity: 1,
        dashArray: null
      };
    }
    return {
      color: getEffectivePlateColor(state.activeBasemap, state.layerColors.plates),
      weight: 1.8,
      opacity: op * 0.86,
      dashArray: "6 5"
    };
  }

  function getFaultStyle(faultId) {
    const palette = getActivePalette(state.activeBasemap);
    const op = state.overlays.faults.opacity;
    const isSelected = faultId && faultId === getSelectedFaultId();

    if (isSelected) {
      return {
        color: palette.highlight,
        weight: 4.5,
        opacity: 1
      };
    }
    return {
      color: getEffectiveFaultColor(state.activeBasemap, state.layerColors.faults),
      weight: 1.6,
      opacity: op * 0.84
    };
  }

  function restylePlateGroup(plateName) {
    const entry = plateGroupsByName.get(plateName);
    if (!entry) return;
    const style = getPlateStyle(plateName);
    for (const lyr of entry.layers) {
      lyr.setStyle(style);
      if (plateName === getSelectedPlateName()) lyr.bringToFront();
    }
  }

  function restyleAllPlates() {
    for (const name of plateGroupsByName.keys()) {
      restylePlateGroup(name);
    }
  }

  function restyleAllFaults() {
    for (const [id, lyr] of faultLayersById.entries()) {
      lyr.setStyle(getFaultStyle(id));
      if (id === getSelectedFaultId()) lyr.bringToFront();
    }
  }

  function restyleVectorOverlays() {
    restyleAllPlates();
    restyleAllFaults();
  }

  /* ---------- Spatial Selection for Plates & Faults ---------- */

  function selectPlate(plateName) {
    const entry = plateGroupsByName.get(plateName);
    if (!entry) return;
    hapticTap("LIGHT");

    let quakeCount = 0;
    let maxMag = null;
    for (const q of state.filteredFeatures) {
      const c = q?.geometry?.coordinates;
      if (!Array.isArray(c) || c.length < 2) continue;
      const [lng, lat] = c;
      if (entry.features.some((pf) => pointInGeoJsonPolygon(lng, lat, pf.geometry))) {
        quakeCount++;
        const m = q.properties?.mag;
        if (typeof m === "number" && (maxMag === null || m > maxMag)) maxMag = m;
      }
    }

    const boundaryKm = entry.features.reduce(
      (sum, pf) => sum + computeGeometryBoundaryKm(pf.geometry),
      0
    );
    const areaKm2 = entry.features.reduce(
      (sum, pf) => sum + computeGeometryAreaKm2(pf.geometry),
      0
    );
    const rawShapeAreaDeg2 = entry.features.reduce(
      (sum, pf) => sum + (Number(pf.properties?.Shape__Area) || 0),
      0
    );
    const rawShapeLengthDeg = entry.features.reduce(
      (sum, pf) => sum + (Number(pf.properties?.Shape__Length) || 0),
      0
    );

    const primaryProps = entry.features[0]?.properties || {};
    const ctx = getPlateContext(plateName);
    const earthPct = (areaKm2 / EARTH_SURFACE_KM2) * 100;
    const densityPerMkm2 = areaKm2 > 0 ? quakeCount / (areaKm2 / 1e6) : 0;

    setSelectedItem({
      type: "plate",
      id: plateName,
      feature: entry.features[0],
      stats: {
        namePt: ctx.namePt,
        nameEn: plateName,
        nameFr: primaryProps.Plaque || null,
        crust: ctx.crust,
        summary: ctx.summary,
        platesId: primaryProps.PLATES_ID ?? null,
        fids: entry.features.map((f) => f.properties?.FID).filter((v) => v != null),
        origFid: primaryProps.ORIG_FID ?? null,
        segmentCount: entry.features.length,
        areaKm2,
        earthPct,
        boundaryKm: Math.round(boundaryKm),
        rawShapeAreaDeg2,
        rawShapeLengthDeg,
        quakeCount,
        maxMag,
        densityPerMkm2
      }
    });
  }

  function selectFault(faultId, feature) {
    hapticTap("LIGHT");
    const p = feature.properties || {};
    const coords = feature?.geometry?.coordinates || [];
    const lengthKm = computeLineLengthKm(coords);
    const midpoint = computeLineMidpoint(coords);
    const nearby = countQuakesNearLine(state.filteredFeatures, coords, 100);

    const rawName = String(p.name || "").trim();
    const fallbackName = p.catalog_id
      ? `Falha ${String(p.catalog_id).trim()}`
      : "Falha sem designação";
    const rawSlipType = String(p.slip_type || "").trim();
    const slipInfo = getSlipTypeInfo(rawSlipType);
    const catalogInfo = getFaultCatalogInfo(p.catalog_na);
    const wcEstimate = estimateFaultMaxMagnitude(lengthKm, rawSlipType);

    setSelectedItem({
      type: "fault",
      id: faultId,
      feature,
      stats: {
        name: rawName || fallbackName,
        slipType: slipInfo.label,
        slipRegime: slipInfo.regime,
        slipDescription: slipInfo.description,
        rawSlipType,
        catalog: p.catalog_na || null,
        catalogInfo,
        catalogId: p.catalog_id || null,
        objectId: p.OBJECTID ?? null,
        lengthKm,
        rawShapeLengthDeg: Number(p.Shape__Length) || null,
        wcEstimate,
        midpoint,
        nearbyQuakes: nearby.count,
        nearbyMaxMag: nearby.maxMag
      }
    });
  }

  /**
   * Touch-friendly screen-space hit test for faults and tectonic plate boundaries.
   * Called only when a map tap did not hit an earthquake marker.
   */
  function trySelectVectorAt(containerPt) {
    if (!containerPt) return false;
    const bounds = map.getBounds().pad(0.12);

    // 1. Check active faults first when visible
    if (state.overlays.faults.visible && faultsLayer) {
      let bestFault = null;
      let bestDist = VECTOR_TOUCH_TOLERANCE_PX;

      faultsLayer.eachLayer((lyr) => {
        const lyrBounds = lyr.getBounds?.();
        if (lyrBounds && !bounds.intersects(lyrBounds)) return;
        const latlngs = lyr.getLatLngs?.();
        if (!Array.isArray(latlngs) || latlngs.length < 2) return;

        let prev = map.latLngToContainerPoint(latlngs[0]);
        for (let i = 1; i < latlngs.length; i++) {
          const curr = map.latLngToContainerPoint(latlngs[i]);
          const d = distPointToSegmentPx(containerPt.x, containerPt.y, prev.x, prev.y, curr.x, curr.y);
          if (d < bestDist) {
            bestDist = d;
            bestFault = lyr;
          }
          prev = curr;
        }
      });

      if (bestFault && bestFault._faultFeature) {
        selectFault(bestFault._faultId, bestFault._faultFeature);
        return true;
      }
    }

    // 2. Check tectonic plate boundaries when visible
    if (state.overlays.plates.visible && platesLayer) {
      let bestPlateName = null;
      let bestDist = VECTOR_TOUCH_TOLERANCE_PX;

      for (const [plateName, entry] of plateGroupsByName.entries()) {
        for (const lyr of entry.layers) {
          const rings = lyr.getLatLngs?.();
          if (!Array.isArray(rings)) continue;
          for (const ring of rings) {
            if (!Array.isArray(ring) || ring.length < 2) continue;
            let prev = map.latLngToContainerPoint(ring[0]);
            for (let i = 1; i < ring.length; i++) {
              const curr = map.latLngToContainerPoint(ring[i]);
              // Skip dateline wrap jumps (> half screen width)
              if (Math.abs(curr.x - prev.x) < window.innerWidth * 0.65) {
                const d = distPointToSegmentPx(
                  containerPt.x,
                  containerPt.y,
                  prev.x,
                  prev.y,
                  curr.x,
                  curr.y
                );
                if (d < bestDist) {
                  bestDist = d;
                  bestPlateName = plateName;
                }
              }
              prev = curr;
            }
          }
        }
      }

      if (bestPlateName) {
        selectPlate(bestPlateName);
        return true;
      }
    }

    return false;
  }

  function fitSelectedVectorFeature(item) {
    if (!item) return;
    const isMobile = window.innerWidth < 768;
    const padOpts = isMobile
      ? { paddingTopLeft: [24, 96], paddingBottomRight: [24, 290], maxZoom: 9 }
      : { paddingTopLeft: [370, 72], paddingBottomRight: [396, 80], maxZoom: 9 };

    if (item.type === "fault") {
      const lyr = faultLayersById.get(item.id);
      const bounds = lyr?.getBounds?.();
      if (bounds && bounds.isValid()) map.flyToBounds(bounds, padOpts);
      return;
    }

    if (item.type === "plate") {
      const entry = plateGroupsByName.get(item.id);
      if (!entry?.layers.length) return;
      const bounds = L.latLngBounds([]);
      for (const lyr of entry.layers) {
        const b = lyr.getBounds?.();
        if (b && b.isValid()) bounds.extend(b);
      }
      if (bounds.isValid()) {
        map.flyToBounds(bounds, { ...padOpts, maxZoom: 4.5 });
      }
    }
  }

  /* ---------- Heatmap ---------- */

  function buildHeatPoints() {
    return state.filteredFeatures
      .filter((f) => Array.isArray(f?.geometry?.coordinates))
      .map((f) => {
        const [lng, lat] = f.geometry.coordinates;
        const intensity = Math.max(0.15, (safeMagnitude(f.properties?.mag) + 1) / 8);
        return [lat, lng, intensity];
      });
  }

  function rebuildHeatmapGradient() {
    const pts = buildHeatPoints();
    const gradient = getActivePalette(state.activeBasemap).heatmapGradient;
    if (heatmapLayer && map.hasLayer(heatmapLayer)) {
      map.removeLayer(heatmapLayer);
    }
    if (typeof L.heatLayer === "function") {
      heatmapLayer = L.heatLayer(pts, {
        radius: 34,
        blur: 24,
        maxZoom: 9,
        max: 1.0,
        gradient
      });
      if (state.overlays.heatmap.visible) {
        heatmapLayer.addTo(map);
      }
    }
    applyHeatmapOpacity(state.overlays.heatmap.opacity);
  }

  function syncHeatmap() {
    if (!heatmapLayer) {
      rebuildHeatmapGradient();
      return;
    }
    heatmapLayer.setLatLngs(buildHeatPoints());
    applyHeatmapOpacity(state.overlays.heatmap.opacity);
  }

  function applyHeatmapOpacity(val) {
    state.overlays.heatmap.opacity = val;
    document.documentElement.style.setProperty("--heatmap-opacity", String(val));
  }

  /* ---------- Tectonic Plate Boundaries ---------- */

  function extractBoundaryLatLngs(geometry) {
    if (!geometry) return [];
    const lines = [];
    const convertRing = (ring) =>
      ring
        .filter((pt) => Array.isArray(pt) && pt.length >= 2)
        .map(([lng, lat]) => [lat, lng]);

    if (geometry.type === "Polygon") {
      for (const ring of geometry.coordinates || []) {
        const ll = convertRing(ring);
        if (ll.length >= 2) lines.push(ll);
      }
    } else if (geometry.type === "MultiPolygon") {
      for (const poly of geometry.coordinates || []) {
        for (const ring of poly || []) {
          const ll = convertRing(ring);
          if (ll.length >= 2) lines.push(ll);
        }
      }
    }
    return lines;
  }

  async function ensurePlatesLoaded() {
    if (platesLayer || state.overlays.plates.loading) return;
    state.overlays.plates.loading = true;
    emit("overlays:changed");

    try {
      const resp = await fetch(DATA_URLS.plates);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const geojson = await resp.json();

      platesLayer = L.layerGroup();
      plateGroupsByName.clear();

      for (const feature of geojson.features || []) {
        const plateName = feature.properties?.PLATE || `Placa ${feature.properties?.FID || ""}`;
        const rings = extractBoundaryLatLngs(feature.geometry);
        if (!rings.length) continue;

        if (!plateGroupsByName.has(plateName)) {
          plateGroupsByName.set(plateName, { features: [], layers: [] });
        }
        const groupEntry = plateGroupsByName.get(plateName);
        groupEntry.features.push(feature);

        const polyline = L.polyline(rings, {
          renderer: renderers.plates,
          pane: "platesPane",
          interactive: false,
          ...getPlateStyle(plateName)
        });

        polyline.addTo(platesLayer);
        groupEntry.layers.push(polyline);
      }

      state.overlays.plates.loaded = true;
      if (state.overlays.plates.visible) {
        platesLayer.addTo(map);
      }
    } catch (err) {
      console.error("Erro ao carregar placas tectónicas:", err);
      state.overlays.plates.visible = false;
      showToast(t("plates_err_toast"), "error");
    } finally {
      state.overlays.plates.loading = false;
      emit("overlays:changed");
    }
  }

  /* ---------- Active Geological Faults ---------- */

  async function ensureFaultsLoaded() {
    if (faultsLayer || state.overlays.faults.loading) return;
    state.overlays.faults.loading = true;
    emit("overlays:changed");
    showToast(t("faults_loading_toast"), "info", 2000);

    try {
      const resp = await fetch(DATA_URLS.faults);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const geojson = await resp.json();

      faultsLayer = L.layerGroup();
      faultLayersById.clear();
      faultCatalogs.clear();

      for (let i = 0; i < (geojson.features || []).length; i++) {
        const feature = geojson.features[i];
        const coords = feature?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;

        const faultId = String(feature.properties?.OBJECTID ?? i);
        const latlngs = coords.map(([lng, lat]) => [lat, lng]);
        const catalogName = String(feature.properties?.catalog_na || "").trim();
        if (catalogName) faultCatalogs.add(catalogName);

        const polyline = L.polyline(latlngs, {
          renderer: renderers.faults,
          pane: "faultsPane",
          interactive: false,
          ...getFaultStyle(faultId)
        });
        polyline._faultId = faultId;
        polyline._faultFeature = feature;
        polyline._faultCatalog = catalogName;
        polyline._faultRegime = getFaultRegimeGroup(feature.properties?.slip_type);

        faultLayersById.set(faultId, polyline);
      }

      applyFaultFilters();
      state.overlays.faults.loaded = true;
      if (state.overlays.faults.visible) {
        faultsLayer.addTo(map);
      }
      showToast(t("faults_loaded_toast"), "success", 2400);
    } catch (err) {
      console.error("Erro ao carregar falhas geológicas:", err);
      state.overlays.faults.visible = false;
      showToast(t("faults_err_toast"), "error");
    } finally {
      state.overlays.faults.loading = false;
      emit("overlays:changed");
    }
  }

  function applyFaultFilters() {
    if (!faultsLayer) return;
    faultsLayer.clearLayers();
    const { catalog = "all", regime = "all" } = state.faultFilters || {};
    let count = 0;
    for (const [id, lyr] of faultLayersById.entries()) {
      const catOk = catalog === "all" || lyr._faultCatalog === catalog;
      const regOk = regime === "all" || lyr._faultRegime === regime;
      if (catOk && regOk) {
        lyr.addTo(faultsLayer);
        count++;
        if (id === getSelectedFaultId()) lyr.bringToFront();
      }
    }
    visibleFaultCount = count;
  }

  function syncFaultBuffer(item) {
    faultBufferGroup.clearLayers();
    if (!item || item.type !== "fault" || !state.overlays.faults.visible) return;
    const coords = item.feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return;

    const palette = getActivePalette(state.activeBasemap);
    const step = Math.max(1, Math.floor(coords.length / 12));
    for (let i = 0; i < coords.length; i += step) {
      const [lng, lat] = coords[i];
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      L.circle([lat, lng], {
        pane: "impactPane",
        radius: 100000,
        stroke: false,
        fill: true,
        fillColor: palette.highlight,
        fillOpacity: 0.07,
        interactive: false
      }).addTo(faultBufferGroup);
    }
    const [lastLng, lastLat] = coords[coords.length - 1];
    if (Number.isFinite(lastLat) && Number.isFinite(lastLng)) {
      L.circle([lastLat, lastLng], {
        pane: "impactPane",
        radius: 100000,
        stroke: false,
        fill: true,
        fillColor: palette.highlight,
        fillOpacity: 0.07,
        interactive: false
      }).addTo(faultBufferGroup);
    }
  }

  /* ---------- Overlay Toggle & Opacity ---------- */

  async function setOverlayVisibility(key, visible) {
    if (key === "earthquakes") {
      eqLayer.setVisible(visible);
      emit("overlays:changed");
      return;
    }

    if (key === "heatmap") {
      state.overlays.heatmap.visible = visible;
      if (visible) {
        syncHeatmap();
        if (heatmapLayer && !map.hasLayer(heatmapLayer)) heatmapLayer.addTo(map);
      } else if (heatmapLayer && map.hasLayer(heatmapLayer)) {
        map.removeLayer(heatmapLayer);
      }
      emit("overlays:changed");
      return;
    }

    if (key === "plates") {
      state.overlays.plates.visible = visible;
      if (visible) {
        await ensurePlatesLoaded();
        if (platesLayer && !map.hasLayer(platesLayer)) platesLayer.addTo(map);
      } else {
        if (platesLayer && map.hasLayer(platesLayer)) map.removeLayer(platesLayer);
        if (state.selectedItem?.type === "plate") setSelectedItem(null);
      }
      emit("overlays:changed");
      return;
    }

    if (key === "faults") {
      state.overlays.faults.visible = visible;
      if (visible) {
        await ensureFaultsLoaded();
        if (faultsLayer && !map.hasLayer(faultsLayer)) faultsLayer.addTo(map);
      } else {
        if (faultsLayer && map.hasLayer(faultsLayer)) map.removeLayer(faultsLayer);
        if (state.selectedItem?.type === "fault") setSelectedItem(null);
      }
      emit("overlays:changed");
    }
  }

  function setOverlayOpacity(key, val) {
    if (key === "earthquakes") {
      eqLayer.setOpacity(val);
      return;
    }
    if (key === "heatmap") {
      applyHeatmapOpacity(val);
      return;
    }
    if (key === "plates") {
      state.overlays.plates.opacity = val;
      restyleAllPlates();
      return;
    }
    if (key === "faults") {
      state.overlays.faults.opacity = val;
      restyleAllFaults();
    }
  }

  /* ---------- Custom Uploaded GeoJSON/KML Layers ---------- */

  function buildCustomStyle(color, opacity) {
    return {
      color,
      weight: 2.4,
      opacity,
      fillColor: color,
      fillOpacity: Math.min(0.55, opacity * 0.3)
    };
  }

  function addCustomLayer(name, geojson) {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const color = "#0284c7";
    const opacity = 0.9;

    const layer = L.geoJSON(geojson, {
      renderer: renderers.custom,
      pane: "customPane",
      style: () => buildCustomStyle(color, opacity),
      pointToLayer: (feature, latlng) =>
        L.circleMarker(latlng, {
          renderer: renderers.custom,
          pane: "customPane",
          radius: 7,
          color: "#0f172a",
          weight: 1.4,
          fillColor: color,
          fillOpacity: 0.88
        }),
      onEachFeature: (feature, lyr) => {
        const props = feature.properties;
        if (!props || typeof props !== "object") return;
        const rows = Object.entries(props)
          .filter(([, v]) => v != null && String(v).trim() !== "")
          .slice(0, 6)
          .map(
            ([k, v]) =>
              `<strong>${escapeHtml(k)}:</strong> ${escapeHtml(String(v).slice(0, 120))}`
          );
        if (rows.length) lyr.bindPopup(rows.join("<br>"));
      }
    }).addTo(map);

    const bounds = layer.getBounds();
    if (bounds && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 12 });
    }

    customLayerRefs.set(id, layer);
    state.customLayers.push({
      id,
      name,
      color,
      visible: true,
      opacity,
      featureCount: Array.isArray(geojson.features) ? geojson.features.length : 1
    });

    emit("overlays:changed");
    return id;
  }

  function setCustomLayerVisibility(id, visible) {
    const item = state.customLayers.find((c) => c.id === id);
    const layer = customLayerRefs.get(id);
    if (!item || !layer) return;
    item.visible = visible;
    if (visible) layer.addTo(map);
    else map.removeLayer(layer);
    emit("overlays:changed");
  }

  function setCustomLayerOpacity(id, val) {
    const item = state.customLayers.find((c) => c.id === id);
    const layer = customLayerRefs.get(id);
    if (!item || !layer) return;
    item.opacity = val;
    layer.setStyle(buildCustomStyle(item.color, val));
  }

  function setCustomLayerColor(id, color) {
    const item = state.customLayers.find((c) => c.id === id);
    const layer = customLayerRefs.get(id);
    if (!item || !layer) return;
    item.color = color;
    layer.setStyle(buildCustomStyle(color, item.opacity));
    emit("style:changed", { layerKey: id, color });
  }

  function zoomToCustomLayer(id) {
    const layer = customLayerRefs.get(id);
    if (!layer) return;
    const bounds = layer.getBounds();
    if (bounds && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
    }
  }

  function removeCustomLayer(id) {
    const layer = customLayerRefs.get(id);
    if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    customLayerRefs.delete(id);
    state.customLayers = state.customLayers.filter((c) => c.id !== id);
    emit("overlays:changed");
  }

  if (document.documentElement.dataset.theme === "dark" && state.activeBasemap === "light") {
    state.activeBasemap = "dark";
  }
  setBasemap(state.activeBasemap);
  applyHeatmapOpacity(state.overlays.heatmap.opacity);
  if (state.overlays.plates.visible) {
    ensurePlatesLoaded();
  }

  function selectPlateByName(plateName) {
    if (!plateName || !plateGroupsByName.has(plateName)) return;
    selectPlate(plateName);
    fitSelectedVectorFeature({ type: "plate", id: plateName });
  }

  function getPlateOptions() {
    return Array.from(plateGroupsByName.keys())
      .map((name) => ({ id: name, label: translatePlateName(name) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  function getPlateFeatures(plateName) {
    return plateGroupsByName.get(plateName)?.features || [];
  }

  function getFaultFilterMeta() {
    return {
      catalogs: Array.from(faultCatalogs).sort(),
      visibleCount: visibleFaultCount,
      totalCount: faultLayersById.size
    };
  }

  subscribe("filter:changed", syncHeatmap);
  subscribe("style:changed", restyleVectorOverlays);
  subscribe("selection:changed", (item) => {
    restyleVectorOverlays();
    syncFaultBuffer(item);
  });
  subscribe("faultFilters:changed", () => {
    applyFaultFilters();
    emit("overlays:changed");
  });
  subscribe("theme:changed", (nextTheme) => {
    if (state.activeBasemap === "light" || state.activeBasemap === "dark") {
      setBasemap(nextTheme === "dark" ? "dark" : "light");
    }
  });

  function getFaultFeatures() {
    if (!state.overlays.faults.loaded) return [];
    const out = [];
    for (const lyr of faultLayersById.values()) {
      if (lyr._faultFeature) out.push(lyr._faultFeature);
    }
    return out;
  }

  return {
    setBasemap,
    setOverlayVisibility,
    setOverlayOpacity,
    trySelectVectorAt,
    fitSelectedVectorFeature,
    selectPlateByName,
    getPlateOptions,
    getPlateFeatures,
    getFaultFilterMeta,
    getFaultFeatures,
    addCustomLayer,
    setCustomLayerVisibility,
    setCustomLayerOpacity,
    setCustomLayerColor,
    zoomToCustomLayer,
    removeCustomLayer
  };
}
