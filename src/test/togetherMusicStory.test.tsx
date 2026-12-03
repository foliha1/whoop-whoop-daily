import { describe, expect, it, vi, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/DailyMatchGhost", () => ({ default: () => null }));
vi.mock("canvas-confetti", () => ({ default: Object.assign(() => Promise.resolve(), { create: () => Object.assign(() => Promise.resolve(), { reset: () => {} }), reset: () => {}, shapeFromPath: () => ({}) }) }));
vi.mock("@/lib/confettiShapes", () => ({ getBrandConfettiShapes: () => [] }));

const calls: string[] = [];
const startTheme = vi.fn((url?: string, fade?: unknown) => calls.push(`start ${url} ${JSON.stringify(fade ?? {})}`));
const stopTheme = vi.fn((fade?: unknown) => calls.push(`stop ${JSON.stringify(fade ?? {})}`));
const playStart = vi.fn(() => calls.push("playStart"));
const playFinale = vi.fn(() => calls.push("playFinale"));
vi.mock("@/lib/sounds", async (orig) => ({
  ...(await orig<typeof import("@/lib/sounds")>()),
  startTheme: (...a: Parameters<typeof startTheme>) => startTheme(...a),
  stopTheme: (...a: Parameters<typeof stopTheme>) => stopTheme(...a),
  playStart: () => playStart(),
  playFinale: () => playFinale(),
  playWin: () => calls.push("playWin"),
  playLose: () => calls.push("playLose"),
  playDeal: () => {},
}));

import MultiplayerGameView from "@/components/MultiplayerGameView";
import { initialState } from "@/hooks/useGameState";
import { toPublicState } from "@/lib/publicState";
import { GAMEPLAY_THEME_FILE } from "@/lib/sounds";
import { MUSIC_PLAY_IN_MS, MUSIC_RESULTS_IN_MS } from "@/lib/animationTiming";

if (typeof globalThis.DOMRect === "undefined") {
  (globalThis as Record<string, unknown>).DOMRect = class {
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {}
    get top() { return this.y; } get left() { return this.x; }
    get right() { return this.x + this.width; } get bottom() { return this.y + this.height; }
  };
}

afterEach(() => { vi.useRealTimers(); calls.length = 0; vi.clearAllMocks(); });

describe("Together music story", () => {
  it("lobby fades, start cue with the deal, play loop fades in, end cue, results fade in", () => {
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
    expect(calls).toContain('stop {"fadeOutMs":600}');
    expect(calls).toContain("playStart");
    expect(startTheme).not.toHaveBeenCalledWith(GAMEPLAY_THEME_FILE, expect.anything());
    act(() => { vi.advanceTimersByTime(MUSIC_PLAY_IN_MS); });
    expect(startTheme).toHaveBeenCalledWith(GAMEPLAY_THEME_FILE, { fadeInMs: 2000 });

    calls.length = 0;
    rerender(view({ ...idle, phase: "GAME_OVER", scores: [3, 1] } as never));
    // Seat 1 finished below the top score: the kind lose, not the win.
    expect(calls).toContain("playLose");
    expect(calls).not.toContain("playWin");
    expect(calls).toContain('stop {"fadeOutMs":1000}');
    act(() => { vi.advanceTimersByTime(MUSIC_RESULTS_IN_MS); });
    expect(calls.some((c) => c.startsWith("start ") && c.endsWith('{"fadeInMs":1000}'))).toBe(true);
    expect(playStart).toHaveBeenCalledTimes(1);
  });
});
