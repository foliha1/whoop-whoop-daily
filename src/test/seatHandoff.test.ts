import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSeatSnapshots, rememberSeat, takeSeat, SEAT_HANDOFF_WINDOW_MS } from "@/lib/seatHandoff";

const seatEl = () => {
  const el = document.createElement("div");
  el.textContent = "Maya";
  document.body.appendChild(el);
  el.getBoundingClientRect = () => ({ left: 10, top: 20, width: 160, height: 44, right: 170, bottom: 64, x: 10, y: 20, toJSON: () => ({}) }) as DOMRect;
  return el;
};

describe("lobby to game seat handoff", () => {
  afterEach(() => { clearSeatSnapshots(); vi.useRealTimers(); document.body.innerHTML = ""; });

  it("hands a seat that just left to the game, once", () => {
    rememberSeat("p2", seatEl());
    const snap = takeSeat("p2");
    expect(snap?.rect.width).toBe(160);
    expect(snap?.node.textContent).toBe("Maya");
    expect(takeSeat("p2")).toBeNull();
  });

  it("forgets a seat that left long ago (Back, leaving the room)", () => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValueOnce(SEAT_HANDOFF_WINDOW_MS + 1);
    rememberSeat("p2", seatEl());
    expect(takeSeat("p2")).toBeNull();
  });

  it("skips seats that are off the page", () => {
    rememberSeat("p3", document.createElement("div"));
    expect(takeSeat("p3")).toBeNull();
  });
});
