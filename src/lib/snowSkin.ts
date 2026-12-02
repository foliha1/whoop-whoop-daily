// ============================================================================
// Holiday Snow: the Christmas skin. Red, pine and gold in place of red, blue
// and orange, snow piled on the tiles and buttons, and soft dot snow falling
// in the lobby and menus.
//
// How it fits the other skins (see src/lib/AGENTS.md):
// - Frozen at page load (SNOW_AT_LOAD), like Spook Spook and Holo Day, so the
//   look never changes under a player mid-game. A toggle flip applies the
//   next time the app opens.
// - The palette rides on RAW in tokens.ts; card faces are recoloured in memory
//   by skinArt (src/lib/skin.ts). Card data and network payloads stay classic.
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

/** The Christmas palette. UI fills use pine; card faces use a lighter holly
 *  green so red and green stay apart for colour-blind players. */
export const SNOW_COLORS = {
  red: "#C41E2A",
  redHover: "#A31822",
  pine: "#0F5C3E",
  pineHover: "#0B4A32",
  gold: "#E5A92E",
  goldHover: "#C98F1C",
  /** Gold as a large stat on cream (≥3:1). */
  goldStat: "#A87810",
  /** Card-face colours (classic red / blue / orange → these). */
  cardRed: "#C41E2A",
  cardGreen: "#3DB07F",
  cardGold: "#E5A92E",
} as const;
