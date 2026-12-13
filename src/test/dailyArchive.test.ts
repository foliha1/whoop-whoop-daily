import { describe, expect, it } from "vitest";
import { formatDailyShare, getDailyNumber, resolveDailyContext, type DailyResult } from "@/lib/daily";
import { archiveNumberFromPath, archivePuzzleDate, isArchivePlayable } from "@/lib/dailyArchive";

const now = new Date(2026, 11, 12, 15); // Daily #124
const today = getDailyNumber(now);

describe("Daily Archive", () => {
  it("plays only past puzzles, never today or the future", () => {
    expect(isArchivePlayable(1, now)).toBe(true);
    expect(isArchivePlayable(today - 1, now)).toBe(true);
    expect(isArchivePlayable(today, now)).toBe(false);
    expect(isArchivePlayable(today + 1, now)).toBe(false);
    expect(isArchivePlayable(0, now)).toBe(false);
    expect(archiveNumberFromPath(`/daily/archive/${today}`, now)).toBeNull();
    expect(archiveNumberFromPath("/daily/archive/5", now)).toBe(5);
  });

  it("maps puzzle numbers to their own dates", () => {
    expect(getDailyNumber(archivePuzzleDate(1))).toBe(1);
    expect(getDailyNumber(archivePuzzleDate(100))).toBe(100);
  });

  it("resolves an archive path to that day's seed and marks it archive", () => {
    const ctx = resolveDailyContext("", now, "/daily/archive/100");
    expect(ctx.archive).toBe(true);
    expect(ctx.puzzleNumber).toBe(100);
    expect(ctx.seed).toBe("whoop-2026-11-18");
    expect(ctx.debug).toBe(false);
  });

  it("ignores today's number in the archive path", () => {
    const ctx = resolveDailyContext("", now, `/daily/archive/${today}`);
    expect(ctx.archive).toBe(false);
    expect(ctx.puzzleNumber).toBe(today);
  });

  it("marks archive share text", () => {
    const r = {
      seed: "whoop-2026-11-18", puzzleNumber: 100, attributes: ["SHAPE", "COLOR", "NUMBER"],
      elapsedMs: 1, roundsSolved: 3, totalMisses: 0, roundEvents: [["SOLVE"], ["SOLVE"], ["SOLVE"]],
      peekUsed: false, peekRound: null, failed: false, completedAt: "", archive: true,
    } as DailyResult;
    expect(formatDailyShare(r, 9, 50, [], true).split("\n")[0]).toBe("Whoop! Whoop! #100 (Archive)");
    expect(formatDailyShare(r, 9, 50, [], true)).not.toContain("streak");
  });
});
