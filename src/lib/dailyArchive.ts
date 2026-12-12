// ============================================================================
// Daily Archive (Felix, 12 Dec 2026): every past Daily is playable again, for
// fun. Archive runs are practice only: nothing is sent to the server (no
// result, no run ticket, no usage events), so they never touch scores,
// streaks, leaderboards or badges. The only thing kept is a small record on
// this device, so the archive calendar can mark days already replayed.
//
//   /daily/archive      the calendar, one month at a time
//   /daily/archive/N    play puzzle #N (1 <= N < today's number)
//
// Today's and future puzzles are never playable here.
// ============================================================================

import { useLayoutEffect } from "react";
import { LANG } from "@/lib/i18n";
import { DAILY_LAUNCH_UTC, getDailyNumber, getLocalDateString } from "@/lib/daily";

export const ARCHIVE_PATH = "/daily/archive";

export function archivePuzzlePath(puzzleNumber: number): string {
  return `${ARCHIVE_PATH}/${puzzleNumber}`;
}

/** The local calendar date (noon, DST-safe) that puzzle #N belongs to. */
export function archivePuzzleDate(puzzleNumber: number): Date {
  const launch = new Date(DAILY_LAUNCH_UTC);
  return new Date(
    launch.getUTCFullYear(),
    launch.getUTCMonth(),
    launch.getUTCDate() + (puzzleNumber - 1),
    12,
  );
}

/** Launch day as a local date (noon). */
export function archiveFirstDate(): Date {
  return archivePuzzleDate(1);
}

/** True for a past puzzle: from #1 up to yesterday's number. */
export function isArchivePlayable(puzzleNumber: number, now: Date = new Date()): boolean {
  return Number.isInteger(puzzleNumber) && puzzleNumber >= 1 && puzzleNumber < getDailyNumber(now);
}

/**
 * The archive puzzle named by a path like `/daily/archive/42`, or null when
 * the path is not an archive game or the number is not playable yet.
 */
export function archiveNumberFromPath(
  pathname: string = typeof window === "undefined" ? "" : window.location.pathname,
  now: Date = new Date(),
): number | null {
  const m = /^\/daily\/archive\/(\d{1,5})\/?$/.exec(pathname);
  if (!m) return null;
  const n = Number(m[1]);
  return isArchivePlayable(n, now) ? n : null;
}

/** Puzzle number for a local calendar day. */
export function puzzleNumberForDay(year: number, monthIndex: number, day: number): number {
  return getDailyNumber(new Date(year, monthIndex, day, 12));
}

// ---------------------------------------------------------------------------
// Device-only replay records.
// ---------------------------------------------------------------------------

export interface ArchiveRecord {
  roundsSolved: number;
  totalMisses: number;
  /** ISO time of the latest replay. */
  at: string;
}

const ARCHIVE_KEY = "ww-archive-v1";

export function loadArchiveRecords(): Record<number, ArchiveRecord> {
  try {
    const raw = window.localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ArchiveRecord>;
    const out: Record<number, ArchiveRecord> = {};
    for (const [k, v] of Object.entries(parsed ?? {})) {
      const n = Number(k);
      if (Number.isInteger(n) && v && typeof v.roundsSolved === "number") out[n] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Keeps the best replay per puzzle (most solved, then fewest misses). */
export function saveArchiveRecord(puzzleNumber: number, record: ArchiveRecord): void {
  try {
    const all = loadArchiveRecords();
    const prev = all[puzzleNumber];
    const better =
      !prev ||
      record.roundsSolved > prev.roundsSolved ||
      (record.roundsSolved === prev.roundsSolved && record.totalMisses <= prev.totalMisses);
    all[puzzleNumber] = better ? record : { ...prev, at: record.at };
    window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: the replay just isn't marked */
  }
}

/** `YYYY-MM-DD` of puzzle #N, matching the seed's date. */
export function archiveDateKey(puzzleNumber: number): string {
  return getLocalDateString(archivePuzzleDate(puzzleNumber));
}

/** "Wed, Dec 3, 2026" (or the Spanish form), for the archive labels. */
export function archiveDayLabel(date: Date): string {
  return date.toLocaleDateString(LANG === "es" ? "es-ES" : "en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// Archive tone: the archive's own cooler background, so players can tell they
// have left today's Daily. Stamped on <html> while an archive screen is up.
// ---------------------------------------------------------------------------

export type ArchiveTone = "slate" | "sky" | "lilac" | "apricot";
export const ARCHIVE_TONE: ArchiveTone = "sky";

/** ?tone=slate|sky|lilac|apricot previews the other options (review only). */
function pickTone(): ArchiveTone {
  try {
    const t = new URLSearchParams(window.location.search).get("tone");
    if (t === "slate" || t === "sky" || t === "lilac" || t === "apricot") return t;
  } catch {
    /* no window */
  }
  return ARCHIVE_TONE;
}

/** Sets html[data-archive] while `on`, and removes it on the way out. */
export function useArchiveTone(on: boolean): void {
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.dataset.archive = pickTone();
    return () => { delete root.dataset.archive; };
  }, [on]);
}
