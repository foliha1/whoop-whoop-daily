import { describe, expect, it } from "vitest";
import { badgesEarnedOn, unlockPreview, isTierBadge, isMajorBadge } from "@/lib/newBadges";
import { formatDailyShare } from "@/lib/daily";

const row = (n: number, date: string, clean = false) => ({
  puzzle_number: n,
  puzzle_date: date,
  rounds_solved: clean ? 3 : 2,
  total_misses: clean ? 0 : 2,
  peek_used: false,
});

const days = (count: number, last: string) => {
  const end = Date.parse(`${last}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    row(100 + i, new Date(end - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10)),
  );
};

describe("badgesEarnedOn", () => {
  it("finds a streak badge reached today", () => {
    expect(badgesEarnedOn("2026-12-10", days(30, "2026-12-10"))).toEqual(["streak-30"]);
  });

  it("ignores badges reached on earlier days", () => {
    expect(badgesEarnedOn("2026-12-10", days(31, "2026-12-10"))).toEqual([]);
  });

  it("puts streaks first, then skill, then tiers", () => {
    const rows = days(7, "2026-12-10");
    rows[6] = row(rows[6].puzzle_number, "2026-12-10", true);
    const keys = badgesEarnedOn("2026-12-10", rows, [{ key: "great_eye", earnedOn: "2026-12-10" }]);
    expect(keys).toEqual(["streak-7", "clean-1", "perfect-day", "great_eye"]);
    expect(isTierBadge("great_eye")).toBe(true);
    expect(isTierBadge("streak-7")).toBe(false);
  });
});

describe("major milestones", () => {
  it("counts 30+ day streaks and the top two tiers", () => {
    for (const k of ["streak-30", "streak-50", "streak-100", "streak-200", "streak-365", "xray_vision", "legend"]) expect(isMajorBadge(k)).toBe(true);
    for (const k of ["streak-3", "streak-7", "streak-14", "perfect-day", "clean-25", "no-peek", "rookie", "great_eye", "match_maker"]) expect(isMajorBadge(k)).toBe(false);
  });

  it("plays the major last", () => {
    expect(unlockPreview("?unlock=streak-30,perfect-day,streak-7")).toEqual(["streak-7", "perfect-day", "streak-30"]);
    const rows = days(30, "2026-12-10");
    rows[29] = row(rows[29].puzzle_number, "2026-12-10", true);
    expect(badgesEarnedOn("2026-12-10", rows, [{ key: "xray_vision", earnedOn: "2026-12-10" }]))
      .toEqual(["clean-1", "perfect-day", "streak-30", "xray_vision"]);
  });
});

describe("unlockPreview", () => {
  it("reads known keys only", () => {
    expect(unlockPreview("?unlock=perfect-day,nope,streak-30")).toEqual(["perfect-day", "streak-30"]);
    expect(unlockPreview("?unlock=nope")).toBeNull();
    expect(unlockPreview("")).toBeNull();
  });
});

describe("share text", () => {
  it("adds one badge line under the score", () => {
    const text = formatDailyShare(
      {
        seed: "whoop-2026-12-10", puzzleNumber: 122, attributes: ["SHAPE", "COLOR", "NUMBER"], elapsedMs: 1,
        roundsSolved: 3, totalMisses: 0, roundEvents: [["SOLVE"], ["SOLVE"], ["SOLVE"]], peekUsed: false,
        peekRound: null, failed: false, completedAt: "",
      } as never,
      30, null, ["30-Day Streak"],
    );
    expect(text.split("\n")[3]).toBe("🏅 New badge: 30-Day Streak");
  });
});
