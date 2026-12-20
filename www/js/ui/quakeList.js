/**
 * Touch-First Searchable & Sortable Earthquake List:
 * - Powers the Smartphone "Lista" Bottom Sheet tab AND Tablet Master-Detail side rail
 * - Supports instant search, sorting by Recency / Magnitude / Distance from User GPS
 * - Chunked rendering (80 items/page) to stay 60 FPS even with 2,000+ historical/7d quakes
 */

import { t } from "../i18n/index.js";
import { hapticSelection } from "../platform/nativeBridge.js";
import { state, subscribe } from "../state.js";
import {
  getEarthquakeFillColor,
  haversineKm,
  safeMagnitude,
  shouldUseDarkText
} from "../utils/cartography.js";
import { formatDistanceKm, formatInt, formatRelativeTime } from "../utils/format.js";

const PAGE_SIZE = 80;

export function initQuakeList({ onSelectFeature, onRequestLocation }) {
  const searchInput = document.getElementById("quake-list-search");
  const clearSearchBtn = document.getElementById("quake-list-search-clear");
  const sortGroup = document.getElementById("quake-list-sort");
  const listContainer = document.getElementById("quake-list-items");
  const gpsHintEl = document.getElementById("quake-list-gps-hint");
  const mobileListBadge = document.getElementById("mobile-list-badge");

  let visibleLimit = PAGE_SIZE;

  function getDistanceForFeature(feature) {
    if (!state.userLocation) return Infinity;
    const coords = feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return Infinity;
    const [lng, lat] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Infinity;
    return haversineKm(state.userLocation.lat, state.userLocation.lng, lat, lng);
  }

  function getSortedFilteredList() {
    const q = (state.listSearch || "").trim().toLowerCase();
    let items = state.filteredFeatures;
    if (q) {
      items = items.filter((f) => {
        const p = f.properties || {};
        const place = String(p.place || "").toLowerCase();
        const local = String(p.localPlace || "").toLowerCase();
        const src = String(p.source || "").toLowerCase();
        return place.includes(q) || local.includes(q) || src.includes(q);
      });
    }

    const sorted = [...items];
    if (state.listSort === "mag") {
      sorted.sort(
        (a, b) =>
          safeMagnitude(b.properties?.mag) - safeMagnitude(a.properties?.mag) ||
          (b.properties?.time || 0) - (a.properties?.time || 0)
      );
    } else if (state.listSort === "distance" && state.userLocation) {
      sorted.sort((a, b) => getDistanceForFeature(a) - getDistanceForFeature(b));
    } else {
      sorted.sort((a, b) => (b.properties?.time || 0) - (a.properties?.time || 0));
    }
    return sorted;
  }

  function syncSortButtons() {
    if (!sortGroup) return;
    for (const btn of sortGroup.querySelectorAll("[data-sort]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.sort === state.listSort));
    }
    if (gpsHintEl) {
      gpsHintEl.hidden = !(state.listSort === "distance" && !state.userLocation);
    }
  }

  function render() {
    if (mobileListBadge) {
      const n = state.filteredFeatures.length;
      mobileListBadge.textContent = n > 999 ? "999+" : String(n);
      mobileListBadge.hidden = n === 0;
    }
    if (!listContainer) return;

    syncSortButtons();
    const list = getSortedFilteredList();
    listContainer.innerHTML = "";

    if (list.length === 0) {
      const empty = document.createElement("p");
      empty.className = "list-empty-state";
      empty.textContent = t("list_empty");
      listContainer.appendChild(empty);
      return;
    }

    const selectedId =
      state.selectedItem?.type === "earthquake" ? state.selectedItem.id : null;
    const slice = list.slice(0, visibleLimit);
    const frag = document.createDocumentFragment();

    for (const feature of slice) {
      const p = feature.properties || {};
      const [lng, lat, depthKm] = feature.geometry?.coordinates || [];
      const fillHex = getEarthquakeFillColor(
        feature,
        state.activeBasemap,
        state.layerColors.earthquakes
      );

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quake-row-btn";
      if (selectedId && feature.id === selectedId) {
        btn.classList.add("is-selected");
      }

      const badge = document.createElement("span");
      badge.className = "quake-row-mag mono";
      badge.style.backgroundColor = fillHex;
      badge.style.color = shouldUseDarkText(fillHex) ? "#141923" : "#ffffff";
      badge.textContent =
        typeof p.mag === "number" && Number.isFinite(p.mag) ? p.mag.toFixed(1) : "—";

      const info = document.createElement("span");
      info.className = "quake-row-info";

      const place = document.createElement("span");
      place.className = "quake-row-place";
      place.textContent = p.place || t("detail_no_place");

      const parts = [formatRelativeTime(p.time)];
      if (typeof depthKm === "number" && Number.isFinite(depthKm)) {
        parts.push(`${depthKm.toFixed(0)} km`);
      }
      if (state.userLocation && Number.isFinite(lat) && Number.isFinite(lng)) {
        parts.push(formatDistanceKm(haversineKm(state.userLocation.lat, state.userLocation.lng, lat, lng)));
      }
      parts.push(p.source || "USGS");

      const meta = document.createElement("span");
      meta.className = "quake-row-meta";
      meta.textContent = parts.filter(Boolean).join(" · ");

      info.append(place, meta);

      const tags = document.createElement("span");
      tags.className = "quake-row-tags";
      if (p.tsunami === 1) {
        const tTag = document.createElement("span");
        tTag.className = "mini-tag mini-tag--danger";
        tTag.textContent = "TSUNAMI";
        tags.appendChild(tTag);
      } else if (p.sensed) {
        const sTag = document.createElement("span");
        sTag.className = "mini-tag mini-tag--warn";
        sTag.textContent = p.degree || "SENTIDO";
        tags.appendChild(sTag);
      }

      btn.append(badge, info);
      if (tags.children.length) btn.appendChild(tags);

      btn.addEventListener("click", () => {
        hapticSelection();
        onSelectFeature?.(feature);
      });
      frag.appendChild(btn);
    }

    if (list.length > visibleLimit) {
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "btn-secondary list-more-btn";
      moreBtn.textContent = t("list_show_more", {
        remaining: formatInt(list.length - visibleLimit)
      });
      moreBtn.addEventListener("click", () => {
        visibleLimit += PAGE_SIZE;
        render();
      });
      frag.appendChild(moreBtn);
    }

    listContainer.appendChild(frag);
  }

  searchInput?.addEventListener("input", (e) => {
    state.listSearch = e.target.value;
    visibleLimit = PAGE_SIZE;
    if (clearSearchBtn) clearSearchBtn.hidden = !state.listSearch;
    render();
  });

  clearSearchBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    state.listSearch = "";
    clearSearchBtn.hidden = true;
    visibleLimit = PAGE_SIZE;
    render();
  });

  sortGroup?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sort]");
    if (!btn) return;
    hapticSelection();
    const nextSort = btn.dataset.sort;
    state.listSort = nextSort;
    visibleLimit = PAGE_SIZE;
    if (nextSort === "distance" && !state.userLocation) {
      onRequestLocation?.();
    }
    render();
  });

  subscribe("filter:changed", () => {
    visibleLimit = PAGE_SIZE;
    render();
  });
  subscribe("selection:changed", render);
  subscribe("location:changed", render);
  subscribe("basemap:changed", render);
  subscribe("style:changed", render);
  subscribe("lang:changed", render);

  render();
}
