import { BADGE_URLS } from "@/lib/assetUrls";
import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WhoopPointsChange from "@/components/WhoopPointsChange";
import { RAW } from "@/lib/tokens";
import { clearBadgeImageCache } from "@/lib/badgeImages";
import type { WhoopPoints } from "@/lib/whoopPoints";

class MockImage {
  static instances: MockImage[] = [];
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  complete = false;
  naturalWidth = 0;
  src = "";

  constructor() {
    MockImage.instances.push(this);
  }
}

const points: WhoopPoints = {
  total: 21,
  tier: "rookie",
  todayPoints: 2,
  totalBeforeToday: 19,
  pointsToNextTier: 4,
  nextTierThreshold: 25,
  peakTotal: 21,
  highestTierEver: "rookie",
  badges: [{ key: "rookie", earnedOn: "2026-09-22" }],
  daysAway: 0,
  decayApplied: 0,
  gamesPlayed: 5,
};

describe("Daily results score panel", () => {
  beforeEach(() => {
    MockImage.instances = [];
    clearBadgeImageCache();
    vi.stubGlobal("Image", MockImage);
  });

  it("shows Rookie artwork only after it loads and provides a Your Stats link", async () => {
    render(
      <MemoryRouter>
        <WhoopPointsChange points={points} mobile />
      </MemoryRouter>
    );

    expect(screen.getByTestId("result-tier-tile")).toHaveTextContent("Rookie");
    expect(screen.queryByTestId("result-tier-badge")).toBeNull();
    expect(MockImage.instances[0]?.src).toBe(BADGE_URLS.rookie);

    act(() => MockImage.instances[0]?.onload?.());
    expect(await screen.findByTestId("result-tier-badge")).toHaveAttribute("alt", "Rookie badge");
    expect(screen.getByRole("link", { name: "Your Stats" })).toHaveAttribute("href", "/you");
    expect(screen.queryByRole("link", { name: "Groups" })).not.toBeInTheDocument();
    expect(screen.getByTestId("result-points-today")).toHaveTextContent("+2today");
    expect(screen.getByTestId("result-points-total")).toHaveTextContent("21total");
    expect(screen.queryByText("Your tier", { exact: false })).toBeNull();
    expect(screen.queryByText("Total score", { exact: false })).toBeNull();
  });

  it("gives Share the panel's only button, with Leaderboard and Your Stats as quiet links under it", () => {
    render(
      <MemoryRouter>
        <WhoopPointsChange
          points={points}
          mobile
          shareAction={<button type="button">Share</button>}
        />
      </MemoryRouter>,
    );

    const actions = screen.getByTestId("result-score-actions");
    expect(within(actions).getByRole("button", { name: "Share" })).toBeInTheDocument();
    expect(within(actions).queryByRole("link")).toBeNull();
    const quiet = screen.getByTestId("result-quiet-links");
    expect(within(quiet).getByRole("link", { name: "Your Stats" })).toHaveAttribute("href", "/you");
  });

  it("gives Share the whole action row when Your Stats is unavailable", () => {
    render(
      <MemoryRouter>
        <WhoopPointsChange
          points={points}
          mobile
          showStatsLink={false}
          shareAction={<button type="button">Share</button>}
        />
      </MemoryRouter>,
    );

    const actions = screen.getByTestId("result-score-actions");
    expect(within(actions).queryByRole("link", { name: "Your Stats" })).not.toBeInTheDocument();
    expect(within(actions).getByRole("button", { name: "Share" })).toBeInTheDocument();
    expect(actions).toHaveStyle({ gridTemplateColumns: "minmax(0, 1fr)" });
  });

  it("keeps the tier tile complete without mapped art", () => {
    render(
      <MemoryRouter>
        <WhoopPointsChange
          points={{ ...points, tier: "unknown" as WhoopPoints["tier"] }}
          mobile
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId("result-tier-tile")).toBeInTheDocument();
    expect(screen.queryByTestId("result-tier-badge")).toBeNull();
    expect(MockImage.instances).toHaveLength(0);
  });

  it("can defer its entrance to the surrounding results slot", () => {
    render(
      <MemoryRouter>
        <WhoopPointsChange points={points} mobile animate={false} />
      </MemoryRouter>
    );

    expect(screen.getByTestId("result-points")).not.toHaveClass("daily-intro");
  });

  // Night mode paints the inner score tiles on a #231f20 surface, so warm
  // black there is invisible — the bug this pins down.
  it("never paints the today score in warm black when a tier is crossed", () => {
    render(
      <MemoryRouter>
        <WhoopPointsChange points={points} mobile tierUp />
      </MemoryRouter>
    );

    const today = screen.getByTestId("result-points-today");
    const number = within(today).getByText("+2");
    const caption = within(today).getByText("today");

    expect(number).not.toHaveStyle({ color: RAW.warmBlack });
    expect(caption).not.toHaveStyle({ color: RAW.warmBlack });

    // The orange banner around them keeps its warm-black lettering.
    expect(screen.getByTestId("result-tier-up")).toHaveStyle({ color: RAW.warmBlack });
    expect(screen.getByTestId("result-points")).toHaveAttribute("data-tier-up", "1");
  });
});