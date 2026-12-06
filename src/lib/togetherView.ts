/**
 * The pair a wrong claim just locked: the cards newly added to one seat's
 * wrongBy set. Every client receives wrongBy, so this works even when a
 * joiner never saw the two-card selection (throttled broadcasts).
 */
export function wrongPairFromGrowth(
  before: number[][],
  after: number[][],
): { seat: number; idxs: number[] } | null {
  for (let seat = 0; seat < after.length; seat++) {
    const prev = new Set(before[seat] ?? []);
    const added = (after[seat] ?? []).filter((i) => !prev.has(i));
    if (added.length === 2) return { seat, idxs: added.sort((a, b) => a - b) };
  }
  return null;
}

/** Slots the match-settle ghost copies are built from. */
/** Win or lose for the end-of-game cue. A shared top score is a win. */
export function gameOutcome(
  scores: number[], seat: number | null, tableEmptied: boolean,
): "win" | "lose" | "neutral" {
  if (tableEmptied || seat === null || scores[seat] === undefined || scores.length === 0) return "neutral";
  return scores[seat] === Math.max(...scores) ? "win" : "lose";
}

export function matchGhostIndices(matchedCards: number[], lastPair: number[]): number[] {
  return matchedCards.length > 0 ? [...matchedCards] : [...lastPair];
}
