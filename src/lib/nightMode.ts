// ============================================================================
// Night mode — theming only.
//
// Default follows the OS via `prefers-color-scheme`. A manual choice is
// persisted in localStorage and wins over the OS from then on. The resolved
// theme is written to `data-theme` on <html>, which is what flips the CSS
// custom properties the `COLORS` tokens point at.
// ============================================================================

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { lastPressPoint } from "@/lib/growFromPress";
import { cssEase, prefersReducedMotion } from "@/lib/motion";

export type ThemeMode = "system" | "light" | "night";
export type Theme = "light" | "night";

const STORAGE_KEY = "ww-theme-mode";

/** Surface color per theme — mirrors --ww-surface, for the theme-color meta. */
const SURFACE: Record<Theme, string> = {
  light: "#F8F2E9",
  night: "#231F20",
};

const listeners = new Set<() => void>();

function readStoredMode(): ThemeMode {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === "light" || raw === "night" ? raw : "system";
  } catch {
    return "system";
  }
}

let mode: ThemeMode = readStoredMode();

function prefersNight(): boolean {
  if (typeof window === "undefined") return false;
  return !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(m: ThemeMode = mode): Theme {
  if (m === "system") return prefersNight() ? "night" : "light";
  return m;
}

/** Write the resolved theme to the document and keep the head meta in sync. */
export function applyTheme(theme: Theme = resolveTheme()): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "night") root.setAttribute("data-theme", "night");
  else root.removeAttribute("data-theme");

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = SURFACE[theme];
}

export function getThemeMode(): ThemeMode {
  return mode;
}

export function setThemeMode(next: ThemeMode): void {
  mode = next;
  try {
    if (next === "system") window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* private mode: the choice just doesn't persist */
  }
  const before = document.documentElement.getAttribute("data-theme") === "night" ? "night" : "light";
  const switchNow = () => {
    applyTheme();
    listeners.forEach((fn) => fn());
  };
  if (resolveTheme() === before) { switchNow(); return; }
  wipeTheme(switchNow);
}

/**
 * Light <-> night: the new theme spreads out in a circle from the button that
 * was tapped (Felix, 15 Dec 2026, from the xando.space study), instead of the
 * whole screen flipping in one frame. Uses View Transitions where the browser
 * has them; otherwise, and under reduced motion, it switches at once.
 */
function wipeTheme(switchNow: () => void): void {
  type VT = { ready: Promise<void> };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
  if (!doc.startViewTransition || prefersReducedMotion()) { switchNow(); return; }
  const at = lastPressPoint(1500) ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  // Big enough to cover the farthest corner, phone toolbars included.
  const w = Math.max(window.innerWidth, document.documentElement.clientWidth);
  const h = Math.max(window.innerHeight, document.documentElement.clientHeight) + 120;
  const r = Math.hypot(Math.max(at.x, w - at.x), Math.max(at.y, h - at.y));
  // React state that reads the theme updates inside the snapshot, so nothing
  // pops in after the wipe.
  const t = doc.startViewTransition(() => flushSync(switchNow));
  t.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${at.x}px ${at.y}px)`, `circle(${r}px at ${at.x}px ${at.y}px)`] },
        { duration: 650, easing: cssEase("travel"), pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => { /* skipped transition: the theme already switched */ });
}

/** Call once at boot, before first paint, so there is no light flash. */
export function initTheme(): void {
  mode = readStoredMode();
  applyTheme();
  if (typeof window === "undefined") return;
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  mq?.addEventListener?.("change", () => {
    // Only the OS-following mode reacts; a manual choice stays put.
    if (mode !== "system") return;
    applyTheme();
    listeners.forEach((fn) => fn());
  });
}

/** Subscribe to mode/theme changes. */
export function subscribeTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Reactive read of the current mode + resolved theme. */
export function useThemeMode() {
  const [state, setState] = useState(() => ({ mode: getThemeMode(), theme: resolveTheme() }));

  useEffect(() => {
    const sync = () => setState({ mode: getThemeMode(), theme: resolveTheme() });
    sync();
    return subscribeTheme(sync);
  }, []);

  return {
    mode: state.mode,
    theme: state.theme,
    setMode: setThemeMode,
    /** Manual override: flip to the opposite of whatever is on screen. */
    toggle: () => setThemeMode(resolveTheme() === "night" ? "light" : "night"),
  };
}
