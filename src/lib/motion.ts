// ============================================================================
// The motion kit: the few named curves and the one spring every new animation
// should use, so everything in the game moves like it belongs together.
//
// Rules (learned from studying xando.space, Dec 2026):
//   1. Pick a curve from EASE, never a new cubic-bezier literal.
//   2. Things that arrive use a spring (springKeyframes): they overshoot a
//      touch, come back and settle, which reads as ARRIVING, not appearing.
//   3. Nothing teleports. If an object goes somewhere (a matched pair to its
//      player's score), it travels there.
//   4. Answer on the press. Visual feedback starts on pointerdown, before any
//      game work (installInstantPress makes :active fire at once on iPhone).
//   5. Move only transform and opacity, and respect reduced motion.
//
// CSS reads the same curves as --ww-ease-* (written onto :root by
// applyMotionVars, called from applyAnimationTimingVars) so CSS and JS never
// drift. Existing animations keep their own literals until they are touched.
// ============================================================================

type Bezier = readonly [number, number, number, number];

/** The named curves. Values match what the app already uses most. */
export const EASE = {
  /** Default for anything entering or moving into place (UI_EASE). */
  out: [0.23, 1, 0.32, 1],
  /** Long, deep deceleration: big travels, die tumbles, scroll reveals. */
  outDeep: [0.16, 1, 0.3, 1],
  /** Presses and quick feedback (card and button press, score bump). */
  press: [0.33, 0, 0.2, 1],
  /** Card flips. */
  flip: [0.4, 0, 0.2, 1],
  /** Things that go from one place to another on screen: start, travel, land. */
  travel: [0.45, 0.05, 0.25, 1],
  /** Leaving: speeds up as it goes. */
  in: [0.4, 0, 1, 1],
  /** Symmetric breathing loops. */
  inOut: [0.5, 0, 0.5, 1],
  /** One-shot pop with a small overshoot, when a real spring is overkill. */
  pop: [0.34, 1.56, 0.64, 1],
} as const satisfies Record<string, Bezier>;

export type EaseName = keyof typeof EASE;

/** CSS string for a named curve: `cubic-bezier(0.23, 1, 0.32, 1)`. */
export const cssEase = (name: EaseName): string => `cubic-bezier(${EASE[name].join(", ")})`;

/** Where a named curve is at time t (0..1): solves the bezier like CSS does. */
export function easeAt(name: EaseName, t: number): number {
  const [x1, y1, x2, y2] = EASE[name];
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const bx = (u: number) => 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3;
  const by = (u: number) => 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3;
  // Bisection: robust for every curve in EASE (x is monotonic).
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 30; i++) {
    u = (lo + hi) / 2;
    if (bx(u) < t) lo = u; else hi = u;
  }
  return by(u);
}

/**
 * Named springs. Stiffness and damping per unit mass, as in Motion.
 * settle: a touch under critical, arrives with a hint of give.
 * bouncy: livelier, for celebratory pops.
 */
export const SPRING = {
  settle: { stiffness: 240, damping: 12.5 },
  bouncy: { stiffness: 420, damping: 14 },
} as const;

export type SpringName = keyof typeof SPRING;

/**
 * A real damped spring from `from` to `to`, stepped at 60 fps and returned as
 * values plus the time it takes to settle. Hand the values to the browser as
 * keyframes (element.animate with easing "linear") so it plays on the
 * compositor and never depends on React re-rendering.
 */
export function springKeyframes(
  from: number,
  to: number,
  spring: SpringName | { stiffness: number; damping: number } = "settle",
): { values: number[]; durationMs: number } {
  const { stiffness: k, damping: c } = typeof spring === "string" ? SPRING[spring] : spring;
  const dt = 1 / 60;
  let x = from;
  let v = 0;
  const values: number[] = [from];
  for (let i = 0; i < 180; i++) {
    // Small sub-steps keep a stiff spring stable at 60 fps.
    for (let s = 0; s < 4; s++) {
      v += (-k * (x - to) - c * v) * (dt / 4);
      x += v * (dt / 4);
    }
    values.push(x);
    if (i > 8 && Math.abs(x - to) < 0.001 * Math.max(1, Math.abs(to - from)) && Math.abs(v) < 0.02) break;
  }
  values[values.length - 1] = to;
  return { values, durationMs: Math.round(((values.length - 1) * 1000) / 60) };
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/**
 * A pop: the element swells to `peak` in a few quick frames, then a real
 * spring brings it back to rest with a little give. Used when something lands
 * on it. Returns the Animation, or null under reduced motion.
 */
export function springPop(
  el: Element | null,
  peak = 1.08,
  spring: SpringName = "bouncy",
): Animation | null {
  if (!el || prefersReducedMotion() || typeof (el as HTMLElement).animate !== "function") return null;
  const rise = [0.45, 0.8, 0.96].map((t) => 1 + (peak - 1) * t); // ~50 ms, eased out
  const { values } = springKeyframes(peak, 1, spring);
  const all = [1, ...rise, ...values];
  return (el as HTMLElement).animate(
    all.map((s) => ({ transform: `scale(${s.toFixed(4)})` })),
    { duration: Math.round(((all.length - 1) * 1000) / 60), easing: "linear" },
  );
}

/** Writes the curves onto :root as --ww-ease-out, --ww-ease-press, ... */
export function applyMotionVars(root: HTMLElement = document.documentElement): void {
  (Object.keys(EASE) as EaseName[]).forEach((name) => {
    const prop = name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    root.style.setProperty(`--ww-ease-${prop}`, cssEase(name));
  });
}

/**
 * iPhone Safari only shows :active (our button press) if some touchstart
 * listener exists; without one the press shows late or not at all on a quick
 * tap. One passive no-op listener makes every button sink the moment a finger
 * lands. Call once at startup.
 */
export function installInstantPress(): void {
  if (typeof document === "undefined") return;
  document.addEventListener("touchstart", () => {}, { passive: true });
}
