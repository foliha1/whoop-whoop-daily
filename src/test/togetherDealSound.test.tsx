import { describe, expect, it, vi, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/DailyMatchGhost", () => ({ default: () => null }));

const playDeal = vi.fn();
vi.mock("@/lib/sounds", async (orig) => ({
  ...(await orig<typeof import("@/lib/sounds")>()),
  playDeal: (...a: unknown[]) => playDeal(...a),
}));

import MultiplayerGameView from "@/components/MultiplayerGameView";
import { initialState } from "@/hooks/useGameState";
import { toPublicState } from "@/lib/publicState";
import { DEAL_LAND_MS } from "@/lib/animationTiming";

if (typeof globalThis.DOMRect === "undefined") {
  (globalThis as Record<string, unknown>).DOMRect = class {
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {}
    get top() { return this.y; } get left() { return this.x; }
    get right() { return this.x + this.width; } get bottom() { return this.y + this.height; }
  };
}

afterEach(() => { vi.useRealTimers(); playDeal.mockReset(); });

describe("Together deal sound", () => {
  it("plays for the opening deal and again for the two cards dealt after a match", () => {
    vi.useFakeTimers();
    const seatMap = [
      { seat: 0, pid: "host", display_name: "HOST" },
      { seat: 1, pid: "joiner", display_name: "JOIN" },
    ];
    const base = toPublicState(initialState(9, { seatCount: 2 } as never), seatMap, 1, "g1");
    const card = base.grid.find((g) => g.card)?.card ?? ({ id: 1, shape: "circle", color: "red", number: 1 } as never);
    const grid = base.grid.map(() => ({ occupied: true, card }));
    const props = { mySeat: 1, onIntent: () => {}, onLeave: () => {}, roomId: "r1", visitorId: "joiner", isHost: false };
    const idle = { ...base, grid, phase: "AWAITING_ROLL" as const, settleKind: null, selectedCards: [], matchedCards: [] };
    const view = (ps: typeof idle) => <MemoryRouter><MultiplayerGameView {...props} publicState={ps} /></MemoryRouter>;

    const { rerender } = render(view(idle));
    act(() => { vi.advanceTimersByTime(DEAL_LAND_MS); });
    expect(playDeal).toHaveBeenCalledTimes(1);
    expect(playDeal.mock.calls[0][0]).toBe(9);

    // A match keeps both slots occupied while it settles...
    const settling = { ...idle, phase: "SETTLING" as const, settleKind: "MATCH" as const, matchedCards: [2, 5], settleEndsAt: Date.now() + 5000 };
    rerender(view(settling as never));
    act(() => { vi.advanceTimersByTime(DEAL_LAND_MS); });
    expect(playDeal).toHaveBeenCalledTimes(1);

    // ...and when the marks clear, the two replacement cards deal in with sound.
    rerender(view({ ...idle, grid: idle.grid.map((g) => ({ ...g })) }));
    act(() => { vi.advanceTimersByTime(DEAL_LAND_MS); });
    expect(playDeal).toHaveBeenCalledTimes(2);
    expect(playDeal.mock.calls[1][0]).toBe(2);
  });
});
