// One page-wide veil for screen changes that are NOT route changes (Home's
// lobby switching to Solo, the Together chooser, a name prompt...). The route
// wrapper in App.tsx (AnimatedRoutes) already fades out and back in on every
// route change; these in-page switches used to cut in a single frame. Calling
// fadeViewSwap(run) fades that same wrapper out, runs the switch while nothing
// shows, scrolls to the top, and fades back in (Felix, 13 Dec 2026: "no
// flashing, no abrupt lands").

import { UI_EXIT_MS } from "@/lib/animationTiming";

let veiled = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((fn) => fn());

export const subscribePageVeil = (fn: () => void) => {
  subs.add(fn);
  return () => { subs.delete(fn); };
};
export const pageVeiled = () => veiled;

let pending: number | undefined;
let queued: (() => void) | null = null;
let swapping = false;

const reducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/** Fade the page out, run `swap` while hidden, then fade back in. */
export function fadeViewSwap(swap: () => void): void {
  // Called from inside a swap (a switch that leads straight to another): the
  // page is already hidden, so just run it.
  if (typeof window === "undefined" || swapping || reducedMotion()) {
    swap();
    return;
  }
  // A second switch while the first is still hidden: only the latest wins,
  // in order, inside the same veil.
  if (pending !== undefined && queued) {
    const first = queued;
    queued = () => { first(); swap(); };
    return;
  }
  queued = swap;
  veiled = true;
  emit();
  pending = window.setTimeout(() => {
    const run = queued;
    queued = null;
    pending = undefined;
    swapping = true;
    try { run?.(); } finally { swapping = false; }
    window.scrollTo(0, 0);
    // Let React commit the new screen (and the old one's cleanups run)
    // before the wrapper fades back in.
    window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        veiled = false;
        emit();
      });
    }, 0);
  }, UI_EXIT_MS);
}
