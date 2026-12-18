// ============================================================================
// Level badges (Felix, 14 Dec 2026): badges for the three difficulty levels.
//
// Daily (worked out from the identity-scoped get_daily_results history, like
// skill badges, so they follow a signed-in player across devices):
// - Intense Clean Run: all 3 rounds solved with zero misses on Intense.
// - All Three Levels: a Daily played on Relaxed, Focused and Intense.
//   Needs study_level in get_daily_results (migration 0070). Rows without it
//   earn nothing here, so an older server never invents a level.
//
// Solo (worked out from the match history kept on this device; the server does
// not store which FELIX was played):
// - Beat Relaxed / Focused / Intense FELIX: win a Solo game against that mood.
// - FELIX Hat Trick: beat all three.
// ============================================================================

import type { EarnedBadge } from "@/lib/whoopPoints";
import type { MatchHistory, MatchRecord } from "@/lib/playerStats";
import type { BotLevel } from "@/lib/whoopBrain";
import { inNewYearChallenge, NEW_YEAR_BADGE_KEY } from "@/lib/newYearChallenge";

export interface LevelHistoryRow {
  puzzle_number: number;
  puzzle_date: string;
  rounds_solved: number;
  total_misses: number;
  study_level?: string | null;
}

interface LevelBadgeDef {
  key: string;
  name: string;
  criteria: string;
}

export const DAILY_LEVEL_BADGES: ReadonlyArray<LevelBadgeDef> = [
  { key: "intense-clean", name: "Intense Clean Run", criteria: "Solve all 3 rounds with zero misses on Intense." },
  { key: "all-levels", name: "All Three Levels", criteria: "Play a Daily on Relaxed, Focused and Intense." },
];

export const SOLO_LEVEL_BADGES: ReadonlyArray<LevelBadgeDef & { level?: BotLevel }> = [
  { key: "felix-relaxed", name: "Beat Relaxed FELIX", criteria: "Win a Solo game against Relaxed FELIX.", level: "easy" },
  { key: "felix-focused", name: "Beat Focused FELIX", criteria: "Win a Solo game against Focused FELIX.", level: "normal" },
  { key: "felix-intense", name: "Beat Intense FELIX", criteria: "Win a Solo game against Intense FELIX.", level: "hard" },
  { key: "felix-all", name: "FELIX Hat Trick", criteria: "Beat all three moods of FELIX." },
  // Limited (Felix, 18 Dec 2026): only earnable from 26 to 31 Dec 2026.
  { key: NEW_YEAR_BADGE_KEY, name: "Beat FELIX in 2026", criteria: "Beat Intense FELIX between Dec 26 and Dec 31, 2026." },
];

export const LEVEL_BADGE_KEYS = [...DAILY_LEVEL_BADGES, ...SOLO_LEVEL_BADGES].map((b) => b.key);

export function levelBadge(key: string): LevelBadgeDef | undefined {
  return DAILY_LEVEL_BADGES.find((b) => b.key === key) ?? SOLO_LEVEL_BADGES.find((b) => b.key === key);
}

export function isSoloLevelBadge(key: string): boolean {
  return SOLO_LEVEL_BADGES.some((b) => b.key === key);
}

const DAILY_LEVELS = ["study", "look", "blink"] as const;

/** One row per puzzle (the first saved), oldest first. */
function firstPerPuzzle(rows: ReadonlyArray<LevelHistoryRow>): LevelHistoryRow[] {
  const seen = new Set<number>();
  return [...rows]
    .filter((r) => Number.isInteger(Number(r?.puzzle_number)) && typeof r?.puzzle_date === "string")
    .sort((a, b) => a.puzzle_number - b.puzzle_number)
    .filter((r) => (seen.has(r.puzzle_number) ? false : (seen.add(r.puzzle_number), true)));
}

/** Daily level badges the history has earned, in catalog order. */
export function dailyLevelBadgesFrom(rows: ReadonlyArray<LevelHistoryRow>): EarnedBadge[] {
  const games = firstPerPuzzle(rows).filter((r) => typeof r.study_level === "string");
  const earned: EarnedBadge[] = [];
  const clean = games.find((g) => g.study_level === "blink" && Number(g.rounds_solved) >= 3 && Number(g.total_misses) === 0);
  if (clean) earned.push({ key: "intense-clean", earnedOn: clean.puzzle_date.slice(0, 10) });
  const levels = new Set<string>();
  for (const g of games) {
    if ((DAILY_LEVELS as readonly string[]).includes(g.study_level as string)) levels.add(g.study_level as string);
    if (levels.size === DAILY_LEVELS.length) {
      earned.push({ key: "all-levels", earnedOn: g.puzzle_date.slice(0, 10) });
      break;
    }
  }
  return earned;
}

const dayOf = (at: number | undefined) => {
  if (typeof at !== "number" || !Number.isFinite(at)) return "";
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** A Solo level badge plus the game that earned it. */
export interface SoloEarnedBadge extends EarnedBadge {
  gameId: string;
}

/** Solo level badges this device's history has earned, in catalog order. */
export function soloLevelBadgesFrom(history: MatchHistory): SoloEarnedBadge[] {
  const wins = history.games
    .filter((g): g is MatchRecord & { level: BotLevel } => g.mode === "solo" && g.won && !!g.level)
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const earned: SoloEarnedBadge[] = [];
  const beaten = new Set<BotLevel>();
  let hatTrick: MatchRecord | null = null;
  for (const game of wins) {
    if (beaten.has(game.level)) continue;
    beaten.add(game.level);
    const def = SOLO_LEVEL_BADGES.find((b) => b.level === game.level);
    if (def) earned.push({ key: def.key, earnedOn: dayOf(game.at), gameId: game.id });
    if (beaten.size === 3) hatTrick = game;
  }
  earned.sort((a, b) => LEVEL_BADGE_KEYS.indexOf(a.key) - LEVEL_BADGE_KEYS.indexOf(b.key));
  if (hatTrick) earned.push({ key: "felix-all", earnedOn: dayOf(hatTrick.at), gameId: hatTrick.id });
  const newYear = wins.find((g) => g.level === "hard" && inNewYearChallenge(g.at));
  if (newYear) earned.push({ key: NEW_YEAR_BADGE_KEY, earnedOn: dayOf(newYear.at), gameId: newYear.id });
  return earned;
}

/** Solo badges first earned by one game, in catalog order. */
export function soloBadgesEarnedBy(history: MatchHistory, gameId: string): string[] {
  return soloLevelBadgesFrom(history).filter((b) => b.gameId === gameId).map((b) => b.key);
}
