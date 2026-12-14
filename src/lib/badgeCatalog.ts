// One place for every badge's name and how to earn it, so the shelf, the
// detail dialog and the All Badges grid always say the same thing.

import { KEEPSAKE_CRITERIA, KEEPSAKE_KEY, KEEPSAKE_NAME, isKeepsakeBadge } from "@/lib/daily100";
import {
  STREAK_MILESTONES,
  streakBadgeCriteria,
  streakBadgeKey,
  streakBadgeName,
  streakDays,
} from "@/lib/streakBadges";
import { SKILL_BADGE_KEYS, skillBadge } from "@/lib/skillBadges";
import { LEVEL_BADGE_KEYS, levelBadge } from "@/lib/levelBadges";
import { POINTS_TIER_FLOORS, type PointsTier } from "@/lib/whoopPoints";
import { TIER_LADDER, tierName } from "@/lib/whoopTiers";
import { tr } from "@/lib/i18n";

export function badgeName(key: string): string {
  if (isKeepsakeBadge(key)) return tr(KEEPSAKE_NAME);
  const days = streakDays(key);
  if (days !== null) return streakBadgeName(days);
  const skill = skillBadge(key);
  if (skill) return tr(skill.name);
  const level = levelBadge(key);
  if (level) return tr(level.name);
  return tierName(key as PointsTier) || key;
}

export function badgeCriteria(key: string): string {
  if (isKeepsakeBadge(key)) return tr(KEEPSAKE_CRITERIA);
  const days = streakDays(key);
  if (days !== null) return streakBadgeCriteria(days);
  const skill = skillBadge(key);
  if (skill) return tr(skill.criteria);
  const level = levelBadge(key);
  if (level) return tr(level.criteria);
  const tier = POINTS_TIER_FLOORS.find((row) => row.tier === key);
  if (!tier) return tr("Earned through Daily play.");
  return tier.floor === 0 ? tr("Play your first Daily game.") : tr("Reach {n} total points.", { n: tier.floor });
}

export interface BadgeGroup {
  title: string;
  keys: string[];
}

/**
 * Every badge a player can see in the All Badges grid. The Daily #100 keepsake
 * could only be earned on one day, so it appears only for players who have it.
 */
export function badgeGroups(hasKeepsake: boolean): BadgeGroup[] {
  const groups: BadgeGroup[] = [
    { title: tr("Score Tiers"), keys: TIER_LADDER.map((row) => row.tier) },
    { title: tr("Skill"), keys: [...SKILL_BADGE_KEYS] },
    { title: tr("Streaks"), keys: STREAK_MILESTONES.map((days) => streakBadgeKey(days)) },
    { title: tr("Levels"), keys: [...LEVEL_BADGE_KEYS] },
  ];
  if (hasKeepsake) groups.push({ title: tr("Keepsakes"), keys: [KEEPSAKE_KEY] });
  return groups;
}
