// ============================================================================
// Daily Archive replays follow the account (Felix, 14 Dec 2026). The archive
// needs a sign-in, so each replay's marks are also kept on the account
// (migration 0068), and the calendar shows the same played days on every
// device. Practice only: nothing scored reads these rows.
// ============================================================================

import { getSupabase } from "@/lib/db";
import { getSessionUserId, whenAccountReady } from "@/lib/account";
import type { ArchiveRecord } from "@/lib/dailyArchive";

/** Saves one replay on the account. Quietly does nothing when signed out or offline. */
export async function pushArchiveReplay(puzzleNumber: number, record: ArchiveRecord): Promise<void> {
  if (!getSessionUserId()) return;
  try {
    await (await getSupabase()).rpc("save_archive_replay" as never, {
      p_puzzle_number: puzzleNumber,
      p_rounds_solved: record.roundsSolved,
      p_total_misses: record.totalMisses,
      p_round_events: (record.roundEvents ?? null) as never,
      p_peek_round: record.peekRound ?? null,
      p_played_at: record.at,
    } as never);
  } catch {
    /* offline: the device record still marks the day */
  }
}

/** The account's archive replays, keyed by puzzle number. Empty when signed out or on error. */
export async function fetchArchiveReplays(): Promise<Record<number, ArchiveRecord>> {
  if (!(await whenAccountReady().catch(() => null)) && !getSessionUserId()) return {};
  try {
    const { data, error } = await (await getSupabase()).rpc("get_archive_replays" as never);
    if (error || !Array.isArray(data)) return {};
    const out: Record<number, ArchiveRecord> = {};
    for (const row of data as Array<Record<string, unknown>>) {
      const n = Number(row.puzzle_number);
      if (!Number.isInteger(n)) continue;
      out[n] = {
        roundsSolved: Number(row.rounds_solved ?? 0),
        totalMisses: Number(row.total_misses ?? 0),
        roundEvents: Array.isArray(row.round_events) ? (row.round_events as ArchiveRecord["roundEvents"]) : undefined,
        peekRound: row.peek_round == null ? null : Number(row.peek_round),
        at: String(row.played_at ?? ""),
      };
    }
    return out;
  } catch {
    return {};
  }
}

/** Sends this device's older replays (kept before 0068) up to the account, once per visit. */
export async function backfillArchiveReplays(local: Record<number, ArchiveRecord>, server: Record<number, ArchiveRecord>): Promise<void> {
  for (const [k, rec] of Object.entries(local)) {
    const n = Number(k);
    const s = server[n];
    const better = !s || rec.roundsSolved > s.roundsSolved || (rec.roundsSolved === s.roundsSolved && rec.totalMisses < s.totalMisses);
    if (better) await pushArchiveReplay(n, rec);
  }
}
