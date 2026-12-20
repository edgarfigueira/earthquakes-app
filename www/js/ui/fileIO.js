/**
 * GeoJSON / KML File Import & Mobile-Safe Export:
 * - On Web PWA: triggers clean GeoJSON file download via Blob
 * - On Native Android/iOS (where blob downloads often fail inside WebView):
 *   opens native Share Sheet with GeoJSON payload / summary
 */

import { DATA_SOURCES } from "../config.js";
import { t } from "../i18n/index.js";
import { isNativeApp, shareContent } from "../platform/nativeBridge.js";
import { state } from "../state.js";
import { showToast } from "./toast.js";

export function initFileIO(overlayManager, sheetController) {
  const uploadBtn = document.getElementById("upload-button");
  const fileInput = document.getElementById("file-input");
  const downloadBtn = document.getElementById("download-button");

  uploadBtn?.addEventListener("click", () => fileInput?.click());

  fileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isKml = /\.kml$/i.test(file.name);
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        let geojson;
        if (isKml) {
          if (typeof window.toGeoJSON?.kml !== "function") {
            throw new Error("KML converter unavailable");
          }
          const dom = new DOMParser().parseFromString(String(evt.target.result || ""), "text/xml");
          if (dom.querySelector("parsererror")) {
            throw new Error("Malformed KML XML");
          }
          geojson = window.toGeoJSON.kml(dom);
        } else {
          geojson = JSON.parse(String(evt.target.result || ""));
        }

        if (!geojson || typeof geojson !== "object" || !geojson.type) {
          throw new Error("Invalid GeoJSON");
        }

        const layerName = file.name.replace(/\.[^.]+$/, "");
        overlayManager.addCustomLayer(layerName, geojson);
        sheetController?.setActiveTab("layers");
        showToast(t("io_added_toast", { name: layerName }), "success");
      } catch (err) {
        console.error("File upload error:", err);
        showToast(t("io_invalid_toast"), "error");
      } finally {
        fileInput.value = "";
      }
    };

    reader.onerror = () => {
      showToast(t("io_read_err_toast"), "error");
      fileInput.value = "";
    };

    reader.readAsText(file);
  });

  downloadBtn?.addEventListener("click", async () => {
    if (!state.features.length) {
      showToast(t("io_no_export_toast"), "error");
      return;
    }

    const featuresToExport =
      state.filteredFeatures.length > 0 ? state.filteredFeatures : state.features;

    const sourceBadge = DATA_SOURCES[state.dataSource]?.badge || "USGS + IPMA + EMSC + GeoNet";
    const payload = {
      type: "FeatureCollection",
      metadata: {
        source: sourceBadge,
        mode: state.appMode,
        period: state.feedKey,
        exportedAt: new Date().toISOString(),
        count: featuresToExport.length
      },
      features: featuresToExport
    };

    const jsonText = JSON.stringify(payload, null, 2);

    if (isNativeApp()) {
      const shareText =
        jsonText.length <= 120_000
          ? jsonText
          : JSON.stringify(
              {
                ...payload,
                features: featuresToExport.slice(0, 80),
                note: `Truncated to top 80 of ${featuresToExport.length} events for mobile share`
              },
              null,
              2
            );
      const res = await shareContent({
        title: `Atlas Sísmico (${featuresToExport.length})`,
        text: shareText
      });
      if (res.ok) {
        showToast(t("io_export_shared", { count: featuresToExport.length }), "success");
      }
      return;
    }

    const blob = new Blob([jsonText], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `earthquakes_${state.appMode}_${state.feedKey}_${new Date()
      .toISOString()
      .slice(0, 10)}.geojson`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    showToast(t("io_exported_toast", { count: featuresToExport.length }), "success");
  });
}
