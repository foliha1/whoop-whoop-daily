// ============================================================================
// Daily results persistence — one row per visitor per puzzle, written through
// security-definer RPCs. Never blocks the UI: every failure is swallowed.
// ============================================================================

import { getSupabase } from "@/lib/db";
import { getVisitorId } from "@/lib/visitor";
import { getSubscribedEmail } from "@/lib/dailySubscribe";

import { getLocalDateString, type DailyResult } from "@/lib/daily";
import type { DailyMark } from "@/lib/dailyEngine";
import { normalizeStudyLevel } from "@/lib/studyLevels";
import { tr, trn } from "@/lib/i18n";

export interface StoredDailyResult {
  puzzle_number: number;
  puzzle_date: string;
  rounds_solved: number;
  total_misses: number;
  peek_used: boolean;
  round_events: DailyMark[][];
  elapsed_ms: number;
  created_at: string;
  /** Missing on older reads; counts as Look. */
  study_level?: string | null;
}

/** `whoop-2026-08-05` → `2026-08-05`. Falls back to today (local). */
function puzzleDateFromSeed(seed: string): string {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(seed ?? "");
  if (m) return m[1];
  return getLocalDateString();
}

/**
 * What happened to a remote save:
 *  - "stored": a new row was written.
 *  - "refused": the server answered and declined (duplicate, validation,
 *    rate limit, needs sign-in). Retrying the same payload will not help.
 *  - "retryable": the request never got a server answer (offline, timeout,
 *    5xx). The run must stay queued and be sent again later.
 */
export type DailySaveOutcome = "stored" | "refused" | "retryable";

// ---- run ticket: the server's record that this browser pressed Start ----
// Start asks the server for a ticket (start_daily_run) and the result names
// it, so a score can only come from a run that really started, on this
// browser, for this puzzle, long enough ago. Kept in localStorage so a retry
// after sign-in or on the next visit still carries it.
const RUN_PREFIX = "ww_daily_run_";
const RUN_KEEP_DAYS = 3;

export function dailyRunId(puzzleNumber: number): string | null {
  try { return localStorage.getItem(`${RUN_PREFIX}${puzzleNumber}`); } catch { return null; }
}

function storeDailyRunId(puzzleNumber: number, id: string): void {
  try {
    localStorage.setItem(`${RUN_PREFIX}${puzzleNumber}`, id);
    // Old tickets are useless after a day or two: drop them.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(RUN_PREFIX)) continue;
      const n = Number(k.slice(RUN_PREFIX.length));
      if (Number.isFinite(n) && n < puzzleNumber - RUN_KEEP_DAYS) localStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}

/**
 * Ask for today's run ticket. Fire-and-forget from Start: it never delays the
 * deal, and a run whose ticket never arrived still saves while the server
 * does not require one. Asking twice returns the same ticket.
 */
export async function startDailyRunTicket(
  puzzleNumber: number,
  visitorId: string = getVisitorId()
): Promise<string | null> {
  const known = dailyRunId(puzzleNumber);
  if (known) return known;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { data, error } = await (await getSupabase()).rpc("start_daily_run", {
        p_visitor_id: visitorId,
        p_puzzle_number: puzzleNumber,
      });
      // The server answered: a null ticket (limit, linked browser) is final.
      if (!error) {
        if (typeof data === "string" && data) {
          storeDailyRunId(puzzleNumber, data);
          return data;
        }
        return null;
      }
    } catch { /* network: try again */ }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  return null;
}

export async function saveDailyResultOutcome(
  result: DailyResult,
  visitorId: string = getVisitorId()
): Promise<DailySaveOutcome> {
  try {
    const runId = dailyRunId(result.puzzleNumber);
    const { data, error } = await (await getSupabase()).rpc("save_daily_result", {
      p_visitor_id: visitorId,
      p_puzzle_number: result.puzzleNumber,
      p_puzzle_date: puzzleDateFromSeed(result.seed),
      p_rounds_solved: result.roundsSolved,
      p_total_misses: result.totalMisses,
      p_peek_used: result.peekUsed,
      p_round_events: result.roundEvents ?? [],
      p_elapsed_ms: Math.round(result.elapsedMs ?? 0),
      p_study_level: normalizeStudyLevel(result.studyLevel),
      // Sent only when Start got a ticket, so a build that reaches a database
      // without start_daily_run never names an argument it doesn't know.
      ...(runId ? { p_run_id: runId } : {}),
    });
    if (error) return "retryable";
    return data === true ? "stored" : "refused";
  } catch {
    return "retryable";
  }
}

/** Boolean form kept for existing callers: true only when a new row was stored. */
export async function saveDailyResultRemote(
  result: DailyResult,
  visitorId: string = getVisitorId()
): Promise<boolean> {
  return (await saveDailyResultOutcome(result, visitorId)) === "stored";
}

// ---- outbox: a finished run waiting for the server to answer ----
const OUTBOX_PREFIX = "ww_daily_outbox_";

