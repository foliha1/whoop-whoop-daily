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
import snowCap1 from "../assets/snow/card-back-cap.svg?raw";
import snowCap2 from "../assets/snow/card-back-cap-2.svg?raw";
import snowCap3 from "../assets/snow/card-back-cap-3.svg?raw";
import snowCap4 from "../assets/snow/card-back-cap-4.svg?raw";
import snowCap5 from "../assets/snow/card-back-cap-5.svg?raw";
import snowCap6 from "../assets/snow/card-back-cap-6.svg?raw";
import { SNOW_AT_LOAD, snowDay } from "@/lib/snowSkin";
import { PUNCH_AT_LOAD, punchSvg } from "@/lib/palette";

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
 * `slot` is the card's board position: under Holiday Snow it picks which
 * snow-cap shape the back wears (see SNOW_SLOT_ORDER). `noSnow` keeps the
 * plain classic back (cards in live play).
 */
export function skinArt(url: string, slot?: number, noSnow = false): string {
  try {
    if (getSkin()) return SPOOK_BY_CLASSIC_URL.get(url) ?? url;
    // New Year's Day is confetti only, so the back loses its snow cap.
    if (SNOW_AT_LOAD && !noSnow && snowDay() !== "newyear" && url === CARD_BACK_URL) {
      return snowCardBackUrl(slot);
    }
    return punchArt(url);
  } catch {
    return url;
  }
}

// --- Holiday Snow art ---------------------------------------------------------
// Brand colours stay as they are; only the back changes, with a snow cap drawn
// along its top edge. Faces are untouched. Built lazily, and only when the
// skin was on at page load.

const svgDataUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/**
 * Snow-cap shapes for the card back. Each is one whole piece drawn over the
 * classic back (never tiled). 5 and 6 are 2 and 4 mirrored.
 */
const SNOW_CAPS = [snowCap1, snowCap2, snowCap3, snowCap4, snowCap5, snowCap6];

/**
 * Board position → cap shape, repeating every 12 slots. Chosen so that on 3-
 * and 4-wide boards no card shares a shape with the card beside or above it,
 * no row repeats a shape, and each shape shows up twice. The shape follows
 * the slot, never the card underneath, so it can't hint at a face-down card.
 */
const SNOW_SLOT_ORDER = [0, 5, 1, 4, 3, 2, 5, 1, 4, 3, 2, 0];

/** Which cap a slot gets. No slot (or a bad one) means the first cap. */
export function snowCapIndex(slot?: number): number {
  if (slot === undefined || !Number.isFinite(slot) || slot < 0) return 0;
  return SNOW_SLOT_ORDER[Math.floor(slot) % SNOW_SLOT_ORDER.length];
}

/** The classic back with a snow cap drawn over its top edge. */
export function snowCardBackSvg(variant = 0): string {
  const raw = SNOW_CAPS[variant] ?? SNOW_CAPS[0];
  const cap = raw.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return punchSvg(classicCardBackRaw).replace(/<\/svg>\s*$/, `${cap}</svg>`);
}

/** Built once per shape and reused, so a re-render never swaps the image. */
const SNOW_BACK_URLS: (string | undefined)[] = [];

function snowCardBackUrl(slot?: number): string {
  const variant = snowCapIndex(slot);
  try {
    return (SNOW_BACK_URLS[variant] ??= svgDataUrl(snowCardBackSvg(variant)));
  } catch {
    return CARD_BACK_URL; /* the back keeps its classic art */
  }
}

// --- Punch palette art ---------------------------------------------------------
// Faces and the back recoloured in memory to the Punch palette (src/lib/palette.ts),
// only when it was on at page load (Spook wins above). Card data and payloads
// keep the classic art, like the skins.

const PUNCH_BY_CLASSIC_URL = new Map<string, string>();

if (PUNCH_AT_LOAD) {
  for (const [path, raw] of Object.entries(RAW_FACES)) {
    const classicUrl = FACE_URLS[path];
    if (classicUrl) PUNCH_BY_CLASSIC_URL.set(classicUrl, svgDataUrl(punchSvg(raw)));
  }
  PUNCH_BY_CLASSIC_URL.set(CARD_BACK_URL, svgDataUrl(punchSvg(classicCardBackRaw)));
}

function punchArt(url: string): string {
  return PUNCH_BY_CLASSIC_URL.get(url) ?? url;
}
