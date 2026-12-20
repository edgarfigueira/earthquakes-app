/**
 * Full-bleed Touch-First Leaflet Map Initialization:
 * - Canvas renderers for high-FPS mobile pan/pinch with thousands of features
 * - Smooth touch inertia & pinch-to-zoom tuning
 * - Safe gesture isolation helper so UI chrome/sliders never drag the map
 */

import { INITIAL_VIEW } from "../config.js";

export function isMobileViewport() {
  return window.innerWidth < 768;
}

export function getInitialZoom() {
  return isMobileViewport() ? INITIAL_VIEW.mobileZoom : INITIAL_VIEW.desktopZoom;
}

/**
 * Prevent pointer, touch, click, and wheel events on UI overlays/sliders
 * from propagating down into Leaflet's map pan/zoom handlers.
 */
export function isolateMapGestures(el) {
  if (!el || !window.L?.DomEvent) return;
  window.L.DomEvent.disableClickPropagation(el);
  window.L.DomEvent.disableScrollPropagation(el);
}

export function createMap(containerId = "map") {
  const map = L.map(containerId, {
    center: INITIAL_VIEW.center,
    zoom: getInitialZoom(),
    minZoom: INITIAL_VIEW.minZoom,
    maxZoom: INITIAL_VIEW.maxZoom,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    wheelDebounceTime: 40,
    wheelPxPerZoomLevel: 80,
    zoomControl: false,
    attributionControl: false,
    worldCopyJump: true,
    preferCanvas: true,
    inertia: true,
    inertiaDeceleration: 2800,
    bounceAtZoomLimits: false,
    maxBounds: [
      [-85, -540],
      [85, 540]
    ],
    maxBoundsViscosity: 0.85,
    tapTolerance: 24
  });

  // Compact collapsible map attribution docked cleanly in safe area
  const attrCtrl = L.control
    .attribution({
      position: "bottomleft",
      prefix:
        '<span class="attr-toggle" title="Ver ou ocultar créditos">© Créditos</span>' +
        '<span class="attr-extra"> · <a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>' +
        ' · <a href="https://earthquake.usgs.gov/" target="_blank" rel="noopener noreferrer">USGS</a>' +
        ' · <a href="https://www.ipma.pt/pt/geofisica/sismicidade/" target="_blank" rel="noopener noreferrer">IPMA</a>' +
        ' · <a href="https://www.seismicportal.eu/" target="_blank" rel="noopener noreferrer">EMSC (CC BY 4.0)</a>' +
        ' · <a href="https://www.geonet.org.nz/" target="_blank" rel="noopener noreferrer">GeoNet</a>' +
        ' · <a href="https://github.com/GEMScienceTools/gem-global-active-faults" target="_blank" rel="noopener noreferrer">GEM Faults</a></span>'
    })
    .addTo(map);

  const attrEl = attrCtrl.getContainer();
  if (attrEl) {
    isolateMapGestures(attrEl);
    attrEl.setAttribute("role", "button");
    attrEl.setAttribute("aria-expanded", "false");
    attrEl.addEventListener("click", (ev) => {
      if (ev.target.closest("a")) return;
      const expanded = attrEl.classList.toggle("is-expanded");
      attrEl.setAttribute("aria-expanded", String(expanded));
    });
  }

  // Strict cartographic z-order panes
  const panes = [
    ["faultsPane", 415],
    ["platesPane", 425],
    ["customPane", 435],
    ["pulsePane", 445],
    ["quakesPane", 450],
    ["impactPane", 460],
    ["selectionPane", 470]
  ];
  for (const [name, zIndex] of panes) {
    const pane = map.createPane(name);
    pane.style.zIndex = String(zIndex);
  }
  map.getPane("pulsePane").style.pointerEvents = "none";
  map.getPane("impactPane").style.pointerEvents = "none";
  map.getPane("selectionPane").style.pointerEvents = "none";

  // High-FPS Canvas renderers across all vector layers (ideal for mobile GPUs & 2,000+ features)
  const renderers = {
    plates: L.canvas({ pane: "platesPane", padding: 0.5, tolerance: 22 }),
    faults: L.canvas({ pane: "faultsPane", padding: 0.5, tolerance: 22 }),
    custom: L.canvas({ pane: "customPane", padding: 0.5, tolerance: 18 }),
    quakes: L.canvas({ pane: "quakesPane", padding: 0.5, tolerance: 24 })
  };

  // Metric scale bar mounted in HUD
  const scaleCtrl = L.control.scale({
    metric: true,
    imperial: false,
    maxWidth: 100,
    position: "bottomleft"
  });
  scaleCtrl.addTo(map);

  const scaleSlot = document.getElementById("scale-slot");
  if (scaleSlot && scaleCtrl.getContainer()) {
    scaleSlot.appendChild(scaleCtrl.getContainer());
  }

  return { map, renderers };
}

export function resetGlobalView(map) {
  map.flyTo(INITIAL_VIEW.center, getInitialZoom(), {
    duration: 0.65,
    easeLinearity: 0.25
  });
}
