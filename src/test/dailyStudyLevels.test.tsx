import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";

// The picker is behind a switch; these tests exercise it switched on.
vi.mock("@/lib/featureFlags", () => ({ SIGN_IN_ENABLED: true, STUDY_LEVELS_ENABLED: true }));

import DailyStartDialog from "@/components/DailyStartDialog";
import { STUDY_LEVELS, normalizeStudyLevel, studyMsFor } from "@/lib/studyLevels";

afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("Daily study levels", () => {
  it("offers Relaxed 15s, Focused 10s, Intense 5s, like Solo's FELIX moods", () => {
    expect(STUDY_LEVELS.map((l) => [l.key, l.name, l.ms, l.mood])).toEqual([
      ["study", "Relaxed", 15000, "relaxed"], ["look", "Focused", 10000, "focused"], ["blink", "Intense", 5000, "intense"],
    ]);
  });

  it("still reads a saved Glance result from the first trial", () => {
    expect(normalizeStudyLevel("glance")).toBe("glance");
    expect(studyMsFor("glance")).toBe(6000);
  });

  it("counts missing or unknown levels as Look", () => {
    expect(normalizeStudyLevel(undefined)).toBe("look");
    expect(normalizeStudyLevel("forever")).toBe("look");
    expect(studyMsFor(null)).toBe(10000);
  });

  it("preselects Focused (Look) so an untouched Start plays like today", () => {
    vi.useFakeTimers();
    const start = vi.fn();
    render(<DailyStartDialog puzzleNumber={5} onStart={start} />);
    expect(screen.getByRole("radio", { name: /Focused/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByTestId("daily-start"));
    act(() => { vi.runAllTimers(); });
    expect(start).toHaveBeenCalledWith("look");
  });

  it("starts with the level the player picked", () => {
    vi.useFakeTimers();
    const start = vi.fn();
    render(<DailyStartDialog puzzleNumber={5} onStart={start} />);
    fireEvent.click(screen.getByRole("radio", { name: /Intense/ }));
    fireEvent.click(screen.getByTestId("daily-start"));
    act(() => { vi.runAllTimers(); });
    expect(start).toHaveBeenCalledWith("blink");
  });

  it("remembers the last pick on this device", () => {
    vi.useFakeTimers();
    render(<DailyStartDialog puzzleNumber={5} onStart={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Relaxed/ }));
    fireEvent.click(screen.getByTestId("daily-start"));
    act(() => { vi.runAllTimers(); });
    cleanup();
    render(<DailyStartDialog puzzleNumber={6} onStart={vi.fn()} />);
    expect(screen.getByRole("radio", { name: /Relaxed/ }).getAttribute("aria-checked")).toBe("true");
  });

  it("shows the Intense bonus on its row and the picked time on Start", () => {
    render(<DailyStartDialog puzzleNumber={5} onStart={vi.fn()} />);
    expect(screen.getByTestId("daily-bonus-tag").textContent).toBe("+0.5 / round");
    expect(screen.getByTestId("daily-start").textContent).toBe("Start (you have 10s)");
    fireEvent.click(screen.getByRole("radio", { name: /Intense/ }));
    expect(screen.getByTestId("daily-start").textContent).toBe("Start (you have 5s)");
  });
});
