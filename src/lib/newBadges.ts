// ============================================================================
// New badges: which badges today's Daily earned.
//
// - Streak and skill badges are worked out from the same identity-scoped
//   get_daily_results history Your Stats uses (streakBadgesFrom /
//   skillBadgesFrom). A badge is new today when its earnedOn is the puzzle
//   date just played. Tier badges come from the score read (whoop.badges).
// - Order is the order the unlock moment plays them in: the rarest first
//   (streaks, then skill, then tiers), so a big streak never hides behind a
//   tier.
// - Once per puzzle per device: the unlock moment marks the puzzle as shown, so
//   a revisit or a reload goes straight to the results.
// - Preview: `?unlock=streak-30` (or a comma list) shows the moment with those
//   badges, without touching anything saved. Like `?milestone=1`.
// ============================================================================

import type { EarnedBadge } from "@/lib/whoopPoints";
import { badgeArt } from "@/lib/whoopTiers";
import { streakBadgesFrom, isStreakBadge, type StreakHistoryRow } from "@/lib/streakBadges";
import { skillBadge, skillBadgesFrom, type SkillHistoryRow } from "@/lib/skillBadges";

const rank = (key: string): number => {
  if (isStreakBadge(key)) return 0;
  if (skillBadge(key)) return 1;
  return 2;
};

/** Tier badge keys are the PointsTier names (rookie, great_eye, ...). */
export function isTierBadge(key: string): boolean {
  return rank(key) === 2;
}

/**
 * Every badge first earned on `puzzleDate`, rarest first. Only badges with art
 * count: a badge the player cannot see is not a moment.
 */
export function badgesEarnedOn(
  puzzleDate: string,
  rows: ReadonlyArray<StreakHistoryRow & SkillHistoryRow>,
  tierBadges: ReadonlyArray<EarnedBadge> = [],
): string[] {
  const all: EarnedBadge[] = [...streakBadgesFrom(rows), ...skillBadgesFrom(rows), ...tierBadges];
  const keys = all
    .filter((b) => b.earnedOn === puzzleDate && badgeArt(b.key) !== null)
    .map((b) => b.key);
  return [...new Set(keys)].sort((a, b) => rank(a) - rank(b));
}

const SHOWN_KEY = (puzzleNumber: number) => `ww-badge-unlock-${puzzleNumber}`;

export function hasShownUnlock(puzzleNumber: number): boolean {
  try {
    return window.localStorage.getItem(SHOWN_KEY(puzzleNumber)) === "1";
  } catch {
    return false;
  }
}

export function markUnlockShown(puzzleNumber: number): void {
  try {
    window.localStorage.setItem(SHOWN_KEY(puzzleNumber), "1");
  } catch {
    /* private mode: the moment may replay on reload */
  }
}

/** `?unlock=streak-30,perfect-day` → the keys with art, or null when absent. */
export function unlockPreview(search?: string): string[] | null {
  const raw = search ?? (typeof window === "undefined" ? "" : window.location.search);
  const value = new URLSearchParams(raw).get("unlock");
  if (!value) return null;
  const keys = value.split(",").map((k) => k.trim()).filter((k) => badgeArt(k) !== null);
  return keys.length ? [...new Set(keys)].sort((a, b) => rank(a) - rank(b)) : null;
}
