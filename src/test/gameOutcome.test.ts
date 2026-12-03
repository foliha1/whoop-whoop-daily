import { describe, expect, it, vi } from "vitest";

vi.mock("canvas-confetti", () => ({ default: Object.assign(() => {}, { create: () => Object.assign(() => {}, { reset: () => {} }) }) }));

import { gameOutcome } from "@/components/MultiplayerGameView";

describe("end-of-game cue", () => {
  it("wins on the top score, ties included", () => {
    expect(gameOutcome([5, 3], 0, false)).toBe("win");
    expect(gameOutcome([4, 4], 1, false)).toBe("win");
  });
  it("loses below the top score", () => {
    expect(gameOutcome([5, 3], 1, false)).toBe("lose");
  });
  it("stays neutral for an emptied table or no seat", () => {
    expect(gameOutcome([5, 3], 0, true)).toBe("neutral");
    expect(gameOutcome([5, 3], null, false)).toBe("neutral");
  });
});