export function markDailyOutbox(puzzleNumber: number): void {
  try { localStorage.setItem(`${OUTBOX_PREFIX}${puzzleNumber}`, "1"); } catch { /* ignore */ }
}
export function clearDailyOutbox(puzzleNumber: number): void {
  try { localStorage.removeItem(`${OUTBOX_PREFIX}${puzzleNumber}`); } catch { /* ignore */ }
}
export function hasDailyOutbox(puzzleNumber: number): boolean {
  try { return localStorage.getItem(`${OUTBOX_PREFIX}${puzzleNumber}`) === "1"; } catch { return false; }
}

export interface FirstAttempt extends StoredDailyResult {
  /** Saved by this browser (vs. another browser known for the email). */
  is_mine: boolean;
  /**
   * Round (1-3) Peek was used in, from the player's own peek_used event
   * (migration 0072). Null or missing when unknown or no Peek.
   */
  peek_round?: number | null;
}

/**
 * The player's first attempt at a puzzle — across this browser and every
 * browser known for `email`. Null when none exists or the read fails.
 */
export async function fetchFirstAttempt(
  puzzleNumber: number,
  email: string | null,
  visitorId: string = getVisitorId()
): Promise<FirstAttempt | null> {
  try {
    const { data, error } = await (await getSupabase()).rpc("get_first_attempt", {
      p_visitor_id: visitorId,
      p_puzzle_number: puzzleNumber,
    });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    return row ? (row as unknown as FirstAttempt) : null;
  } catch {
    return null;
  }
}

/**
 * A player's stored results, ordered by puzzle number. Basis for streaks and
 * the recall trend. When `email` is given the server unions in rows saved under
 * other visitor ids for that address, deduplicated by puzzle number, so a
 * switched device reads the whole history.
 */
export async function fetchDailyResults(
  visitorId: string = getVisitorId(),
  email: string | null = null
): Promise<StoredDailyResult[]> {
  try {
    const { data, error } = await (await getSupabase()).rpc("get_daily_results", {
      p_visitor_id: visitorId,
    });
    if (error || !Array.isArray(data)) return [];
    return data as unknown as StoredDailyResult[];
  } catch {
    return [];
  }
}

export interface DailyStreak {
  current: number;
  longest: number;
}

/**
 * Streak = consecutive puzzle numbers played (playing counts, solving does not).
 * Computed in SQL over the union of this visitor's rows and any rows linked to
 * `email`, so a cleared browser or a new phone restores the streak on signup.
 * Returns null when the fetch fails so callers can hide the line.
 */
export async function fetchStreak(
  currentPuzzleNumber: number,
  visitorId: string = getVisitorId(),
  email: string | null = getSubscribedEmail()
): Promise<DailyStreak | null> {
  try {
    const { data, error } = await (await getSupabase()).rpc("get_streak", {
      p_visitor_id: visitorId,
      p_current_puzzle_number: currentPuzzleNumber,
    });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return {
      current: Number(row.current_streak ?? 0),
      longest: Number(row.longest_streak ?? 0),
    };
  } catch {
    return null;
  }
}

/** "Streak: 1 day" / "Streak: 4 days". */
export function formatStreakLine(days: number): string {
  return trn(days, "Streak: {n} day", "Streak: {n} days");
}

export interface DailyStats {
  totalPlayed: number;
  cleanRuns: number;
  bestStreak: number;
  avgMisses: number;
}

/**
 * Lifetime totals for a player, aggregated in SQL over the visitor/email union.
 * Returns null on failure (or with nothing played) so the block can be hidden.
 */
export async function fetchDailyStats(
  visitorId: string = getVisitorId(),
  email: string | null = getSubscribedEmail()
): Promise<DailyStats | null> {
  try {
    const { data, error } = await (await getSupabase()).rpc("get_daily_stats", {
      p_visitor_id: visitorId,
    });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    const totalPlayed = Number(row.total_played ?? 0);
    if (!Number.isFinite(totalPlayed) || totalPlayed < 1) return null;
    return {
      totalPlayed,
      cleanRuns: Number(row.clean_runs ?? 0),
      bestStreak: Number(row.best_streak ?? 0),
      avgMisses: Number(row.avg_misses ?? 0),
    };
  } catch {
    return null;
  }
}

/**
 * Percent of that day's players this run beat or matched. Null when the server
 * withholds it (fewer than 20 players on the puzzle) or the fetch fails.
 */
export async function fetchDailyPercentile(
  puzzleNumber: number,
  visitorId: string = getVisitorId(),
  email: string | null = getSubscribedEmail()
): Promise<number | null> {
  try {
    const { data, error } = await (await getSupabase()).rpc("get_daily_percentile", {
      p_visitor_id: visitorId,
      p_puzzle_number: puzzleNumber,
    });
    if (error || data === null || data === undefined) return null;
    const pct = Number(data);
    return Number.isFinite(pct) ? pct : null;
  } catch {
    return null;
  }
}

/** "Better than 78% of today's players". */
export function formatPercentileLine(pct: number): string {
  return tr("Better than {pct}% of today's players", { pct });
}

/** "1.4 misses" / "1 miss" — average misses, trimmed of trailing zeroes. */
export function formatAvgMisses(avg: number): string {
  const rounded = Math.round(avg * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

