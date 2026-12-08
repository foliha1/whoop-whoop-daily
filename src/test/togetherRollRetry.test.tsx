import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/sounds", async (orig) => ({
  ...(await orig<typeof import("@/lib/sounds")>()),
  startTheme: vi.fn(),
  stopTheme: vi.fn(),
}));

import MultiplayerGameView from "@/components/MultiplayerGameView";
import { initialState } from "@/hooks/useGameState";
import { toPublicState } from "@/lib/publicState";

if (typeof globalThis.DOMRect === "undefined") {
  (globalThis as Record<string, unknown>).DOMRect = class {
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {}
    get top() { return this.y; } get left() { return this.x; }
    get right() { return this.x + this.width; } get bottom() { return this.y + this.height; }
  };
}

describe("Together centre roll retry", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("accepts another tap when no roll commit arrives", () => {
    const seatMap = [
      { seat: 0, pid: "host", display_name: "HOST" },
      { seat: 1, pid: "joiner", display_name: "JOIN" },
    ];
    const base = toPublicState(initialState(9, { seatCount: 2 } as never), seatMap, 1, "g1");
    const card = base.grid.find((g) => g.card)?.card ?? ({ id: 1, shape: "circle", color: "red", number: 1 } as never);
    const publicState = {
      ...base,
      grid: base.grid.map(() => ({ occupied: true, card })),
      phase: "AWAITING_ROLL" as const,
      roller: 1,
      rolling: false,
      settleKind: null,
      selectedCards: [],
      matchedCards: [],
    };
    const onIntent = vi.fn();
    render(
      <MemoryRouter>
        <MultiplayerGameView
          publicState={publicState}
          mySeat={1}
          onIntent={onIntent}
          onLeave={() => {}}
          roomId="r1"
          visitorId="joiner"
          isHost={false}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId("roll-flick"));
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenLastCalledWith({ type: "REQUEST_ROLL" });

    fireEvent.click(screen.getByTestId("roll-flick"));
    expect(onIntent).toHaveBeenCalledTimes(1);

    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.click(screen.getByTestId("roll-flick"));
    expect(onIntent).toHaveBeenCalledTimes(2);
    expect(onIntent).toHaveBeenLastCalledWith({ type: "REQUEST_ROLL" });
  });
});
