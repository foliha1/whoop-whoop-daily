import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";

// The picker is behind a switch; these tests exercise it switched on.
vi.mock("@/lib/featureFlags", () => ({ SIGN_IN_ENABLED: true, STUDY_LEVELS_ENABLED: true }));

import DailyStartDialog from "@/components/DailyStartDialog";
import { STUDY_LEVELS, normalizeStudyLevel, studyMsFor } from "@/lib/studyLevels";

afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("Daily study levels", () => {
  it("offers Chill 15s, Focused 10s, Wired 5s, like Solo's FELIX moods", () => {
    expect(STUDY_LEVELS.map((l) => [l.key, l.name, l.ms, l.mood])).toEqual([
      ["study", "Chill", 15000, "chill"], ["look", "Focused", 10000, "focused"], ["blink", "Wired", 5000, "wired"],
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
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => { vi.runAllTimers(); });
    expect(start).toHaveBeenCalledWith("look");
  });

  it("starts with the level the player picked", () => {
    vi.useFakeTimers();
    const start = vi.fn();
    render(<DailyStartDialog puzzleNumber={5} onStart={start} />);
    fireEvent.click(screen.getByRole("radio", { name: /Wired/ }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => { vi.runAllTimers(); });
    expect(start).toHaveBeenCalledWith("blink");
  });

  it("remembers the last pick on this device", () => {
    vi.useFakeTimers();
    render(<DailyStartDialog puzzleNumber={5} onStart={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Chill/ }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => { vi.runAllTimers(); });
    cleanup();
    render(<DailyStartDialog puzzleNumber={6} onStart={vi.fn()} />);
    expect(screen.getByRole("radio", { name: /Chill/ }).getAttribute("aria-checked")).toBe("true");
  });
});
