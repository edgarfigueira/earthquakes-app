/**
 * Light / Dark UI Theme Controller synced with Android Status Bar & PWA theme-color meta.
 */

import { t } from "../i18n/index.js";
import { hapticSelection, syncNativeStatusBar } from "../platform/nativeBridge.js";
import { emit, state, subscribe } from "../state.js";

const STORAGE_KEY = "atlas-sismico-theme";

const MOON_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SUN_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;

export function initThemeController(toggleBtns = []) {
  const buttons = Array.isArray(toggleBtns) ? toggleBtns.filter(Boolean) : [toggleBtns].filter(Boolean);
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  function detectInitialTheme() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      /* ignore */
    }
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function syncButtonLabels(theme) {
    const isDark = theme === "dark";
    const label = isDark ? t("theme_to_light") : t("theme_to_dark");
    for (const btn of buttons) {
      btn.innerHTML = isDark ? SUN_ICON : MOON_ICON;
      btn.setAttribute("aria-label", label);
      btn.setAttribute("title", label);
      btn.setAttribute("aria-pressed", String(isDark));
    }
  }

  function applyTheme(theme, { persist = false } = {}) {
    const next = theme === "dark" ? "dark" : "light";
    state.uiTheme = next;
    root.dataset.theme = next;
    syncButtonLabels(next);

    if (themeMeta) {
      themeMeta.setAttribute("content", next === "dark" ? "#161a22" : "#fafaf8");
    }
    syncNativeStatusBar(next);

    if (persist) {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
    }

    emit("theme:changed", next);
  }

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      hapticSelection();
      applyTheme(state.uiTheme === "dark" ? "light" : "dark", { persist: true });
    });
  }

  subscribe("lang:changed", () => syncButtonLabels(state.uiTheme));

  const init = detectInitialTheme();
  applyTheme(init, { persist: false });

  return { applyTheme };
}
