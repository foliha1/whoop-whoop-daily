// ============================================================================
// Score flight: a matched pair travels to its player's score chip, and the
// chip's number goes up when the pair lands there, not before.
//
// The board says a flight is on its way (expectScoreLanding) in the same
// commit the score rises; the chip holds its old number until landScore fires
// for that seat, or the deadline passes (so a missed flight can never leave a
// stale score). Presentation only: the engine's score is never delayed.
// ============================================================================

const LAND_EVENT = "ww-score-land";
/** Extra grace after the expected landing before the chip gives up waiting. */
const GRACE_MS = 250;

const pending = new Map<number, number>();

/** A flight to `seat` is on its way and lands in about `inMs`. */
export function expectScoreLanding(seat: number, inMs: number): void {
  pending.set(seat, performance.now() + inMs + GRACE_MS);
}

/** How long the chip for `seat` should still wait, or null if nothing is coming. */
export function pendingLandingIn(seat: number): number | null {
  const at = pending.get(seat);
  if (at == null) return null;
  const left = at - performance.now();
  if (left <= 0) {
    pending.delete(seat);
    return null;
  }
  return left;
}

/** The flight reached the chip for `seat`. */
export function landScore(seat: number): void {
  pending.delete(seat);
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LAND_EVENT, { detail: { seat } }));
}

/** Calls `cb` when a flight lands on `seat`. Returns the unsubscribe. */
export function onScoreLand(seat: number, cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    if ((e as CustomEvent<{ seat: number }>).detail?.seat === seat) cb();
  };
  window.addEventListener(LAND_EVENT, handler);
  return () => window.removeEventListener(LAND_EVENT, handler);
}

/** Every chip marks itself so a flight can find where to go. */
export const scoreChipSelector = (seat: number) => `[data-ww-score-seat="${seat}"]`;
