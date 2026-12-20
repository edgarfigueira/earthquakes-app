/**
 * Overlapping Earthquake Touch Disambiguation Picker:
 * When 2+ seismic markers lie under a single 48×48 px touch tap (common in swarms),
 * presents a clean, large-target bottom list so the user picks the exact event effortlessly.
 */

import { t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { hapticSelection, hapticTap } from "../platform/nativeBridge.js";
import { state } from "../state.js";
import {
  getEarthquakeFillColor,
  haversineKm,
  safeMagnitude,
  shouldUseDarkText
} from "../utils/cartography.js";
import { formatDistanceKm, formatRelativeTime } from "../utils/format.js";

export function initDisambiguationPicker({ onSelect }) {
  const root = document.getElementById("disambig-sheet");
  const backdrop = document.getElementById("disambig-backdrop");
  const titleEl = document.getElementById("disambig-title");
  const subtitleEl = document.getElementById("disambig-subtitle");
  const listEl = document.getElementById("disambig-list");
  const closeBtn = document.getElementById("disambig-close-btn");

  isolateMapGestures(root);
  isolateMapGestures(backdrop);

  let openState = false;

  function close() {
    if (!openState) return;
    openState = false;
    root?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
    root?.setAttribute("aria-hidden", "true");
    backdrop?.setAttribute("aria-hidden", "true");
  }

  function open(features) {
    if (!root || !listEl || !Array.isArray(features) || features.length < 2) return;
    hapticTap("LIGHT");

    const shown = features.slice(0, 12);
    if (titleEl) titleEl.textContent = t("picker_title", { count: features.length });
    if (subtitleEl) subtitleEl.textContent = t("picker_subtitle");

    listEl.innerHTML = "";
    for (const feature of shown) {
      const p = feature.properties || {};
      const [lng, lat, depthKm] = feature.geometry?.coordinates || [];
      const mag = safeMagnitude(p.mag);
      const fillHex = getEarthquakeFillColor(
        feature,
        state.activeBasemap,
        state.layerColors.earthquakes
      );

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quake-row-btn";

      const badge = document.createElement("span");
      badge.className = "quake-row-mag mono";
      badge.style.backgroundColor = fillHex;
      badge.style.color = shouldUseDarkText(fillHex) ? "#141923" : "#ffffff";
      badge.textContent = typeof p.mag === "number" ? p.mag.toFixed(1) : "—";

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
        const dKm = haversineKm(state.userLocation.lat, state.userLocation.lng, lat, lng);
        parts.push(formatDistanceKm(dKm));
      }
      parts.push(p.source || "USGS");

      const meta = document.createElement("span");
      meta.className = "quake-row-meta";
      meta.textContent = parts.filter(Boolean).join(" · ");

      info.append(place, meta);
      btn.append(badge, info);

      btn.addEventListener("click", () => {
        hapticSelection();
        close();
        onSelect?.(feature);
      });

      listEl.appendChild(btn);
    }

    openState = true;
    root.classList.add("is-open");
    backdrop?.classList.add("is-open");
    root.setAttribute("aria-hidden", "false");
    backdrop?.setAttribute("aria-hidden", "false");
  }

  closeBtn?.addEventListener("click", close);
  backdrop?.addEventListener("click", close);

  return {
    open,
    close,
    isOpen: () => openState
  };
}
