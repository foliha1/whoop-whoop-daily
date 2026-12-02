// ============================================================================
// Spook Spook — the Halloween skin. Card art only: the classic faces are
// recolored in memory and the back swaps to the Spook design. Card data,
// svgPath and every network payload keep the classic art; the remap happens
// at render time via skinArt(), so each player sees their own choice.
//
// The season runs until 3 Nov 2026 00:00 local time. While it is open the
// skin defaults to ON and a player's choice persists in localStorage
// ("ww-skin": "on" | "off"). Once the season closes the skin is always off
// and the settings switch hides itself.
// ============================================================================

import { useEffect, useState } from "react";
import type { ColorName } from "@/cardData";
import { CARD_BACK_URL } from "@/lib/assetUrls";
import spookCardBack from "../assets/spook/card-back.svg?url";
import classicCardBackRaw from "../assets/cards/card-back.svg?raw";
import snowCapRaw from "../assets/snow/card-back-cap.svg?raw";
import { SNOW_AT_LOAD, SNOW_COLORS } from "@/lib/snowSkin";

const STORAGE_KEY = "ww-skin";

/**
 * The season was closed early on 2 Nov 2026 (originally 3 Nov 2026 00:00
 * local). A UTC instant, so the cut-over is the same moment everywhere.
 */
const SEASON_END = Date.UTC(2026, 10, 2);

/** True while the Spook Spook season is open. */
export function skinSeasonOpen(now: number = Date.now()): boolean {
  return now < SEASON_END;
}

const listeners = new Set<() => void>();

function readStored(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === "on" ? true : raw === "off" ? false : null;
  } catch {
    return null;
  }
}

let enabled: boolean = readStored() ?? true;

/** Whether the skin is active right now: on, and the season still open. */
export function getSkin(): boolean {
  return skinSeasonOpen() && enabled;
}

/**
 * The skin state frozen at page load. Palette-wide decisions (tokens, CSS
 * overrides, pattern URLs) read this instead of the live state, so nothing
 * shifts under a player mid-game — a toggle flip applies on the next open.
 */
export const SPOOK_AT_LOAD = getSkin();

/** Card-colour copy follows the palette frozen at page load. */
export function colorWord(color: ColorName, opts?: { capital?: boolean }): string {
  const words: Record<ColorName, string> = SPOOK_AT_LOAD
    ? { red: "purple", blue: "green", yellow: "pumpkin" }
    : SNOW_AT_LOAD
      ? { red: "red", blue: "green", yellow: "gold" }
      : { red: "red", blue: "blue", yellow: "orange" };
  const word = words[color];
  return opts?.capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/** Call once at boot, next to initTheme, before first paint. */
export function initSkin(): void {
  if (typeof document === "undefined") return;
  if (SPOOK_AT_LOAD) document.documentElement.setAttribute("data-skin", "spook");
}

export function setSkinEnabled(next: boolean): void {
  enabled = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
  } catch {
    /* private mode: the choice just doesn't persist */
  }
  listeners.forEach((fn) => fn());
}

export function subscribeSkin(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Reactive read of the skin state; re-renders when the toggle flips. */
export function useSkin(): boolean {
  const [on, setOn] = useState(getSkin);

  useEffect(() => {
    const sync = () => setOn(getSkin());
    sync();
    return subscribeSkin(sync);
  }, []);

  return on;
}

// --- Spook art --------------------------------------------------------------

// Each classic face carries exactly one card colour; the skin swaps it for
// the Spook palette (case-insensitive).
const RECOLOR: [RegExp, string][] = [
  [/#e79024/i, "#F05123"],
  // Keep card faces light green so colour-blind players can distinguish green from pumpkin.
  [/#0072b2/i, "#A7CF38"],
  [/#d72229/i, "#C900FF"],
];

const RAW_FACES = import.meta.glob<string>("../assets/cards/[1-4]-*.svg", {
  eager: true,
  query: "?raw",
  import: "default",
});
const FACE_URLS = import.meta.glob<string>("../assets/cards/[1-4]-*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

/** Classic art URL → Spook art (data URL for faces, asset URL for the back). */
const SPOOK_BY_CLASSIC_URL = new Map<string, string>();

for (const [path, raw] of Object.entries(RAW_FACES)) {
  try {
    let spook = raw;
    for (const [from, to] of RECOLOR) spook = spook.replace(from, to);
    const classicUrl = FACE_URLS[path];
    if (classicUrl) {
      SPOOK_BY_CLASSIC_URL.set(
        classicUrl,
        `data:image/svg+xml;utf8,${encodeURIComponent(spook)}`,
      );
    }
  } catch {
    /* a face that fails to convert simply keeps its classic art */
  }
}
SPOOK_BY_CLASSIC_URL.set(CARD_BACK_URL, spookCardBack);

/**
 * Map a classic card URL (a face from `cardArt`, or `CARD_BACK_URL`) to its
 * Spook Spook version. Returns the input unchanged when the skin is off, the
 * URL is unknown, or anything goes wrong — it never throws.
 */
export function skinArt(url: string): string {
  try {
    if (getSkin()) return SPOOK_BY_CLASSIC_URL.get(url) ?? url;
    if (SNOW_AT_LOAD) return snowByClassicUrl().get(url) ?? url;
    return url;
  } catch {
    return url;
  }
}

// --- Holiday Snow art ---------------------------------------------------------
// Faces swap red / blue / orange for red / holly green / gold (holly, not the
// darker UI pine, so red and green stay apart for colour-blind players). The
// back takes the same colours plus a snow cap along its top edge. Built
// lazily, and only when the skin was on at page load.

const SNOW_RECOLOR: [RegExp, string][] = [
  [/#e79024/gi, SNOW_COLORS.cardGold],
  [/#0072b2/gi, SNOW_COLORS.cardGreen],
  [/#d72229/gi, SNOW_COLORS.cardRed],
];

const svgDataUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

function snowRecolor(svg: string): string {
  let out = svg;
  for (const [from, to] of SNOW_RECOLOR) out = out.replace(from, to);
  return out;
}

/** The classic back, recoloured, with the snow cap drawn over its top edge. */
export function snowCardBackSvg(): string {
  const cap = snowCapRaw.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return snowRecolor(classicCardBackRaw).replace(/<\/svg>\s*$/, `${cap}</svg>`);
}

let SNOW_BY_CLASSIC_URL: Map<string, string> | null = null;

function snowByClassicUrl(): Map<string, string> {
  if (SNOW_BY_CLASSIC_URL) return SNOW_BY_CLASSIC_URL;
  const map = new Map<string, string>();
  for (const [path, raw] of Object.entries(RAW_FACES)) {
    try {
      const classicUrl = FACE_URLS[path];
      if (classicUrl) map.set(classicUrl, svgDataUrl(snowRecolor(raw)));
    } catch {
      /* a face that fails to convert simply keeps its classic art */
    }
  }
  try {
    map.set(CARD_BACK_URL, svgDataUrl(snowCardBackSvg()));
  } catch {
    /* the back keeps its classic art */
  }
  SNOW_BY_CLASSIC_URL = map;
  return map;
}
