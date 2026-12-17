// Punch palette (17 Dec 2026, Felix): the brand red and blue went brighter;
// orange stayed classic. Labels must stay readable: cream on red and blue at 4.5:1,
// warm black on orange at 4.5:1, large orange stats at 3:1 on cream.

import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { RAW } from "@/lib/tokens";

describe("Punch palette", () => {
  it("uses the Punch brand tones", () => {
    expect([RAW.red, RAW.blue, RAW.orange].map((c) => c.toUpperCase())).toEqual(["#D91438", "#006ECF", "#E79024"]);
  });

  it("keeps button labels readable", () => {
    expect(contrastRatio(RAW.cream, RAW.red)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(RAW.cream, RAW.blue)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(RAW.warmBlack, RAW.orange)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(RAW.cream, RAW.orangeStat)).toBeGreaterThanOrEqual(3);
  });
});
