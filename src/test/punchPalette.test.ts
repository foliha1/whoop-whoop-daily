// Punch palette preview (src/lib/palette.ts): off by default and byte-identical
// to classic; ?palette=punch (saved per device) brightens red/blue/orange in
// RAW, the card art and <html data-palette>, while keeping button text readable.

import { afterEach, describe, expect, it, vi } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { CARD_BACK_URL } from "@/lib/assetUrls";

async function load(stored: "punch" | "classic" | null) {
  window.localStorage.clear();
  if (stored) window.localStorage.setItem("ww-palette", stored);
  vi.resetModules();
  const tokens = await import("@/lib/tokens");
  const palette = await import("@/lib/palette");
  const skin = await import("@/lib/skin");
  return { ...tokens, ...palette, skin };
}

describe("Punch palette", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-palette");
  });

  it("stays classic when nobody turned it on", async () => {
    const { RAW, PUNCH_AT_LOAD, skin } = await load(null);
    expect(PUNCH_AT_LOAD).toBe(false);
    expect([RAW.red, RAW.blue, RAW.orange]).toEqual(["#d72229", "#0072B2", "#E79024"]);
    expect(skin.skinArt(CARD_BACK_URL, 0, true)).toBe(CARD_BACK_URL);
  });

  it("swaps the brand tones and the card art when on", async () => {
    const { RAW, PUNCH, PUNCH_AT_LOAD, initPalette, skin } = await load("punch");
    expect(PUNCH_AT_LOAD).toBe(true);
    expect([RAW.red, RAW.blue, RAW.orange]).toEqual([PUNCH.red, PUNCH.blue, PUNCH.orange]);
    const back = skin.skinArt(CARD_BACK_URL, 0, true);
    expect(back.startsWith("data:image/svg+xml")).toBe(true);
    const svg = decodeURIComponent(back).toLowerCase();
    expect(svg).toContain(PUNCH.blue.toLowerCase());
    expect(svg).not.toContain("#0072b2");
    initPalette();
    expect(document.documentElement.getAttribute("data-palette")).toBe("punch");
  });

  it("keeps cream text at 4.5:1 on red and blue, warm black on orange", async () => {
    const { PUNCH, RAW } = await load("punch");
    expect(contrastRatio(RAW.cream, PUNCH.red)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(RAW.cream, PUNCH.blue)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(RAW.warmBlack, PUNCH.orange)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(RAW.cream, PUNCH.orangeStat)).toBeGreaterThanOrEqual(3);
  });
});
