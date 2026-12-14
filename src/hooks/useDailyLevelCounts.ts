import { useEffect, useState } from "react";
import { fetchDailyResults } from "@/lib/dailyResults";
import { getSubscribedEmail } from "@/lib/dailySubscribe";
import { dailyLevelCounts, type LevelCounts } from "@/lib/levelCounts";
import type { StudyLevel } from "@/lib/studyLevels";

/** Dailies played per level; null while loading or when the server does not say. */
export function useDailyLevelCounts(opts: {
  enabled?: boolean;
  ensure?: { puzzleNumber: number; level: StudyLevel } | null;
} = {}): LevelCounts | null {
  const { enabled = true, ensure = null } = opts;
  const [counts, setCounts] = useState<LevelCounts | null>(null);
  const ensureNumber = ensure?.puzzleNumber ?? null;
  const ensureLevel = ensure?.level ?? null;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void fetchDailyResults(undefined, getSubscribedEmail()).then((rows) => {
      if (!live) return;
      setCounts(dailyLevelCounts(rows, ensureNumber !== null && ensureLevel ? { puzzleNumber: ensureNumber, level: ensureLevel } : null));
    });
    return () => { live = false; };
  }, [enabled, ensureNumber, ensureLevel]);
  return counts;
}
