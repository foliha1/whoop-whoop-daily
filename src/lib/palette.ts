// ============================================================================
// Punch palette (16 Dec 2026, Felix): a brighter, punchier red / blue / orange.
// Cream and warm black stay. Picked from the palette study: crimson red, a
// clearer blue and a sunnier orange that keep cream text at 4.5:1 or more on
// red and blue buttons, and spread red and orange further apart for red-green
// colour-blind players (deutan ΔE 24 → 41).
//
// Preview only for now. Frozen at page load like the skins, so the colours
// never change mid-game:
//   ?palette=punch    turns it on for this device (saved, ww-palette)
//   ?palette=classic  turns it off again
// PUNCH_DEFAULT flips it on for everyone once Felix says go.
//
// What follows it: RAW in tokens.ts (buttons, animation colours, share image),
// CSS vars under html[data-palette="punch"] (index.css), card faces and backs
// via skinArt (skin.ts), FELIX's mood backgrounds and New Year confetti.
// Not recoloured yet: badge art (src/assets/badges), the logo files.
// ============================================================================

const STORAGE_KEY = "ww-palette";

/** Turn on for every player (no ?palette needed). */
export const PUNCH_DEFAULT = false;

export const CLASSIC_BRAND = {
  red: "#d72229",
  blue: "#0072B2",
  orange: "#E79024",
} as const;

export const PUNCH = {
  red: "#D91438",
  redHover: "#B80F2F",
  blue: "#006ECF",
  blueHover: "#0058A6",
  orange: "#FFA41F",
  orangeHover: "#E68A00",
  /** Large stats in orange on cream: 3.06:1, same as classic orangeStat. */
  orangeStat: "#CC7600",
} as const;

function readPalette(): boolean {
  if (typeof window === "undefined") return PUNCH_DEFAULT;
  try {
    const q = new URLSearchParams(window.location.search).get("palette");
    if (q === "punch" || q === "classic") window.localStorage.setItem(STORAGE_KEY, q);
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "punch") return true;
    if (stored === "classic") return false;
  } catch {
    /* private mode: fall back to the default */
  }
  return PUNCH_DEFAULT;
}

/** Whether Punch was on when the page loaded. Never changes mid-session. */
export const PUNCH_AT_LOAD: boolean = readPalette();

/** Classic art colour (any case) → Punch colour. */
const ART_SWAP: [RegExp, string][] = [
  [/#d72229/gi, PUNCH.red],
  [/#0072b2/gi, PUNCH.blue],
  [/#e79024/gi, PUNCH.orange],
];

/** Recolour classic SVG art to Punch. Returns the input unchanged when off. */
export function punchSvg(raw: string, on: boolean = PUNCH_AT_LOAD): string {
  if (!on) return raw;
  let out = raw;
  for (const [from, to] of ART_SWAP) out = out.replace(from, to);
  return out;
}

/** "#RRGGBB" → [r, g, b]. */
export function hexRgb(hex: string): number[] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** Call once at boot, before first paint, next to initSkin. */
export function initPalette(): void {
  if (typeof document === "undefined") return;
  if (PUNCH_AT_LOAD) document.documentElement.setAttribute("data-palette", "punch");
}
