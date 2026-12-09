// ============================================================================
// Language: English (source) and Spanish.
//
// How it works
// - The English text in the code IS the key: tr("Play Solo!") returns the
//   Spanish entry from src/i18n/es.ts when the app runs in Spanish, and the
//   English text itself otherwise (or when an entry is missing). So a screen
//   that is not translated yet still reads fine in English.
// - {name} placeholders are filled from the second argument:
//   tr("Daily #{n}", { n: 12 }).
// - The language is frozen at page load (LANG), like the skins, so text never
//   changes under a player mid-game; switching in Settings reloads the page.
//   That also lets plain functions (share text, lib helpers) call tr() with no
//   React hook.
//
// Which language
// 1. ?lang=es / ?lang=en in the URL (saved, so the link sticks), else
// 2. the player's saved choice ("ww-lang"), else
// 3. the browser's language list: the first Spanish or English entry wins,
//    anything else falls back to English.
//
// src/test/i18n.test.ts checks that every tr("…") in the code has a Spanish
// entry, so a new string can't ship untranslated by accident.
// ============================================================================

import { ES } from "@/i18n/es";

export type Lang = "en" | "es";
export const LANGS: { value: Lang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
];

const STORAGE_KEY = "ww-lang";

function isLang(v: unknown): v is Lang {
  return v === "en" || v === "es";
}

export function detectLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const param = new URLSearchParams(window.location.search).get("lang");
    if (isLang(param)) {
      window.localStorage.setItem(STORAGE_KEY, param);
      return param;
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLang(stored)) return stored;
  } catch {
    /* storage blocked: fall through to the browser language */
  }
  const list = typeof navigator !== "undefined"
    ? (navigator.languages?.length ? navigator.languages : [navigator.language])
    : [];
  for (const raw of list) {
    const code = String(raw || "").toLowerCase().slice(0, 2);
    if (code === "es") return "es";
    if (code === "en") return "en";
  }
  return "en";
}

/** The language for this page load. Tests run in English. */
export let LANG: Lang = import.meta.env?.MODE === "test" ? "en" : detectLang();

/** Tests only: switch the language without a reload. */
export function __setLangForTests(lang: Lang) {
  LANG = lang;
}

/** Sets <html lang> to match. Call once at boot. */
export function initLang() {
  if (typeof document !== "undefined") document.documentElement.lang = LANG;
}

/** Saves the choice and reloads so every screen picks it up together. */
export function setLang(next: Lang) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  if (next === LANG) return;
  const url = new URL(window.location.href);
  url.searchParams.delete("lang");
  window.location.replace(url.toString());
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** Translate an English string. Missing entries fall back to English. */
export function tr(en: string, vars?: Vars): string {
  const out = LANG === "es" ? ES[en] ?? en : en;
  return fill(out, vars);
}

/** "1 round" / "2 rounds": picks the singular or plural English key by count. */
export function trn(n: number, one: string, many: string, vars?: Vars): string {
  return tr(n === 1 ? one : many, { n, ...vars });
}

/** Locale tag for Intl date / number formatting. */
export function intlLocale(): string {
  return LANG === "es" ? "es" : "en-US";
}
