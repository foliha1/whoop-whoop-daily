// How many times a player has played each difficulty level (Felix, 14 Dec 2026).
// Daily: from the identity-scoped get_daily_results history (needs study_level,
// migration 0070; an older server answers without it, and then counts are
// unknown rather than all "Focused"). Solo: from this device's match history.
import type { Mood } from "@/components/MoodLevelRow";
import type { MatchHistory } from "@/lib/playerStats";
import type { BotLevel } from "@/lib/whoopBrain";
import type { StudyLevel } from "@/lib/studyLevels";

export type LevelCounts = Record<Mood, number>;

export const STUDY_LEVEL_MOOD: Partial<Record<StudyLevel, Mood>> = { study: "relaxed", look: "focused", blink: "intense" };
export const BOT_LEVEL_MOOD: Record<BotLevel, Mood> = { easy: "relaxed", normal: "focused", hard: "intense" };

const zero = (): LevelCounts => ({ relaxed: 0, focused: 0, intense: 0 });

interface Row { puzzle_number: number; study_level?: string | null }

/**
 * Dailies played per level, one per puzzle. `ensure` adds a just-finished run
 * the history read may not include yet. Null when the server does not say.
 */
export function dailyLevelCounts(
  rows: ReadonlyArray<Row>,
  ensure?: { puzzleNumber: number; level: StudyLevel } | null,
): LevelCounts | null {
  if (rows.length > 0 && !rows.some((r) => r && "study_level" in r)) return null;
  const counts = zero();
  const seen = new Set<number>();
  for (const r of rows) {
    if (!r || seen.has(r.puzzle_number)) continue;
    seen.add(r.puzzle_number);
    const mood = STUDY_LEVEL_MOOD[r.study_level as StudyLevel];
    if (mood) counts[mood] += 1;
  }
  if (ensure && !seen.has(ensure.puzzleNumber)) {
    const mood = STUDY_LEVEL_MOOD[ensure.level];
    if (mood) counts[mood] += 1;
  }
  return counts;
}

/** Solo games played per FELIX mood on this device (games saved before levels were kept are left out). */
export function soloLevelCounts(history: MatchHistory): LevelCounts {
  const counts = zero();
  for (const g of history.games) {
    if (g.mode === "solo" && g.level) counts[BOT_LEVEL_MOOD[g.level]] += 1;
  }
  return counts;
}
