// ============================================================================
// useNewBadges — the badges today's Daily earned, read after the run was saved.
//
// "pending" until the saved history and the score read are both back, then the
// list (possibly empty). A revisit never checks: the moment is for the day the
// badge was earned, and the results row then reads the same list again.
// ============================================================================

import { useEffect, useState } from "react";
import { fetchDailyResults } from "@/lib/dailyResults";
import { getSubscribedEmail } from "@/lib/dailySubscribe";
import { badgesEarnedOn, unlockPreview } from "@/lib/newBadges";
import type { WhoopPoints } from "@/lib/whoopPoints";

export type NewBadgesState = { status: "pending" } | { status: "done"; keys: string[] };

export function useNewBadges(opts: {
  /** The run is saved and the score read has finished (null or not). */
  ready: boolean;
  /** The puzzle date just played (YYYY-MM-DD, the player's local day). */
  puzzleDate: string;
  whoop: WhoopPoints | null;
  refreshKey?: number;
}): NewBadgesState {
  const { ready, puzzleDate, whoop, refreshKey = 0 } = opts;
  const [state, setState] = useState<NewBadgesState>(() => {
    const preview = unlockPreview();
    return preview ? { status: "done", keys: preview } : { status: "pending" };
  });

  useEffect(() => {
    if (unlockPreview()) return;
    if (!ready) return;
    let live = true;
    void fetchDailyResults(undefined, getSubscribedEmail()).then((rows) => {
      if (!live) return;
      setState({ status: "done", keys: badgesEarnedOn(puzzleDate, rows, whoop?.badges ?? []) });
    });
    return () => {
      live = false;
    };
  }, [ready, puzzleDate, whoop, refreshKey]);

  return state;
}
