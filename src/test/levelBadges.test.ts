import { describe, expect, it } from "vitest";
import { dailyLevelBadgesFrom, soloBadgesEarnedBy, soloLevelBadgesFrom } from "@/lib/levelBadges";
import { dailyLevelCounts, soloLevelCounts } from "@/lib/levelCounts";
import { badgeCriteria, badgeName } from "@/lib/badgeCatalog";
import { badgeArt } from "@/lib/whoopTiers";
import { badgesEarnedOn } from "@/lib/newBadges";
import type { MatchHistory, MatchRecord } from "@/lib/playerStats";

const row = (n: number, level: string | undefined, solved = 3, misses = 0) => ({
  puzzle_number: n, puzzle_date: `2026-12-${String(n).padStart(2, "0")}`, rounds_solved: solved,
  total_misses: misses, peek_used: false, round_events: [], elapsed_ms: 1, created_at: "",
  ...(level === undefined ? {} : { study_level: level }),
});
const game = (id: string, level: MatchRecord["level"], won: boolean, at: number): MatchRecord =>
  ({ id, mode: "solo", won, correct: 1, wrong: 0, victoryMs: null, level, at });

describe("daily level badges", () => {
  it("awards Intense Clean Run only for a clean game on Intense", () => {
    expect(dailyLevelBadgesFrom([row(1, "blink", 3, 1), row(2, "look")])).toEqual([]);
    expect(dailyLevelBadgesFrom([row(1, "look"), row(3, "blink")])).toEqual([{ key: "intense-clean", earnedOn: "2026-12-03" }]);
  });
  it("awards All Three Levels on the day the third level is played", () => {
    const rows = [row(1, "study", 1, 4), row(2, "study"), row(4, "look", 0, 9), row(6, "blink", 2, 3)];
    expect(dailyLevelBadgesFrom(rows)).toEqual([{ key: "all-levels", earnedOn: "2026-12-06" }]);
  });
  it("earns nothing when the server does not send levels", () => {
    expect(dailyLevelBadgesFrom([row(1, undefined), row(2, undefined)])).toEqual([]);
  });
  it("joins the unlock moment on the day it is earned", () => {
    expect(badgesEarnedOn("2026-12-03", [row(1, "look", 1, 2), row(3, "blink", 3, 0)])).toContain("intense-clean");
  });
  it("has names, rules and art", () => {
    for (const key of ["intense-clean", "all-levels", "felix-relaxed", "felix-focused", "felix-intense", "felix-all", "felix-2026"]) {
      expect(badgeName(key)).not.toBe(key);
      expect(badgeCriteria(key)).not.toBe("Earned through Daily play.");
      expect(badgeArt(key)).not.toBeNull();
    }
  });
});

describe("solo level badges", () => {
  it("beats each FELIX once and earns the hat trick with the third", () => {
    const history: MatchHistory = { tables: [], games: [
      game("a", "hard", false, 1), game("b", "easy", true, 2), game("c", "easy", true, 3),
      game("d", "hard", true, 4), game("e", "normal", true, 5), game("f", undefined, true, 6),
    ] };
    expect(soloLevelBadgesFrom(history).map((b) => b.key)).toEqual(["felix-relaxed", "felix-focused", "felix-intense", "felix-all"]);
    expect(soloBadgesEarnedBy(history, "e")).toEqual(["felix-focused", "felix-all"]);
    expect(soloBadgesEarnedBy(history, "c")).toEqual([]);
  });
});

describe("Beat FELIX in 2026 (limited)", () => {
  const dec = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
  it("needs an Intense win from 26 to 31 Dec 2026", () => {
    const before: MatchHistory = { tables: [], games: [game("a", "hard", true, dec(25, 23))] };
    expect(soloLevelBadgesFrom(before).map((b) => b.key)).not.toContain("felix-2026");
    const relaxed: MatchHistory = { tables: [], games: [game("a", "easy", true, dec(27))] };
    expect(soloLevelBadgesFrom(relaxed).map((b) => b.key)).not.toContain("felix-2026");
    const after: MatchHistory = { tables: [], games: [game("a", "hard", true, new Date(2027, 0, 1, 0, 1).getTime())] };
    expect(soloLevelBadgesFrom(after).map((b) => b.key)).not.toContain("felix-2026");
  });
  it("is earned by the first Intense win in the window", () => {
    const history: MatchHistory = { tables: [], games: [game("a", "hard", true, dec(20)), game("b", "hard", true, dec(31, 23))] };
    expect(soloBadgesEarnedBy(history, "b")).toEqual(["felix-2026"]);
    expect(soloBadgesEarnedBy(history, "a")).toEqual(["felix-intense"]);
  });
});

describe("level counts", () => {
  it("counts Dailies per level, adding a run the read missed", () => {
    expect(dailyLevelCounts([row(1, "study"), row(2, "blink"), row(2, "look"), row(3, "look")], { puzzleNumber: 4, level: "blink" }))
      .toEqual({ relaxed: 1, focused: 1, intense: 2 });
  });
  it("is unknown when the server does not send levels", () => {
    expect(dailyLevelCounts([row(1, undefined)])).toBeNull();
    expect(dailyLevelCounts([], null)).toEqual({ relaxed: 0, focused: 0, intense: 0 });
  });
  it("counts Solo games per FELIX", () => {
    const history: MatchHistory = { tables: [], games: [game("a", "hard", false, 1), game("b", "hard", true, 2), game("c", "easy", true, 3), game("d", undefined, true, 4)] };
    expect(soloLevelCounts(history)).toEqual({ relaxed: 1, focused: 0, intense: 2 });
  });
});
