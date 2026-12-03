// Holiday Snow: the yearly local-time season, the switch, the ?skin=snow
// preview, and that the skin keeps the brand palette while adding the snowy back.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSnowSkin, setSnowSkinEnabled, snowDay, snowSeason, snowSeasonOpen } from "@/lib/snowSkin";

describe("snowSeasonOpen", () => {
  it("opens on 1 Dec and runs through 1 Jan, local time", () => {
    expect(snowSeasonOpen(new Date(2026, 10, 30, 23, 59, 59))).toBe(false);
    expect(snowSeasonOpen(new Date(2026, 11, 1, 0, 0, 0))).toBe(true);
    expect(snowSeasonOpen(new Date(2026, 11, 25, 12))).toBe(true);
    expect(snowSeasonOpen(new Date(2027, 0, 1, 23, 59, 59))).toBe(true);
    expect(snowSeasonOpen(new Date(2027, 0, 2, 0, 0, 0))).toBe(false);
  });

  it("comes back every year, named for its December", () => {
    expect(snowSeason(new Date(2027, 11, 10))).toBe(2027);
    expect(snowSeason(new Date(2028, 0, 1))).toBe(2027);
    expect(snowSeason(new Date(2027, 6, 1))).toBeNull();
  });
});

describe("snowDay", () => {
  it("marks Christmas Eve, Christmas Day and New Year's Day, local time", () => {
    expect(snowDay(new Date(2026, 11, 23, 23, 59))).toBeNull();
    expect(snowDay(new Date(2026, 11, 24, 0, 0))).toBe("eve");
    expect(snowDay(new Date(2026, 11, 25, 12))).toBe("xmas");
    expect(snowDay(new Date(2026, 11, 31, 23, 59, 59))).toBeNull();
    expect(snowDay(new Date(2027, 0, 1, 0, 0))).toBe("newyear");
    expect(snowDay(new Date(2027, 0, 2, 0, 0))).toBeNull();
  });
});

describe("getSnowSkin", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    setSnowSkinEnabled(true);
  });

  it("follows the switch in season and saves the choice for that season", () => {
    vi.setSystemTime(new Date(2026, 11, 10, 12));
    setSnowSkinEnabled(true);
    expect(getSnowSkin()).toBe(true);
    setSnowSkinEnabled(false);
    expect(getSnowSkin()).toBe(false);
    expect(window.localStorage.getItem("ww-skin-snow")).toBe("2026:off");
  });

  it("is always off outside the season", () => {
    vi.setSystemTime(new Date(2027, 0, 2, 12));
    setSnowSkinEnabled(true);
    expect(getSnowSkin()).toBe(false);
  });
});

describe("with the skin on at load", () => {
  beforeEach(() => {
    vi.resetModules();
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/?skin=snow");
  });
  afterEach(() => {
    window.history.replaceState(null, "", "/");
    window.sessionStorage.clear();
    vi.resetModules();
  });

  it("?skin=snow previews it any day, and ?skin=off clears it", async () => {
    const on = await import("@/lib/snowSkin");
    expect(on.SNOW_AT_LOAD).toBe(true);
    vi.resetModules();
    window.history.replaceState(null, "", "/?skin=off");
    const season = on.snowSeason();
    if (season !== null) window.localStorage.setItem("ww-skin-snow", `${season}:off`);
    const off = await import("@/lib/snowSkin");
    // Switched off (or out of season), and no preview left.
    expect(off.SNOW_AT_LOAD).toBe(false);
  });

  it("keeps the brand palette exactly as it is", async () => {
    const { RAW } = await import("@/lib/tokens");
    expect(RAW.red).toBe("#d72229");
    expect(RAW.blue).toBe("#0072B2");
    expect(RAW.orange).toBe("#E79024");
  });

  it("leaves card faces alone and gives the back a snow cap", async () => {
    const { skinArt, colorWord } = await import("@/lib/skin");
    const { cardArt, CARD_BACK_URL } = await import("@/lib/assetUrls");
    const face = cardArt("2-circle-blue");
    expect(skinArt(face)).toBe(face);
    const back = decodeURIComponent(skinArt(CARD_BACK_URL).split(",").slice(1).join(","));
    expect(back.toLowerCase()).toContain("#0072b2");
    expect(back).toContain('fill="#ffffff"');
    expect(back.trim().endsWith("</svg>")).toBe(true);
    expect(colorWord("yellow")).toBe("orange");
  });

  it("varies the back's snow cap by board position, steady across renders", async () => {
    const { skinArt, snowCapIndex } = await import("@/lib/skin");
    const { CARD_BACK_URL } = await import("@/lib/assetUrls");
    const backs = Array.from({ length: 12 }, (_, slot) => skinArt(CARD_BACK_URL, slot));
    // Six shapes, each used twice in a 12-card board.
    expect(new Set(backs).size).toBe(6);
    // Same slot, same picture, every time.
    expect(skinArt(CARD_BACK_URL, 7)).toBe(backs[7]);
    expect(skinArt(CARD_BACK_URL, 19)).toBe(backs[7]);
    // No slot keeps the original cap.
    expect(skinArt(CARD_BACK_URL)).toBe(backs[0]);
    // Beside or above never match on 3- or 4-wide boards, and no row repeats.
    for (const cols of [3, 4]) {
      for (let i = 0; i < 24; i++) {
        const near = [i + cols];
        if (i % cols < cols - 1) near.push(i + 1);
        for (const j of near) expect(snowCapIndex(j), `${cols} wide, ${i}/${j}`).not.toBe(snowCapIndex(i));
      }
      for (let row = 0; row < 24; row += cols) {
        const shapes = Array.from({ length: cols }, (_, c) => snowCapIndex(row + c));
        expect(new Set(shapes).size).toBe(cols);
      }
    }
  });

  it("leaves unknown art alone", async () => {
    const { skinArt } = await import("@/lib/skin");
    expect(skinArt("/not-a-card.svg")).toBe("/not-a-card.svg");
  });
});
