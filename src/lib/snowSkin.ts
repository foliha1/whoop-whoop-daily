// ============================================================================
// Holiday Snow: the Christmas skin. The brand colours stay exactly as they
// are; it adds snow piled on the tiles and buttons, a snow cap on the card
// back, and soft dot snow falling in the lobby and menus.
//
// How it fits the other skins (see src/lib/AGENTS.md):
// - Frozen at page load (SNOW_AT_LOAD), like Spook Spook and Holo Day, so the
//   look never changes under a player mid-game. A toggle flip applies the
//   next time the app opens.
// - The card back gets its snow cap in memory via skinArt (src/lib/skin.ts).
//   Card data and network payloads stay classic.
// - Snow caps live in src/styles/snow.css under html[data-skin="snow"];
//   the falling snow is src/components/SnowFall.tsx.
//
// The season repeats every year: 1 Dec through 1 Jan, in each player's LOCAL
// time. While it is open the skin defaults to ON and a player's choice
// persists in localStorage ("ww-skin-snow": "on" | "off") for that season
// only, so next December starts fresh. Outside the season it is always off
// and the settings switch hides itself.
//
// Testing: ?skin=snow forces it on for the tab (sessionStorage), any day;
// ?skin=off clears that.
// ============================================================================

import { useEffect, useState } from "react";

const STORAGE_KEY = "ww-skin-snow";
const PREVIEW_KEY = "ww-skin-preview";

/**
 * The season a date belongs to, named by the year its December falls in, or
 * null outside the season. 1–31 Dec Y → Y; 1 Jan Y+1 → Y.
 */
export function snowSeason(now: Date = new Date()): number | null {
  const m = now.getMonth();
  const d = now.getDate();
  if (m === 11) return now.getFullYear();
  if (m === 0 && d === 1) return now.getFullYear() - 1;
  return null;
}

/** True from 1 Dec through 1 Jan in the player's local time. */
export function snowSeasonOpen(now: Date = new Date()): boolean {
  return snowSeason(now) !== null;
}

/** Stored as "<season>:on" / "<season>:off"; another season's choice is ignored. */
function readStored(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const season = snowSeason();
    if (!raw || season === null) return null;
    const [year, value] = raw.split(":");
    if (year !== String(season)) return null;
    return value === "on" ? true : value === "off" ? false : null;
  } catch {
    return null;
  }
}

function readPreview(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(window.location.search).get("skin");
    if (q === "snow") window.sessionStorage.setItem(PREVIEW_KEY, "snow");
    if (q === "off") window.sessionStorage.removeItem(PREVIEW_KEY);
    return window.sessionStorage.getItem(PREVIEW_KEY) === "snow";
  } catch {
    return false;
  }
}

let enabled: boolean = readStored() ?? true;
const listeners = new Set<() => void>();

/** Whether the player has the skin switched on (live; drives the toggle). */
export function getSnowSkin(): boolean {
  return snowSeasonOpen() && enabled;
}

/**
 * Frozen at page load: palette, card art, caps and snowfall all read this,
 * so nothing shifts under a player mid-game.
 */
export const SNOW_AT_LOAD = readPreview() || getSnowSkin();

/** Call once at boot, after initSkin. An earlier skin wins if one is set. */
export function initSnowSkin(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (SNOW_AT_LOAD && !root.hasAttribute("data-skin")) root.setAttribute("data-skin", "snow");
}

export function setSnowSkinEnabled(next: boolean): void {
  enabled = next;
  try {
    const season = snowSeason();
    if (season !== null) window.localStorage.setItem(STORAGE_KEY, `${season}:${next ? "on" : "off"}`);
  } catch {
    /* private mode: the choice just doesn't persist */
  }
  listeners.forEach((fn) => fn());
}

/** Reactive read for the settings switch. */
export function useSnowSkin(): boolean {
  const [on, setOn] = useState(getSnowSkin);
  useEffect(() => {
    const sync = () => setOn(getSnowSkin());
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return on;
}

// --- Special days -------------------------------------------------------------
// Little extras inside the season, by the player's local date:
//   "eve"     24 Dec  Santa's sleigh crosses the sky now and then
//   "xmas"    25 Dec  a few of the falling dots are tiny stars
//   "newyear" 1 Jan   confetti falls instead of snow (from local midnight)
// Testing: ?snowday=eve | xmas | newyear forces one for the tab (with the
// skin on, e.g. ?skin=snow&snowday=eve); ?snowday=off clears it.

export type SnowDay = "eve" | "xmas" | "newyear";

const DAY_PREVIEW_KEY = "ww-snowday-preview";

function readDayPreview(): SnowDay | null {
  if (typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search).get("snowday");
    if (q === "eve" || q === "xmas" || q === "newyear") window.sessionStorage.setItem(DAY_PREVIEW_KEY, q);
    if (q === "off") window.sessionStorage.removeItem(DAY_PREVIEW_KEY);
    const v = window.sessionStorage.getItem(DAY_PREVIEW_KEY);
    return v === "eve" || v === "xmas" || v === "newyear" ? v : null;
  } catch {
    return null;
  }
}

const DAY_PREVIEW = readDayPreview();

/** The special day for a date, or null. Checked live, so midnight flips it. */
export function snowDay(now: Date = new Date()): SnowDay | null {
  if (DAY_PREVIEW) return DAY_PREVIEW;
  const m = now.getMonth();
  const d = now.getDate();
  if (m === 11 && d === 24) return "eve";
  if (m === 11 && d === 25) return "xmas";
  if (m === 0 && d === 1) return "newyear";
  return null;
}
