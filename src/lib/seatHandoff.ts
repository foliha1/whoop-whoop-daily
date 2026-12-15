// ============================================================================
// Lobby to game: each player's seat in the Together room travels into their
// score chip when the game starts, instead of the room blinking out and the
// game blinking in (Felix, 15 Dec 2026, from the xando.space study: "your face
// and the open seat are the same things: they glide, never blink").
//
// How it works, with no wiring between the two screens:
//   1. A SeatSlot that unmounts with someone in it remembers where it was and
//      what it looked like (rememberSeat). The lobby is still on screen then.
//   2. When the game view mounts, flySeatsToChips looks up each seated pid. If
//      that seat left the screen moments ago, a copy of it slides and resizes
//      onto the chip while the chip itself rides the same path and fades in.
//      Seats stagger by SEAT_FLY_STAGGER_MS so they arrive one after another.
// A seat that left for any other reason (Back, leaving the room) simply goes
// stale after SEAT_HANDOFF_WINDOW_MS. Reduced motion skips the flight.
// ============================================================================

import { cssEase, prefersReducedMotion } from "@/lib/motion";

export const SEAT_HANDOFF_WINDOW_MS = 1500;
export const SEAT_FLY_MS = 560;
export const SEAT_FLY_STAGGER_MS = 60;

interface SeatSnapshot {
  rect: DOMRect;
  node: HTMLElement;
  at: number;
}

const snapshots = new Map<string, SeatSnapshot>();

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Called as a filled seat leaves the screen. Keeps its spot and a copy of it. */
export function rememberSeat(pid: string, el: HTMLElement | null): void {
  if (!el || !el.isConnected) return;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  snapshots.set(pid, { rect, node: el.cloneNode(true) as HTMLElement, at: now() });
}

/** Takes (and forgets) a fresh snapshot for this player, if there is one. */
export function takeSeat(pid: string): SeatSnapshot | null {
  const snap = snapshots.get(pid);
  snapshots.delete(pid);
  if (!snap || now() - snap.at > SEAT_HANDOFF_WINDOW_MS) return null;
  return snap;
}

/** Test helper. */
export function clearSeatSnapshots(): void {
  snapshots.clear();
}

/**
 * Flies every remembered seat into its score chip. Returns a cleanup that
 * stops the flights and removes the copies.
 */
export function flySeatsToChips(
  seatMap: ReadonlyArray<{ seat: number; pid: string }>,
  findChip: (seat: number) => HTMLElement | null = (seat) =>
    document.querySelector<HTMLElement>(`[data-ww-score-seat="${seat}"]`),
): () => void {
  const flights: Array<{ ghost: HTMLElement; anims: Animation[] }> = [];
  const reduce = prefersReducedMotion();
  // Seat order, so seat 1 leaves first and the rest follow.
  const entries = [...seatMap].sort((a, b) => a.seat - b.seat);
  let order = 0;
  for (const { seat, pid } of entries) {
    const snap = takeSeat(pid);
    if (!snap || reduce) continue;
    const chip = findChip(seat);
    if (!chip || typeof chip.animate !== "function") continue;
    const to = chip.getBoundingClientRect();
    if (!to.width || !to.height) continue;
    const from = snap.rect;
    const delay = order++ * SEAT_FLY_STAGGER_MS;
    const easing = cssEase("travel");

    // The seat's copy: slides and resizes onto the chip, fading as it lands.
    const ghost = snap.node;
    ghost.setAttribute("aria-hidden", "true");
    ghost.removeAttribute("data-ww-seat");
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
      margin: "0",
      zIndex: "2147482000",
      pointerEvents: "none",
      overflow: "hidden",
    });
    document.body.appendChild(ghost);
    const ghostAnim = ghost.animate(
      [
        { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, opacity: 1 },
        { opacity: 1, offset: 0.55 },
        { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, opacity: 0 },
      ],
      { duration: SEAT_FLY_MS, delay, easing, fill: "both" },
    );

    // The chip rides the same path from the seat's centre and fades in under
    // the copy, so the seat becomes the chip.
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const chipAnim = chip.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
        { opacity: 0, offset: 0.35 },
        { transform: "none", opacity: 1 },
      ],
      { duration: SEAT_FLY_MS, delay, easing, fill: "backwards" },
    );

    const flight = { ghost, anims: [ghostAnim, chipAnim] };
    flights.push(flight);
    ghostAnim.onfinish = () => ghost.remove();
    ghostAnim.oncancel = () => ghost.remove();
  }
  return () => {
    for (const f of flights) {
      for (const a of f.anims) a.cancel();
      f.ghost.remove();
    }
  };
}
