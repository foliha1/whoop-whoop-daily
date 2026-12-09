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
  it("is short: a headline, one line and the three level chips", async () => {
    mount();
    const dialog = await screen.findByRole("dialog", { name: LEVELS_NOTE_HEADLINE });
    const text = dialog.textContent ?? "";
    expect(text).toContain("three levels");
    expect(text).toContain("Relaxed");
    expect(text).toContain("Intense");
    expect(within(dialog).queryAllByRole("heading", { level: 3 })).toHaveLength(0);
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
