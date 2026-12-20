/**
 * Unified Native Mobile Bridge (Capacitor 8 runtime + graceful Web/PWA fallbacks).
 * Uses `window.Capacitor.Plugins` directly so the app runs cleanly both as a zero-build
 * static PWA and as a native Capacitor Android/iOS app without bundler lock-in.
 */

export const APP_USER_AGENT =
  "AtlasSismicoApp/1.0 (+https://github.com/edgarfigueira/earthquakes-app)";

export function isNativeApp() {
  try {
    return Boolean(window.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getPlatform() {
  try {
    return window.Capacitor?.getPlatform?.() || "web";
  } catch {
    return "web";
  }
}

function getPlugin(name) {
  return window.Capacitor?.Plugins?.[name] || null;
}

/* ---------- Haptic Tactile Feedback ---------- */

export function hapticTap(style = "LIGHT") {
  try {
    const haptics = getPlugin("Haptics");
    if (haptics?.impact) {
      haptics.impact({ style }).catch(() => {});
      return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(style === "MEDIUM" ? 14 : 8);
    }
  } catch {
    /* ignore */
  }
}

export function hapticSelection() {
  try {
    const haptics = getPlugin("Haptics");
    if (haptics?.selectionChanged) {
      haptics.selectionChanged().catch(() => {});
      return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(6);
    }
  } catch {
    /* ignore */
  }
}

/* ---------- Status Bar & Splash Screen ---------- */

export async function syncNativeStatusBar(uiTheme) {
  const statusBar = getPlugin("StatusBar");
  if (!statusBar) return;
  try {
    await statusBar.setOverlaysWebView?.({ overlay: true });
    // Capacitor StatusBar: "DARK" = light icons on dark background; "LIGHT" = dark icons on light background
    await statusBar.setStyle?.({ style: uiTheme === "dark" ? "DARK" : "LIGHT" });
    if (getPlatform() === "android") {
      await statusBar.setBackgroundColor?.({
        color: uiTheme === "dark" ? "#161a22" : "#fafaf8"
      });
    }
  } catch {
    /* ignore */
  }
}

export function hideSplashScreen() {
  const splash = getPlugin("SplashScreen");
  if (!splash?.hide) return;
  try {
    splash.hide({ fadeOutDuration: 220 }).catch(() => {});
  } catch {
    /* ignore */
  }
}

/* ---------- Network Connectivity Monitor ---------- */

export function initNetworkMonitor(onChange) {
  let currentOnline = typeof navigator !== "undefined" ? navigator.onLine !== false : true;
  const notify = (online) => {
    const next = Boolean(online);
    if (next !== currentOnline) {
      currentOnline = next;
      onChange?.(currentOnline);
    }
  };

  window.addEventListener("online", () => notify(true));
  window.addEventListener("offline", () => notify(false));

  const network = getPlugin("Network");
  if (network?.getStatus) {
    network
      .getStatus()
      .then((s) => notify(s?.connected !== false))
      .catch(() => {});
    network
      .addListener?.("networkStatusChange", (s) => notify(s?.connected !== false))
      .catch?.(() => {});
  }

  // Re-check connectivity when returning from background (Android/iOS suspend)
  const appPlugin = getPlugin("App");
  if (appPlugin?.addListener) {
    appPlugin
      .addListener("appStateChange", ({ isActive }) => {
        if (!isActive) return;
        if (network?.getStatus) {
          network
            .getStatus()
            .then((s) => notify(s?.connected !== false))
            .catch(() => {});
        } else {
          notify(navigator.onLine !== false);
        }
      })
      .catch?.(() => {});
  }

  return {
    isOnline: () => currentOnline
  };
}

/* ---------- Android Hardware / Gesture Back Button ---------- */

export function registerBackButtonHandler(onBack) {
  const appPlugin = getPlugin("App");
  if (!appPlugin?.addListener || !isNativeApp()) return null;

  try {
    return appPlugin.addListener("backButton", () => {
      const handled = onBack?.();
      if (!handled) {
        appPlugin.exitApp?.();
      }
    });
  } catch {
    return null;
  }
}

/* ---------- Native Share / Web Share / Clipboard ---------- */

export async function shareContent({ title, text, url }) {
  const sharePlugin = getPlugin("Share");
  if (sharePlugin?.share && isNativeApp()) {
    try {
      await sharePlugin.share({ title, text, url, dialogTitle: title });
      return { ok: true, method: "native" };
    } catch (err) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("cancel")) return { ok: false, cancelled: true };
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return { ok: true, method: "webshare" };
    } catch (err) {
      if (err?.name === "AbortError") return { ok: false, cancelled: true };
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url || text || "");
      return { ok: true, method: "clipboard" };
    } catch {
      /* ignore */
    }
  }

  return { ok: false, method: "none" };
}

/* ---------- Native Geolocation with Web Fallback ---------- */

export async function startLocationWatch(onPosition, onError) {
  const geoPlugin = getPlugin("Geolocation");
  if (geoPlugin && isNativeApp()) {
    try {
      const perms = await geoPlugin.checkPermissions();
      const granted =
        perms?.location === "granted" || perms?.coarseLocation === "granted";
      if (!granted) {
        const req = await geoPlugin.requestPermissions({
          permissions: ["location", "coarseLocation"]
        });
        if (req?.location !== "granted" && req?.coarseLocation !== "granted") {
          onError?.({ code: 1, message: "Location permission denied" });
          return null;
        }
      }

      const watchId = await geoPlugin.watchPosition(
        { enableHighAccuracy: true, timeout: 25000, maximumAge: 10000 },
        (pos, err) => {
          if (err) {
            onError?.({ code: err.code || 2, message: err.message || String(err) });
            return;
          }
          if (pos?.coords) onPosition?.(pos);
        }
      );
      return { native: true, id: watchId };
    } catch (err) {
      const msg = String(err?.message || err || "").toLowerCase();
      const code = msg.includes("denied") || msg.includes("permission") ? 1 : 2;
      onError?.({ code, message: String(err?.message || err) });
      return null;
    }
  }

  if (!navigator.geolocation) {
    onError?.({ code: 0, message: "Geolocation unsupported" });
    return null;
  }

  const webId = navigator.geolocation.watchPosition(onPosition, onError, {
    enableHighAccuracy: true,
    timeout: 25000,
    maximumAge: 10000
  });
  return { native: false, id: webId };
}

export async function stopLocationWatch(handle) {
  if (!handle) return;
  try {
    if (handle.native) {
      const geoPlugin = getPlugin("Geolocation");
      await geoPlugin?.clearWatch?.({ id: handle.id });
    } else if (navigator.geolocation && handle.id != null) {
      navigator.geolocation.clearWatch(handle.id);
    }
  } catch {
    /* ignore */
  }
}

/* ---------- Safe Service Worker Registration (Web PWA Only) ---------- */

export function registerPwaServiceWorker() {
  if (isNativeApp()) return;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  if (!/^https?:$/i.test(window.location.protocol)) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service Worker registration skipped:", err);
    });
  });
}
