import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/account", () => ({
  getSessionUserId: () => "u1",
  onAccountChange: () => () => {},
}));
vi.mock("@/lib/dailyEvents", () => ({ trackDaily: vi.fn() }));

import ClassicResultScreen from "@/components/ClassicResultScreen";
import { shownScore, soloHeadline } from "@/lib/soloResult";

const solo = (mine: number, felix: number) => (
  <MemoryRouter><ClassicResultScreen
    entries={[{ seat: 0, name: "YOU", score: mine }, { seat: 1, name: "FELIX", score: felix }]}
    target={12}
    canRematch
    onPlayAgain={() => {}}
    onDone={() => {}}
    mySeat={0}
    soloLevel="normal"
  /></MemoryRouter>
);

describe("Solo result headline and score", () => {
  it("picks the headline from the outcome", () => {
    expect(soloHeadline(12, 4)).toBe("Great Game!");
    expect(soloHeadline(0, 13)).toBe("FELIX Wins!");
    expect(soloHeadline(6, 6)).toBe("It's a Tie!");
  });

  it("says FELIX Wins! on a loss and never shows 13/12", async () => {
    render(solo(0, 13));
    expect(await screen.findByRole("heading", { name: "FELIX Wins!" })).toBeInTheDocument();
    expect(screen.queryByText("13/12")).toBeNull();
    expect(screen.getByText("12/12")).toBeInTheDocument();
  });

  it("keeps Great Game! on a win", async () => {
    render(solo(13, 5));
    expect(await screen.findByRole("heading", { name: "Great Game!" })).toBeInTheDocument();
  });

  it("caps the shown score at the target", () => {
    expect(shownScore(13, 12)).toBe(12);
    expect(shownScore(7, 12)).toBe(7);
  });
});
