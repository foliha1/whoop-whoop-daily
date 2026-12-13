// ============================================================================
// Public leaderboards, data layer. The ranking lives in SQL
// (get_daily_board / get_weekly_board, drizzle/migrations/0062_leaderboards.sql):
// only ticketed Daily results rank, time is server time, and answers carry no
// browser or user ids, only a short one-way row_key.
// ============================================================================

import { getSupabase } from "@/lib/db";
import { tr } from "@/lib/i18n";
import { getVisitorId, getDisplayName } from "@/lib/visitor";
import { validateDisplayName } from "@/lib/displayName";
import { normalizeStudyLevel, type StudyLevel } from "@/lib/studyLevels";
import type { Mood } from "@/components/MoodLevelRow";

export const BOARD_SIZE = 20;

export type DailyBoardRow = {
  rank_position: number;
  row_key: string;
  display_name: string | null;
  rounds_solved: number;
  total_misses: number;
  peek_used: boolean;
  study_level: StudyLevel;
  server_ms: number;
  is_me: boolean;
  total_ranked: number;
};

export type WeeklyBoardRow = {
  rank_position: number;
  row_key: string;
  display_name: string | null;
  points: number;
  days_played: number;
  is_me: boolean;
  total_ranked: number;
  week_start: string;
};

/** A row with no name yet shows as "Player" plus four letters of its key. */
export function boardName(row: { display_name: string | null; row_key: string }): string {
  const name = row.display_name?.trim();
  return name ? name : `Player ${row.row_key.slice(0, 4).toUpperCase()}`;
}

/** Daily levels wear their mood's colour (Relaxed blue, Focused orange, Intense red). */
export function levelMood(level: StudyLevel): Mood {
  if (level === "study") return "relaxed";
  if (level === "look") return "focused";
  return "intense";
}

export function levelName(level: StudyLevel): string {
  const mood = levelMood(level);
  return mood === "relaxed" ? tr("Relaxed") : mood === "focused" ? tr("Focused") : tr("Intense");
}

/** "Dec 7 – Dec 13" for the week that starts on week_start (YYYY-MM-DD, a Monday). */
export function weekLabel(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  if (!y || !m || !d) return "";
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(start.getTime() + 6 * 86_400_000);
  const fmt = (date: Date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${fmt(start)} – ${fmt(end)}`;
}

export async function fetchDailyBoard(puzzleNumber: number): Promise<DailyBoardRow[]> {
  const { data, error } = await (await getSupabase()).rpc("get_daily_board" as never, {
    p_puzzle_number: puzzleNumber,
    p_visitor_id: getVisitorId(),
  } as never);
  if (error || !Array.isArray(data)) throw new Error("board_unavailable");
  return (data as DailyBoardRow[]).map((row) => ({ ...row, study_level: normalizeStudyLevel(row.study_level) }));
}

export async function fetchWeeklyBoard(puzzleNumber: number): Promise<WeeklyBoardRow[]> {
  const { data, error } = await (await getSupabase()).rpc("get_weekly_board" as never, {
    p_puzzle_number: puzzleNumber,
    p_visitor_id: getVisitorId(),
  } as never);
  if (error || !Array.isArray(data)) throw new Error("board_unavailable");
  return (data as WeeklyBoardRow[]).map((row) => ({ ...row, points: Number(row.points) }));
}

export type AllTimeBoardRow = Omit<WeeklyBoardRow, "week_start">;

/** All Time: Whoop Points on every ticketed Daily so far (get_alltime_board, migration 0064). */
export async function fetchAllTimeBoard(puzzleNumber: number): Promise<AllTimeBoardRow[]> {
  const { data, error } = await (await getSupabase()).rpc("get_alltime_board" as never, {
    p_puzzle_number: puzzleNumber,
    p_visitor_id: getVisitorId(),
  } as never);
  if (error || !Array.isArray(data)) throw new Error("board_unavailable");
  return (data as AllTimeBoardRow[]).map((row) => ({ ...row, points: Number(row.points) }));
}

/**
 * Put this player's name on the boards. Signed-in players' names already come
 * from their profile; for everyone else the server keeps the name they use at
 * Together tables. Best effort: a refused name just leaves "Player ABCD".
 */
export async function publishBoardName(name: string = getDisplayName()): Promise<string | null> {
  const checked = validateDisplayName(name);
  if (!checked.ok) return null;
  try {
    const { data, error } = await (await getSupabase()).rpc("set_board_name" as never, {
      p_visitor_id: getVisitorId(),
      p_display_name: checked.name,
    } as never);
    if (error || typeof data !== "string") return null;
    return data;
  } catch {
    return null;
  }
}
