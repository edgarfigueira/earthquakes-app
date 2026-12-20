/**
 * Standalone 8-language i18n controller for Atlas Sísmico Mobile/PWA.
 */

import { emit, state, subscribe } from "../state.js";
import { LOCALE_MAP, SUPPORTED_LANGS, UI_TRANSLATIONS } from "./translations-ui.js";

const STORAGE_KEY = "atlas-sismico-lang";

function resolveInitialLang() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    /* ignore */
  }
  const nav = (navigator.language || "pt").toLowerCase().split("-")[0];
  return SUPPORTED_LANGS.includes(nav) ? nav : "pt";
}

export function getLang() {
  return SUPPORTED_LANGS.includes(state.lang) ? state.lang : "pt";
}

export function getLocale() {
  return LOCALE_MAP[getLang()] || "pt-PT";
}

export function t(key, vars = null) {
  const lang = getLang();
  const dict = UI_TRANSLATIONS[lang] || UI_TRANSLATIONS.pt;
  let str = dict[key] ?? UI_TRANSLATIONS.en[key] ?? UI_TRANSLATIONS.pt[key] ?? key;
  if (vars && typeof vars === "object") {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v ?? ""));
    }
  }
  return str;
}

export function pickLocalized(obj, fallback = "") {
  if (!obj || typeof obj !== "object") return fallback;
  const lang = getLang();
  return obj[lang] || obj.en || obj.pt || fallback;
}

export function applyStaticI18n() {
  const lang = getLang();
  document.documentElement.lang = lang;

  document.querySelectorAll("[data-eq-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.eqI18n);
  });
  document.querySelectorAll("[data-eq-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.eqI18nAria));
  });
  document.querySelectorAll("[data-eq-i18n-title]").forEach((el) => {
    el.setAttribute("title", t(el.dataset.eqI18nTitle));
  });
  document.querySelectorAll("[data-eq-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", t(el.dataset.eqI18nPlaceholder));
  });

  document.querySelectorAll(".lang-select").forEach((sel) => {
    if (sel.value !== lang) sel.value = lang;
  });
}

export function setLanguage(nextLang, { persist = true } = {}) {
  const lang = SUPPORTED_LANGS.includes(nextLang) ? nextLang : "pt";
  const changed = state.lang !== lang;
  state.lang = lang;

  if (persist) {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
  }

  applyStaticI18n();
  if (changed) emit("lang:changed", lang);
}

export function initI18nController() {
  state.lang = resolveInitialLang();
  applyStaticI18n();

  document.querySelectorAll(".lang-select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      setLanguage(e.target.value, { persist: true });
    });
  });

  return { setLanguage, getLang, getLocale, t };
}

export { subscribe };
