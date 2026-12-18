// ============================================================================
// "Beat FELIX before 2027" (Felix, 18 Dec 2026): a one-week New Year dare.
//
// - From 26 Dec 2026 to the end of 31 Dec 2026 (player's local time), a Solo
//   win against Intense FELIX earns the limited "Beat FELIX in 2026" badge.
//   Like the other Solo level badges it is worked out from this device's match
//   history (src/lib/levelBadges.ts), so nothing new is stored on the server.
// - The Solo share text carries the dare while the week runs.
// - The Daily share text tags 31 Dec as "Last Daily of 2026" and 1 Jan as
//   "First Daily of 2027" (below the three lines daily-game hubs read).
//
// Everything here is date-gated and switches itself off after 1 Jan 2027.
// Previews and local dev can force it on with ?nyc=1 to check the screens.
// ============================================================================

import { getDailyNumber } from "@/lib/daily";
import { debugAllowedHost } from "@/lib/previewHost";

/** Local-time window for the badge: 26 Dec 2026 00:00 to 1 Jan 2027 00:00. */
const CHALLENGE_START = () => new Date(2026, 11, 26).getTime();
const CHALLENGE_END = () => new Date(2027, 0, 1).getTime();

export const NEW_YEAR_BADGE_KEY = "felix-2026";

function previewForced(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return debugAllowedHost() && new URLSearchParams(window.location.search).get("nyc") === "1";
  } catch {
    return false;
  }
}

/** True when a game played at `at` (ms) counts for the 2026 dare. */
export function inNewYearChallenge(at: number | undefined, forced = previewForced()): boolean {
  if (typeof at !== "number" || !Number.isFinite(at)) return false;
  if (forced) return true;
  return at >= CHALLENGE_START() && at < CHALLENGE_END();
}

/** True while the dare is running right now. */
export function newYearChallengeActive(now: number = Date.now()): boolean {
  return inNewYearChallenge(now);
}

export type NewYearDailyTag = "last-2026" | "first-2027" | null;

/** Which New Year tag a Daily puzzle number carries, if any. */
export function newYearDailyTag(puzzleNumber: number): NewYearDailyTag {
  if (puzzleNumber === getDailyNumber(new Date(2026, 11, 31))) return "last-2026";
  if (puzzleNumber === getDailyNumber(new Date(2027, 0, 1))) return "first-2027";
  return null;
}
