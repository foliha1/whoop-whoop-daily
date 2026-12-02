// Holiday Snow decorations: nothing renders with the skin off; with it on,
// the snowfall and the Home drift show, and both leave during play.

import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// jsdom has no canvas; the snowfall only needs a context-shaped object.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];

afterEach(() => {
  window.history.replaceState(null, "", "/");
  window.sessionStorage.clear();
  vi.resetModules();
});

async function mount(on: boolean, path = "/") {
  // ?skin=snow is the preview switch; without it the test setup pins it off.
  window.sessionStorage.clear();
  window.history.replaceState(null, "", on ? "/?skin=snow" : "/?skin=off");
  vi.resetModules();
  const { default: SnowFall } = await import("@/components/SnowFall");
  const ghost = await import("@/components/SpookGhost");
  render(
    <MemoryRouter initialEntries={[path]}>
      <SnowFall />
    </MemoryRouter>,
  );
  return ghost;
}

describe("SnowFall", () => {
  it("renders nothing with the skin off", async () => {
    await mount(false);
    expect(screen.queryByTestId("snow-fall")).toBeNull();
    expect(screen.queryByTestId("snow-drift")).toBeNull();
  });

  it("shows snow and the Home drift with the skin on", async () => {
    await mount(true);
    expect(screen.getByTestId("snow-fall")).toBeInTheDocument();
    expect(screen.getByTestId("snow-drift")).toBeInTheDocument();
  });

  it("keeps the drift to Home", async () => {
    await mount(true, "/about");
    expect(screen.getByTestId("snow-fall")).toBeInTheDocument();
    expect(screen.queryByTestId("snow-drift")).toBeNull();
  });

  it("fades out during play", async () => {
    vi.useFakeTimers();
    try {
      const ghost = await mount(true);
      act(() => ghost.setSpookGhostPaused(true));
      expect(screen.getByTestId("snow-fall").style.opacity).toBe("0");
      act(() => vi.advanceTimersByTime(600));
      expect(screen.queryByTestId("snow-fall")).toBeNull();
      act(() => ghost.setSpookGhostPaused(false));
      expect(screen.getByTestId("snow-fall")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("New Year's Day", () => {
  it("is confetti only: no drift and no snow cap on the card back", async () => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/?skin=snow&snowday=newyear");
    vi.resetModules();
    const { default: SnowFall } = await import("@/components/SnowFall");
    const { skinArt } = await import("@/lib/skin");
    const { CARD_BACK_URL } = await import("@/lib/assetUrls");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SnowFall />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("snow-fall")).toBeInTheDocument();
    expect(screen.queryByTestId("snow-drift")).toBeNull();
    expect(document.documentElement.getAttribute("data-snow-day")).toBe("newyear");
    expect(skinArt(CARD_BACK_URL)).toBe(CARD_BACK_URL);
  });
});
