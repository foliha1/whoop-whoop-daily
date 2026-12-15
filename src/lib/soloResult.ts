import { tr } from "@/lib/i18n";

/**
 * Solo headline by outcome (playtest, 14 Dec 2026): "Great Game!" read wrong
 * on a 0 to 13 loss, so a Solo loss names FELIX and a tie says so. Together
 * keeps "Great Game!" for everyone at the table.
 */
export const soloHeadline = (mine: number, felix: number): string =>
  mine > felix ? tr("Great Game!") : mine === felix ? tr("It's a Tie!") : tr("FELIX Wins!");

/**
 * The winning claim is a pair, so a player on 11 jumps to 13. The goal is
 * "first to 12", so the shown score stops at the target and never reads
 * as 13/12.
 */
export const shownScore = (score: number, target: number): number => Math.min(score, target);
