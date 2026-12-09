// Daily study levels. The chosen level sets how long the nine cards stay face
// up during STUDY, and Intense earns a small score bonus (server-side).
// The three levels mirror Solo's moods of FELIX: Relaxed / Focused / Intense.
// Keys are the saved values (daily_results.study_level, checked by the DB),
// so they stay as they were; only names and times are player-facing.
import { STUDY_MS } from "@/lib/dailyEngine";
import type { Mood } from "@/components/MoodLevelRow";
import { tr } from "@/lib/i18n";

export type StudyLevel = "blink" | "glance" | "look" | "study";

type LevelInfo = { key: StudyLevel; name: string; ms: number };

/** The levels offered at Start, easiest first (same order as Solo). */
export const STUDY_LEVELS: readonly (LevelInfo & { mood: Mood; line: string })[] = [
  { key: "study", name: "Relaxed", ms: 15000, mood: "relaxed", line: tr("Take your sweet time.") },
  { key: "look", name: "Focused", ms: STUDY_MS, mood: "focused", line: tr("The classic ten.") },
  { key: "blink", name: "Intense", ms: 5000, mood: "intense", line: tr("Blink and it's gone.") },
];

/** Glance was in the first trial only; kept so any saved result still reads. */
const RETIRED_LEVELS: readonly LevelInfo[] = [{ key: "glance", name: "Glance", ms: 6000 }];

const ALL_LEVELS: readonly LevelInfo[] = [...STUDY_LEVELS, ...RETIRED_LEVELS];

export const DEFAULT_STUDY_LEVEL: StudyLevel = "look";

/** Unknown or missing levels (older results) count as Look. */
export function normalizeStudyLevel(value: unknown): StudyLevel {
  return ALL_LEVELS.some((l) => l.key === value) ? (value as StudyLevel) : DEFAULT_STUDY_LEVEL;
}

/**
 * Score bonus for a finished run; mirrors public.whoop_points_study_bonus.
 * Blink (Intense): +0.5 per solved round. Glance: the same, minus the first solved round.
 */
export function studyLevelBonus(level: unknown, roundsSolved: number): number {
  const solved = Math.max(0, Math.min(3, roundsSolved || 0));
  const key = normalizeStudyLevel(level);
  if (key === "blink") return 0.5 * solved;
  if (key === "glance") return 0.5 * Math.max(0, solved - 1);
  return 0;
}

export function studyMsFor(level: unknown): number {
  const key = normalizeStudyLevel(level);
  return ALL_LEVELS.find((l) => l.key === key)!.ms;
}

/** "Intense 5s": the level name plus its study time, for results and share. */
export function studyLevelLabel(level: unknown): string {
  const key = normalizeStudyLevel(level);
  const l = ALL_LEVELS.find((x) => x.key === key)!;
  return `${tr(l.name)} ${Math.round(l.ms / 1000)}s`;
}

/** Where the player's chosen Daily level is kept on this device. */
export const DAILY_LEVEL_KEY = "ww-daily-level";

/** The last level picked on this device, if it is still offered. */
export function getDailyStudyLevel(): StudyLevel {
  try {
    const v = localStorage.getItem(DAILY_LEVEL_KEY);
    return STUDY_LEVELS.some((l) => l.key === v) ? (v as StudyLevel) : DEFAULT_STUDY_LEVEL;
  } catch {
    return DEFAULT_STUDY_LEVEL;
  }
}

export function setDailyStudyLevel(level: StudyLevel): void {
  try {
    localStorage.setItem(DAILY_LEVEL_KEY, level);
  } catch {
    // Private mode or storage full: the choice still applies to this run.
  }
}
