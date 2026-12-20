/**
 * 2-Stage Draggable Feature Detail Bottom Sheet (Smartphone) & Floating Inspector (Tablet/Desktop):
 * - Stage 1 ("peek"): Compact summary keeping ~65% of the map visible above (Mag, place, time,
 *   distance from user, depth & energy metrics)
 * - Stage 2 ("full"): Pull up or tap "Mais detalhes" for focal mechanism beachball, tsunami
 *   propagation simulator, USGS PAGER/ShakeMap/Ground-Failure, nearest fault & raw attributes
 * - Swipe down to collapse (full -> peek -> close)
 */

import { t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { hapticSelection } from "../platform/nativeBridge.js";
import { state, subscribe } from "../state.js";
import { fetchMomentTensor, renderBeachballCanvas } from "../utils/beachball.js";
import {
  EARTH_SURFACE_KM2,
  estimateFaultMaxMagnitude,
  estimateSeismicEnergy,
  formatCoords,
  getActivePalette,
  getDepthInfo,
  getEarthquakeFillColor,
  getEffectiveFaultColor,
  getEffectivePlateColor,
  getFaultCatalogInfo,
  getImpactRadiusKm,
  getMagTypeDescription,
  getPlateContext,
  getSlipTypeInfo,
  haversineKm,
  safeMagnitude,
  shouldUseDarkText
} from "../utils/cartography.js";
import {
  formatDistanceKm,
  formatInt,
  formatLocalDateTime,
  formatRelativeTime,
  formatUtcDateTime
} from "../utils/format.js";
import { findNearestFault } from "../utils/observatory.js";
import {
  DEEP_SPEED_KMH,
  GREEN_SHOALING_FACTOR,
  assessTsunamiPotential
} from "../utils/tsunami.js";
import { fetchUsgsEventProducts } from "../utils/usgsArchive.js";

export function initDetailSheet({
  onClose,
  onRecenter,
  onOpenMethodology,
  onToggleSpatialFilter,
  onStartTsunamiSim,
  onStopTsunamiSim,
  onToggleShakeMap,
  getFaultFeatures
}) {
  const card = document.getElementById("detail-card");
  const handleZone = document.getElementById("detail-handle");
  const headerZone = card?.querySelector(".detail-header");
  const expandBtn = document.getElementById("detail-expand-btn");
  const closeBtn = document.getElementById("detail-close-btn");
  const bodyScroll = card?.querySelector(".detail-card-body");

  const magBadge = document.getElementById("detail-mag-badge");
  const magPrefix = document.getElementById("detail-mag-prefix");
  const magValue = document.getElementById("detail-mag-value");
  const placeEl = document.getElementById("detail-place");
  const relTimeEl = document.getElementById("detail-time-rel");
  const statusPill = document.getElementById("detail-status-pill");
  const sourcePill = document.getElementById("detail-source-pill");
  const distancePill = document.getElementById("detail-distance-pill");
  const contextNoteEl = document.getElementById("detail-context-note");
  const metric1Label = document.getElementById("detail-metric1-label");
  const metric1Val = document.getElementById("detail-metric1-val");
  const metric1Sub = document.getElementById("detail-metric1-sub");
  const metric2Label = document.getElementById("detail-metric2-label");
  const metric2Val = document.getElementById("detail-metric2-val");
  const metric2Sub = document.getElementById("detail-metric2-sub");
  const beachballBox = document.getElementById("detail-beachball-box");
  const beachballCanvas = document.getElementById("detail-beachball-canvas");
  const beachballPlanes = document.getElementById("detail-beachball-planes");
  const tsunamiBox = document.getElementById("detail-tsunami-box");
  const tsunamiBadge = document.getElementById("detail-tsunami-badge");
  const tsunamiBtn = document.getElementById("detail-tsunami-btn");
  const tsunamiClock = document.getElementById("detail-tsunami-clock");
  const tsunamiNote = document.getElementById("detail-tsunami-note");
  const usgsBox = document.getElementById("detail-usgs-products-box");
  const pagerBadge = document.getElementById("detail-pager-badge");
  const gfBadges = document.getElementById("detail-gf-badges");
  const shakeMapBtn = document.getElementById("detail-shakemap-toggle-btn");
  const oafLink = document.getElementById("detail-oaf-link");
  const metaList = document.getElementById("detail-meta-list");
  const rawDetailsEl = document.getElementById("detail-raw-attrs");
  const rawListEl = document.getElementById("detail-raw-list");
  const methodBtn = document.getElementById("detail-methodology-btn");
  const actionsWrap = document.getElementById("detail-actions");
  const recenterBtn = document.getElementById("detail-recenter-btn");
  const spatialFilterBtn = document.getElementById("detail-spatial-filter-btn");
  const sourceLink = document.getElementById("detail-source-link");
  const altLink = document.getElementById("detail-alt-link");

  isolateMapGestures(card);

  let currentItem = null;
  let activeShakeMapId = null;
  let stage = "peek"; // "peek" | "full"

  function isMobile() {
    return window.innerWidth < 768;
  }

  function setStage(nextStage) {
    stage = nextStage === "full" ? "full" : "peek";
    card.dataset.stage = stage;
    card.style.transform = "";
    if (expandBtn) {
      expandBtn.textContent =
        stage === "full" ? t("detail_collapse_less") : t("detail_expand_more");
      expandBtn.setAttribute("aria-expanded", String(stage === "full"));
    }
    if (stage === "peek" && bodyScroll) {
      bodyScroll.scrollTop = 0;
    }
  }

  function addRow(listEl, label, value) {
    const li = document.createElement("li");
    const lSpan = document.createElement("span");
    lSpan.textContent = label;
    const vStrong = document.createElement("strong");
    vStrong.className = "mono";
    vStrong.textContent = value;
    li.append(lSpan, vStrong);
    listEl.appendChild(li);
  }

  function applyBadgeColor(hex) {
    magBadge.style.backgroundColor = hex;
    magBadge.style.color = shouldUseDarkText(hex) ? "#141923" : "#ffffff";
  }

  function renderDistancePill(lat, lng) {
    if (!distancePill) return;
    if (state.userLocation && Number.isFinite(lat) && Number.isFinite(lng)) {
      const distKm = haversineKm(state.userLocation.lat, state.userLocation.lng, lat, lng);
      distancePill.textContent = `${t("detail_distance_you")}: ${formatDistanceKm(distKm)}`;
      distancePill.hidden = false;
    } else {
      distancePill.hidden = true;
    }
  }

  function renderEarthquake(item) {
    const feature = item.feature;
    const p = feature.properties || {};
    const [lng, lat, depthKm] = feature.geometry?.coordinates || [];

    const mag = safeMagnitude(p.mag);
    const fillHex = getEarthquakeFillColor(
      feature,
      state.activeBasemap,
      state.layerColors.earthquakes
    );
    const depth = getDepthInfo(depthKm);
    const impactKm = getImpactRadiusKm(mag);
    const energy = estimateSeismicEnergy(p.mag);
    const magTypeDesc = getMagTypeDescription(p.magType);

    applyBadgeColor(fillHex);
    magPrefix.textContent = p.magType ? String(p.magType).toUpperCase() : t("detail_mag_prefix");
    magValue.textContent =
      typeof p.mag === "number" && Number.isFinite(p.mag) ? p.mag.toFixed(1) : "—";

    placeEl.textContent = p.place || t("detail_no_place");
    relTimeEl.textContent = `${formatRelativeTime(p.time)} · ${formatLocalDateTime(p.time)}`;

    if (p.tsunami === 1) {
      statusPill.className = "status-pill status-pill--danger";
      statusPill.textContent = t("detail_tsunami_yes");
    } else if (p.sensed || p.degree) {
      statusPill.className = "status-pill status-pill--warn";
      statusPill.textContent = p.degree
        ? `${t("detail_ipma_sensed")} · ${p.degree}`
        : t("detail_ipma_sensed");
    } else {
      statusPill.className = "status-pill status-pill--ok";
      statusPill.textContent = t("detail_tsunami_no");
    }

    if (sourcePill) {
      const srcList =
        Array.isArray(p.sources) && p.sources.length ? p.sources : [p.source || "USGS"];
      sourcePill.hidden = false;
      sourcePill.className =
        srcList.length > 1 ? "status-pill status-pill--warn" : "status-pill status-pill--info";
      sourcePill.textContent = srcList.join(" + ");
    }

    renderDistancePill(lat, lng);

    const notes = [magTypeDesc, depth.note].filter(Boolean);
    contextNoteEl.hidden = notes.length === 0;
    contextNoteEl.textContent = notes.join(" ");

    metric1Label.textContent = t("detail_depth");
    metric1Val.textContent = depth.formatted;
    metric1Sub.textContent = depth.label;

    metric2Label.textContent = t("detail_energy");
    metric2Val.textContent = energy ? energy.tntLabel : "—";
    metric2Sub.textContent = energy ? `${energy.joulesSci} J` : t("detail_energy_fallback");

    metaList.innerHTML = "";
    addRow(
      metaList,
      t("detail_source_label"),
      Array.isArray(p.sources) && p.sources.length ? p.sources.join(" + ") : p.source || "USGS"
    );
    if (state.userLocation && Number.isFinite(lat) && Number.isFinite(lng)) {
      const distKm = haversineKm(state.userLocation.lat, state.userLocation.lng, lat, lng);
      addRow(metaList, t("detail_distance_you"), formatDistanceKm(distKm));
    }
    addRow(metaList, t("detail_coords"), formatCoords(lat, lng));
    addRow(metaList, t("detail_utc_time"), formatUtcDateTime(p.time));
    addRow(metaList, t("detail_impact_radius"), `~${formatInt(impactKm)} km`);

    const faults = getFaultFeatures?.() || [];
    if (faults.length) {
      const nearest = findNearestFault(lat, lng, faults);
      if (nearest) {
        addRow(
          metaList,
          t("detail_nearest_fault"),
          `~${formatInt(nearest.distanceKm)} km · ${nearest.name} (${nearest.slipType})`
        );
      }
    }

    if (beachballBox) {
      beachballBox.hidden = true;
      if (
        mag >= 4.5 &&
        typeof p.detail === "string" &&
        p.detail.startsWith("https://earthquake.usgs.gov/")
      ) {
        const expectedId = item.id;
        fetchMomentTensor(p.detail).then((tensor) => {
          if (!tensor || currentItem?.id !== expectedId) return;
          const palette = getActivePalette(state.activeBasemap);
          renderBeachballCanvas(beachballCanvas, tensor, fillHex, palette.stroke);
          if (beachballPlanes) {
            const p1 = `NP1: ${Math.round(tensor.strike1)}°/${Math.round(tensor.dip1)}°/${Math.round(tensor.rake1)}°`;
            const p2 =
              tensor.strike2 != null
                ? ` · NP2: ${Math.round(tensor.strike2)}°/${Math.round(tensor.dip2)}°/${Math.round(tensor.rake2)}°`
                : "";
            beachballPlanes.textContent = p1 + p2;
          }
          beachballBox.hidden = false;
        });
      }
    }

    if (tsunamiBox) {
      tsunamiBox.hidden = false;
      const pot = assessTsunamiPotential(p.mag, depthKm, p.tsunami);
      if (tsunamiBadge) {
        tsunamiBadge.className =
          pot === "high"
            ? "status-pill status-pill--danger"
            : pot === "moderate"
              ? "status-pill status-pill--warn"
              : "status-pill status-pill--info";
        tsunamiBadge.textContent = t(`tsunami_pot_${pot}`);
      }
      if (tsunamiBtn) {
        tsunamiBtn.dataset.simulating = "false";
        tsunamiBtn.classList.remove("is-active");
        tsunamiBtn.textContent = t("tsunami_sim_start");
      }
      if (tsunamiClock) tsunamiClock.textContent = "";
      if (tsunamiNote) {
        tsunamiNote.textContent = t("tsunami_sim_note", {
          speed: Math.round(DEEP_SPEED_KMH),
          shoal: GREEN_SHOALING_FACTOR.toFixed(1)
        });
      }
    }

    if (usgsBox) {
      usgsBox.hidden = true;
      if (pagerBadge) pagerBadge.hidden = true;
      if (gfBadges) gfBadges.innerHTML = "";
      if (shakeMapBtn) {
        shakeMapBtn.hidden = true;
        shakeMapBtn.dataset.active = "false";
        shakeMapBtn.classList.remove("is-active");
        shakeMapBtn.textContent = t("usgs_shakemap_show");
      }
      if (oafLink) oafLink.hidden = true;
      if (activeShakeMapId && activeShakeMapId !== feature.id) {
        activeShakeMapId = null;
        onToggleShakeMap?.(null, false);
      }

      const isUsgs =
        p.primaryAgency === "USGS" || p.source === "USGS" || state.appMode === "historical";
      if (isUsgs && feature.id) {
        const reqFeatureId = feature.id;
        fetchUsgsEventProducts(reqFeatureId).then((prod) => {
          if (!prod || currentItem?.feature?.id !== reqFeatureId) return;
          let hasAny = false;

          if (prod.pager?.alertlevel && pagerBadge) {
            const lvl = String(prod.pager.alertlevel).toLowerCase();
            pagerBadge.className = `status-pill pager-pill pager-pill--${lvl}`;
            pagerBadge.textContent = `PAGER: ${t(`alert_${lvl}`) || lvl.toUpperCase()}`;
            pagerBadge.hidden = false;
            hasAny = true;
          }

          if (prod.groundFailure && gfBadges) {
            const makeGfPill = (labelKey, lvl) => {
              if (!lvl) return;
              const norm = String(lvl).toLowerCase();
              const span = document.createElement("span");
              span.className = `status-pill pager-pill pager-pill--${norm}`;
              span.textContent = `${t(labelKey)}: ${t(`alert_${norm}`) || norm.toUpperCase()}`;
              gfBadges.appendChild(span);
              hasAny = true;
            };
            makeGfPill("usgs_landslide", prod.groundFailure.landslideAlert);
            makeGfPill("usgs_liquefaction", prod.groundFailure.liquefactionAlert);
          }

          if (prod.shakemap && shakeMapBtn) {
            shakeMapBtn.hidden = false;
            shakeMapBtn._shakemapProd = prod.shakemap;
            shakeMapBtn._eventId = reqFeatureId;
            const isActive = activeShakeMapId === reqFeatureId;
            shakeMapBtn.dataset.active = String(isActive);
            shakeMapBtn.classList.toggle("is-active", isActive);
            shakeMapBtn.textContent = isActive
              ? t("usgs_shakemap_hide")
              : t("usgs_shakemap_show");
            hasAny = true;
          }

          if (prod.oaf?.url && oafLink) {
            oafLink.href = prod.oaf.url;
            oafLink.textContent = t("usgs_oaf_link");
            oafLink.hidden = false;
            hasAny = true;
          }

          if (hasAny) usgsBox.hidden = false;
        });
      }
    }

    if (p.localPlace) addRow(metaList, t("detail_ipma_local"), p.localPlace);
    if (p.degree) addRow(metaList, t("detail_ipma_degree"), p.degree);
    if (p.altSource) {
      const altMagStr =
        typeof p.altMag === "number" && Number.isFinite(p.altMag)
          ? `M ${p.altMag.toFixed(1)}`
          : "—";
      addRow(
        metaList,
        t("detail_cross_match"),
        `${p.altSource} ${altMagStr} (Δt ${p.dedupDeltaSec ?? 0}s · ${p.dedupDistKm ?? 0} km)`
      );
    }
    if (typeof p.felt === "number" && p.felt > 0) {
      addRow(metaList, t("detail_felt"), formatInt(p.felt));
    }
    if (typeof p.mmi === "number") addRow(metaList, t("detail_mmi"), p.mmi.toFixed(1));
    else if (typeof p.cdi === "number") addRow(metaList, t("detail_cdi"), p.cdi.toFixed(1));

    rawListEl.innerHTML = "";
    if (p.sismoId) addRow(rawListEl, "sismoId (IPMA)", String(p.sismoId));
    if (p.ipmaArea) {
      addRow(
        rawListEl,
        t("detail_ipma_area"),
        p.ipmaArea === 3 ? t("detail_ipma_area_3") : t("detail_ipma_area_7")
      );
    }
    if (p.sig != null) addRow(rawListEl, t("detail_sig"), String(p.sig));
    if (p.status) {
      addRow(
        rawListEl,
        t("detail_status"),
        p.status === "reviewed" ? t("detail_reviewed") : t("detail_automatic")
      );
    }
    if (typeof p.gap === "number") addRow(rawListEl, t("detail_gap"), `${Math.round(p.gap)}°`);
    if (typeof p.rms === "number") addRow(rawListEl, t("detail_rms"), `${p.rms.toFixed(2)} s`);
    if (p.net) addRow(rawListEl, t("detail_net"), String(p.net).toUpperCase());
    rawDetailsEl.hidden = rawListEl.children.length === 0;
    rawDetailsEl.open = false;

    if (spatialFilterBtn) spatialFilterBtn.hidden = true;
    recenterBtn.textContent = t("detail_recenter_eq");

    const agencyLinkLabel = (agency) => {
      if (agency === "IPMA") return t("detail_ipma_link");
      if (agency === "EMSC") return t("detail_emsc_link");
      if (agency === "GeoNet") return t("detail_geonet_link");
      return t("detail_usgs_link");
    };
    const primaryAgency = p.primaryAgency || p.source || "USGS";

    if (typeof p.url === "string" && /^https?:\/\//i.test(p.url)) {
      sourceLink.href = p.url;
      sourceLink.textContent = agencyLinkLabel(primaryAgency);
      sourceLink.hidden = false;
      actionsWrap.classList.remove("detail-actions--single");
    } else {
      sourceLink.hidden = true;
      actionsWrap.classList.add("detail-actions--single");
    }

    if (altLink) {
      if (typeof p.shakemapUrl === "string" && /^https?:\/\//i.test(p.shakemapUrl)) {
        altLink.href = p.shakemapUrl;
        altLink.textContent = t("detail_shakemap_link");
        altLink.hidden = false;
      } else if (typeof p.altUrl === "string" && /^https?:\/\//i.test(p.altUrl)) {
        altLink.href = p.altUrl;
        altLink.textContent = agencyLinkLabel(p.altSource);
        altLink.hidden = false;
      } else {
        altLink.hidden = true;
      }
    }
  }

  function renderFault(item) {
    const s = item.stats || {};
    const p = item.feature?.properties || {};
    const rawSlipType = String(p.slip_type || s.rawSlipType || "").trim();
    const slipInfo = getSlipTypeInfo(rawSlipType);
    const catalogInfo = getFaultCatalogInfo(p.catalog_na || s.catalog);
    const wcEstimate = estimateFaultMaxMagnitude(s.lengthKm, rawSlipType);
    const faultColor = getEffectiveFaultColor(state.activeBasemap, state.layerColors.faults);

    const rawName = String(p.name || "").trim();
    const fallbackName = p.catalog_id
      ? t("detail_fault_prefix_id", { id: String(p.catalog_id).trim() })
      : t("detail_fault_unnamed");

    applyBadgeColor(faultColor);
    magPrefix.textContent = t("detail_fault_prefix");
    magValue.textContent = "╱";

    placeEl.textContent = rawName || fallbackName;
    relTimeEl.textContent = catalogInfo
      ? `${catalogInfo.region} · ${p.catalog_na || s.catalog}`
      : p.catalog_na || t("detail_fault_structural");

    statusPill.className = "status-pill status-pill--info";
    statusPill.textContent = slipInfo.regime
      ? t("detail_fault_movement", { slip: slipInfo.label, regime: slipInfo.regime })
      : slipInfo.label;

    if (distancePill) distancePill.hidden = true;
    const notes = [slipInfo.description];
    if (wcEstimate?.isMegafault) notes.push(t("detail_fault_megafault"));
    const cleanNotes = notes.filter(Boolean);
    contextNoteEl.hidden = cleanNotes.length === 0;
    contextNoteEl.textContent = cleanNotes.join(" ");

    metric1Label.textContent = t("detail_fault_len");
    metric1Val.textContent =
      s.lengthKm >= 1
        ? `${formatInt(Math.round(s.lengthKm))} km`
        : `${(s.lengthKm * 1000).toFixed(0)} m`;
    metric1Sub.textContent = "Haversine (WGS 84)";

    metric2Label.textContent = t("detail_fault_wc");
    metric2Val.textContent = wcEstimate ? `~Mw ${wcEstimate.mw.toFixed(1)}` : "—";
    metric2Sub.textContent = wcEstimate
      ? wcEstimate.isMegafault
        ? t("detail_fault_wc_seg")
        : wcEstimate.regimeLabel
      : t("detail_fault_wc_short");

    metaList.innerHTML = "";
    addRow(
      metaList,
      t("detail_fault_nearby"),
      s.nearbyQuakes > 0
        ? `${formatInt(s.nearbyQuakes)}${
            s.nearbyMaxMag != null
              ? t("detail_fault_nearby_max", { mag: s.nearbyMaxMag.toFixed(1) })
              : ""
          }`
        : t("detail_fault_nearby_zero")
    );
    if (s.midpoint) {
      addRow(metaList, t("detail_fault_midpoint"), formatCoords(s.midpoint[0], s.midpoint[1]));
    }
    if (catalogInfo?.fullName) addRow(metaList, t("detail_fault_catalog"), catalogInfo.fullName);

    rawListEl.innerHTML = "";
    if (s.objectId != null) addRow(rawListEl, "OBJECTID", String(s.objectId));
    if (s.catalogId) addRow(rawListEl, "catalog_id", String(s.catalogId));
    if (rawSlipType) addRow(rawListEl, t("detail_fault_orig_slip"), rawSlipType);
    if (s.rawShapeLengthDeg != null) {
      addRow(rawListEl, t("detail_fault_shape_len"), `${s.rawShapeLengthDeg.toFixed(4)}°`);
    }
    if (wcEstimate?.formula) addRow(rawListEl, t("detail_fault_eq_applied"), wcEstimate.formula);
    rawDetailsEl.hidden = rawListEl.children.length === 0;
    rawDetailsEl.open = false;

    if (sourcePill) sourcePill.hidden = true;
    if (altLink) altLink.hidden = true;
    recenterBtn.textContent = t("detail_fault_fit");
    sourceLink.hidden = true;
    if (spatialFilterBtn) {
      const isFiltered =
        state.spatialFilter?.type === "fault" && state.spatialFilter.id === item.id;
      spatialFilterBtn.hidden = false;
      spatialFilterBtn.classList.toggle("is-active", isFiltered);
      spatialFilterBtn.textContent = isFiltered
        ? t("detail_fault_filter_clear")
        : t("detail_fault_filter_quakes");
      actionsWrap.classList.remove("detail-actions--single");
    } else {
      actionsWrap.classList.add("detail-actions--single");
    }
  }

  function renderPlate(item) {
    const s = item.stats || {};
    const ctx = getPlateContext(s.nameEn || item.id);
    const plateColor = getEffectivePlateColor(state.activeBasemap, state.layerColors.plates);

    applyBadgeColor(plateColor);
    magPrefix.textContent = t("detail_plate_prefix");
    magValue.textContent = "⬡";

    placeEl.textContent = ctx.namePt || s.nameEn || t("detail_plate_prefix");
    relTimeEl.textContent = ctx.crust || s.nameEn || "";

    statusPill.className = "status-pill status-pill--warn";
    statusPill.textContent =
      s.quakeCount > 0
        ? t("detail_plate_quakes_inside", {
            count: formatInt(s.quakeCount),
            density: s.densityPerMkm2.toFixed(2)
          })
        : t("detail_plate_no_quakes");

    if (distancePill) distancePill.hidden = true;
    contextNoteEl.hidden = !ctx.summary;
    contextNoteEl.textContent = ctx.summary || "";

    const areaMillions = (s.areaKm2 || 0) / 1e6;
    const earthPct = ((s.areaKm2 || 0) / EARTH_SURFACE_KM2) * 100;
    metric1Label.textContent = t("detail_plate_area");
    metric1Val.textContent =
      areaMillions >= 1
        ? `${areaMillions.toFixed(2)} M km²`
        : `${formatInt(Math.round(s.areaKm2 || 0))} km²`;
    metric1Sub.textContent = t("detail_plate_area_pct", { pct: earthPct.toFixed(1) });

    metric2Label.textContent = t("detail_plate_perim");
    metric2Val.textContent = `~${formatInt(s.boundaryKm || 0)} km`;
    metric2Sub.textContent =
      s.maxMag !== null && s.maxMag !== undefined
        ? t("detail_plate_max_mag", { mag: s.maxMag.toFixed(1) })
        : t("detail_plate_perim_sub");

    metaList.innerHTML = "";
    if (s.nameEn) addRow(metaList, t("detail_plate_name_en"), s.nameEn);
    if (s.nameFr) addRow(metaList, t("detail_plate_name_fr"), s.nameFr);
    addRow(metaList, t("detail_plate_quakes_filter"), formatInt(s.quakeCount || 0));

    rawListEl.innerHTML = "";
    if (s.platesId != null) addRow(rawListEl, "PLATES_ID", String(s.platesId));
    if (s.fids?.length) addRow(rawListEl, "FID(s)", s.fids.join(", "));
    if (s.origFid != null) addRow(rawListEl, "ORIG_FID", String(s.origFid));
    addRow(rawListEl, t("detail_plate_polys"), String(s.segmentCount || 1));
    if (s.rawShapeAreaDeg2 > 0) {
      addRow(rawListEl, t("detail_plate_shape_area"), `${s.rawShapeAreaDeg2.toFixed(1)} °²`);
    }
    if (s.rawShapeLengthDeg > 0) {
      addRow(rawListEl, t("detail_fault_shape_len"), `${s.rawShapeLengthDeg.toFixed(1)}°`);
    }
    rawDetailsEl.hidden = rawListEl.children.length === 0;
    rawDetailsEl.open = false;

    if (sourcePill) sourcePill.hidden = true;
    if (altLink) altLink.hidden = true;
    recenterBtn.textContent = t("detail_plate_fit");
    sourceLink.hidden = true;
    if (spatialFilterBtn) {
      const isFiltered =
        state.spatialFilter?.type === "plate" && state.spatialFilter.id === item.id;
      spatialFilterBtn.hidden = false;
      spatialFilterBtn.classList.toggle("is-active", isFiltered);
      spatialFilterBtn.textContent = isFiltered
        ? t("detail_plate_filter_clear")
        : t("detail_plate_filter_quakes");
      actionsWrap.classList.remove("detail-actions--single");
    } else {
      actionsWrap.classList.add("detail-actions--single");
    }
  }

  function render(item) {
    const isNewItem = item?.id !== currentItem?.id || item?.type !== currentItem?.type;
    currentItem = item;
    if (!item) {
      if (beachballBox) beachballBox.hidden = true;
      if (tsunamiBox) tsunamiBox.hidden = true;
      if (usgsBox) usgsBox.hidden = true;
      if (activeShakeMapId) {
        activeShakeMapId = null;
        onToggleShakeMap?.(null, false);
      }
      card.classList.remove("is-open");
      card.setAttribute("aria-hidden", "true");
      document.body.classList.remove("detail-open");
      return;
    }

    if (item.type === "fault") {
      if (beachballBox) beachballBox.hidden = true;
      if (tsunamiBox) tsunamiBox.hidden = true;
      if (usgsBox) usgsBox.hidden = true;
      renderFault(item);
    } else if (item.type === "plate") {
      if (beachballBox) beachballBox.hidden = true;
      if (tsunamiBox) tsunamiBox.hidden = true;
      if (usgsBox) usgsBox.hidden = true;
      renderPlate(item);
    } else {
      renderEarthquake(item);
    }

    if (isNewItem) {
      setStage("peek");
    } else {
      setStage(stage);
    }
    card.classList.add("is-open");
    card.setAttribute("aria-hidden", "false");
    document.body.classList.add("detail-open");
  }

  /* ---------- Draggable 2-Stage Touch Gesture (Peek <-> Full <-> Close) ---------- */

  let dragging = false;
  let startY = 0;
  let lastY = 0;
  let lastTs = 0;
  let velocity = 0;

  function bindDetailDrag(zone) {
    if (!zone) return;
    zone.addEventListener("pointerdown", (e) => {
      if (!isMobile() || !currentItem) return;
      if (e.target.closest("button, a")) return;
      dragging = true;
      startY = e.clientY;
      lastY = e.clientY;
      lastTs = performance.now();
      velocity = 0;
      card.classList.add("is-dragging");
      zone.setPointerCapture?.(e.pointerId);
    });

    zone.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastTs);
      velocity = (e.clientY - lastY) / dt;
      lastY = e.clientY;
      lastTs = now;

      const dy = e.clientY - startY;
      const clampedDy = stage === "full" ? Math.max(-24, dy) : Math.max(-260, dy);
      card.style.transform = `translateY(${clampedDy}px)`;
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      card.classList.remove("is-dragging");
      const dy = e.clientY - startY;

      if (stage === "peek") {
        if (dy < -48 || velocity < -0.45) {
          setStage("full");
          hapticSelection();
        } else if (dy > 64 || velocity > 0.5) {
          hapticSelection();
          onClose();
        } else {
          setStage("peek");
        }
      } else {
        if (dy > 140 || velocity > 0.75) {
          setStage("peek");
          hapticSelection();
        } else {
          setStage("full");
        }
      }
    }

    zone.addEventListener("pointerup", endDrag);
    zone.addEventListener("pointercancel", endDrag);
  }

  bindDetailDrag(handleZone);
  bindDetailDrag(headerZone);

  expandBtn?.addEventListener("click", () => {
    hapticSelection();
    setStage(stage === "full" ? "peek" : "full");
  });

  closeBtn?.addEventListener("click", () => {
    hapticSelection();
    onClose();
  });
  recenterBtn?.addEventListener("click", () => {
    if (currentItem) {
      if (isMobile() && stage === "full") setStage("peek");
      onRecenter(currentItem);
    }
  });
  spatialFilterBtn?.addEventListener("click", () => {
    if (currentItem) onToggleSpatialFilter?.(currentItem);
  });
  shakeMapBtn?.addEventListener("click", () => {
    const prod = shakeMapBtn._shakemapProd;
    const evId = shakeMapBtn._eventId;
    if (!prod || !evId) return;
    const nextActive = activeShakeMapId !== evId;
    activeShakeMapId = nextActive ? evId : null;
    shakeMapBtn.dataset.active = String(nextActive);
    shakeMapBtn.classList.toggle("is-active", nextActive);
    shakeMapBtn.textContent = nextActive ? t("usgs_shakemap_hide") : t("usgs_shakemap_show");
    if (nextActive && isMobile()) setStage("peek");
    onToggleShakeMap?.(prod, nextActive);
  });
  tsunamiBtn?.addEventListener("click", () => {
    if (!currentItem || currentItem.type !== "earthquake") return;
    const isRunning = tsunamiBtn.dataset.simulating === "true";
    if (isRunning) {
      tsunamiBtn.dataset.simulating = "false";
      tsunamiBtn.classList.remove("is-active");
      tsunamiBtn.textContent = t("tsunami_sim_start");
      if (tsunamiClock) tsunamiClock.textContent = "";
      onStopTsunamiSim?.();
    } else {
      tsunamiBtn.dataset.simulating = "true";
      tsunamiBtn.classList.add("is-active");
      tsunamiBtn.textContent = t("tsunami_sim_stop");
      if (isMobile()) setStage("peek");
      onStartTsunamiSim?.(currentItem.feature, (mins, km) => {
        if (!tsunamiClock) return;
        const hh = String(Math.floor(mins / 60)).padStart(2, "0");
        const mm = String(mins % 60).padStart(2, "0");
        tsunamiClock.textContent = `T+${hh}:${mm} · ~${formatInt(km)} km`;
      });
    }
  });
  methodBtn?.addEventListener("click", () => {
    onOpenMethodology?.(currentItem?.type || "all");
  });

  subscribe("selection:changed", render);
  subscribe("location:changed", () => {
    if (currentItem?.type === "earthquake") render(currentItem);
  });
  subscribe("spatialFilter:changed", () => {
    if (currentItem) render(currentItem);
  });
  subscribe("basemap:changed", () => {
    if (currentItem) render(currentItem);
  });
  subscribe("style:changed", () => {
    if (currentItem) render(currentItem);
  });
  subscribe("lang:changed", () => {
    if (currentItem) render(currentItem);
  });

  return {
    isOpen: () => Boolean(currentItem),
    getStage: () => stage,
    collapseOrClose: () => {
      if (!currentItem) return false;
      if (isMobile() && stage === "full") {
        setStage("peek");
        return true;
      }
      onClose();
      return true;
    }
  };
}
