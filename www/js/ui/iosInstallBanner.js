/**
 * Friendly 2-Step iOS / iPadOS Home Screen Installation Guide:
 * - Never shown inside native Capacitor apps or when already installed in standalone mode.
 * - Auto-appears on iOS/iPadOS browsers (or when explicitly opened via ?install=ios).
 * - Adapts instructions if user opened on iOS Safari vs. iOS Chrome/Firefox vs. Desktop preview.
 */

import { t } from "../i18n/index.js";
import { isolateMapGestures } from "../map/mapInit.js";
import { hapticSelection, isNativeApp } from "../platform/nativeBridge.js";
import { subscribe } from "../state.js";

const DISMISS_STORAGE_KEY = "atlas-sismico-ios-install-dismissed-v1";

function detectClient() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const platform = typeof navigator !== "undefined" ? navigator.platform || "" : "";
  const maxTouch = typeof navigator !== "undefined" ? navigator.maxTouchPoints || 0 : 0;

  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) || (platform === "MacIntel" && maxTouch > 1);
  const isStandalone = Boolean(
    (typeof window !== "undefined" && window.navigator?.standalone) ||
      (typeof window !== "undefined" &&
        window.matchMedia?.("(display-mode: standalone)")?.matches)
  );
  const isIOSSafari =
    isIOS &&
    /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);

  let forceInstallParam = false;
  try {
    const params = new URLSearchParams(window.location.search);
    forceInstallParam = params.get("install") === "ios";
  } catch {
    forceInstallParam = false;
  }

  return { isIOS, isIOSSafari, isStandalone, forceInstallParam };
}

export function initIosInstallBanner() {
  const banner = document.getElementById("ios-install-banner");
  const closeBtn = document.getElementById("ios-install-close");
  const titleEl = document.getElementById("ios-install-title");
  const step1El = document.getElementById("ios-install-step-1");
  const step2El = document.getElementById("ios-install-step-2");
  const noteEl = document.getElementById("ios-install-note");
  const stepsListEl = document.getElementById("ios-install-steps");

  if (!banner) return { isOpen: () => false, close: () => {} };
  isolateMapGestures(banner);

  const env = detectClient();
  let visible = false;

  if (isNativeApp() || env.isStandalone) {
    banner.hidden = true;
    return { isOpen: () => false, close: () => {} };
  }

  let wasDismissed = false;
  try {
    wasDismissed = window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1";
  } catch {
    wasDismissed = false;
  }

  const shouldShow = env.forceInstallParam || (env.isIOS && !wasDismissed);

  function renderText() {
    if (titleEl) titleEl.textContent = t("ios_install_title");
    if (env.isIOS) {
      if (stepsListEl) stepsListEl.hidden = false;
      if (step1El) {
        step1El.textContent = env.isIOSSafari
          ? t("ios_install_step1_safari")
          : t("ios_install_step1_other");
      }
      if (step2El) step2El.textContent = t("ios_install_step2");
      if (noteEl) {
        noteEl.textContent = t("ios_install_note_ios");
        noteEl.hidden = false;
      }
    } else {
      // Opened ?install=ios on desktop or Android browser
      if (stepsListEl) stepsListEl.hidden = true;
      if (noteEl) {
        noteEl.textContent = t("ios_install_note_desktop");
        noteEl.hidden = false;
      }
    }
  }

  function open() {
    renderText();
    visible = true;
    banner.hidden = false;
    requestAnimationFrame(() => banner.classList.add("is-open"));
  }

  function close({ persist = true } = {}) {
    if (!visible) return;
    visible = false;
    banner.classList.remove("is-open");
    window.setTimeout(() => {
      if (!visible) banner.hidden = true;
    }, 240);
    if (persist) {
      try {
        window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
      } catch {
        /* ignore */
      }
    }
  }

  closeBtn?.addEventListener("click", () => {
    hapticSelection();
    close({ persist: true });
  });

  subscribe("lang:changed", () => {
    if (visible) renderText();
  });

  if (shouldShow) {
    // Show smoothly after initial paint (or immediately when arriving from portfolio iOS button)
    window.setTimeout(open, env.forceInstallParam ? 350 : 1200);
  }

  return {
    open,
    close,
    isOpen: () => visible
  };
}
