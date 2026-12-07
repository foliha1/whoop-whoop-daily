import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import LevelsAnnouncement, { LEVELS_NOTE_HEADLINE, LEVELS_NOTE_KEY } from "@/components/LevelsAnnouncement";
import { hasSeenAnnouncement } from "@/components/ReleaseAnnouncement";

afterEach(() => { localStorage.clear(); vi.useRealTimers(); });

const mount = (onClose = () => {}) => render(
  <MemoryRouter>
    <LevelsAnnouncement onClose={onClose} />
  </MemoryRouter>,
);

describe("levels announcement", () => {
  it("explains the Daily times, the Intense bonus and the three FELIXes", async () => {
    mount();
    const dialog = await screen.findByRole("dialog", { name: LEVELS_NOTE_HEADLINE });
    const text = dialog.textContent ?? "";
    expect(text).toContain("Relaxed 15s, Focused 10s, or Intense 5s");
    expect(text).toContain("Intense = Bonus +0.5 per round solved.");
    expect(text).toContain("Intense FELIX doesn't miss.");
    expect(within(dialog).getByRole("heading", { name: "Daily: How long do you need?" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Solo: Which FELIX are you up against?" })).toBeInTheDocument();
  });

  it("is remembered as seen once closed", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    mount(onClose);
    fireEvent.click(screen.getByRole("button", { name: "Let's Play" }));
    await act(async () => { vi.runAllTimers(); });
    expect(hasSeenAnnouncement(LEVELS_NOTE_KEY)).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
