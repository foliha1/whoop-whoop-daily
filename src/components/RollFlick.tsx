import React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { hapticImpact } from "@/lib/haptics";
import { FONT_FAMILY, RAW } from "@/lib/tokens";

// Centre "Your Roll!": the match die itself (cream face, ink border, the
// hero die's size and the tray's tilt) with "Your Roll!" on its face. Tap it,
// or grab it and flick it like tossing the die.
// A drag follows the finger (with a little resistance); letting go fast
// enough, or far enough, rolls at once and the die keeps sliding the way it
// was pushed until the roll hero picks it up from that spot and tumbles it
// into the middle. A slow, short drag springs back and rolls nothing, so a
// nervous thumb never rolls by accident. A plain tap still rolls, for mice
// and anyone who can't swipe.

const DRAG_START_PX = 8;      // movement before a press counts as a drag
const FOLLOW = 0.75;          // how much of the finger's travel the button follows
const MAX_PULL_PX = 140;      // follow cap, so it never leaves the card area mid-drag
const FLICK_SPEED = 0.45;     // px/ms at release that counts as a flick
const FLICK_DIST_PX = 70;     // or a long enough drag
const SLIDE_MAX_PX = 110;     // how far a pushed die keeps sliding
const SLIDE_S = 0.6;          // seconds
const SPRING_BACK = { type: "spring", stiffness: 520, damping: 30 } as const;
const BASE_TILT = -3.65;      // same resting tilt as the die in the tray
const PRESS = { duration: 0.08, ease: [0.33, 0, 0.2, 1] as const };
const RELEASE = { type: "spring", stiffness: 520, damping: 22, mass: 0.6 } as const;

type Sample = { x: number; y: number; t: number };

export const RollFlick: React.FC<{
  onRoll: () => void;
  size: number;
  dieRef?: React.Ref<HTMLButtonElement>;
}> = ({ onRoll, size, dieRef }) => {
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  // Tilts a little with sideways travel, like a die leaving the hand.
  const rotate = useTransform(x, [-MAX_PULL_PX, 0, MAX_PULL_PX], [BASE_TILT - 12, BASE_TILT, BASE_TILT + 12]);
  // Sinks a little under the finger, like the cards and buttons do.
  const press = useMotionValue(0);
  const scale = useTransform(press, [0, 1], [1, 0.96]);
  const pressTo = (v: number) => { if (!reduceMotion) animate(press, v, v ? PRESS : RELEASE); };
  const start = React.useRef<Sample | null>(null);
  const samples = React.useRef<Sample[]>([]);
  const dragged = React.useRef(false);
  const fired = React.useRef(false);

  const roll = React.useCallback(() => {
    if (fired.current) return;
    fired.current = true;
    onRoll();
  }, [onRoll]);

  const pull = (d: number) => Math.max(-MAX_PULL_PX, Math.min(MAX_PULL_PX, d * FOLLOW));

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (fired.current || e.button > 0) return;
    const s = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    start.current = s;
    samples.current = [s];
    dragged.current = false;
    pressTo(1);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not needed to work */ }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const s0 = start.current;
    if (!s0 || fired.current) return;
    const dx = e.clientX - s0.x;
    const dy = e.clientY - s0.y;
    if (!dragged.current && Math.hypot(dx, dy) < DRAG_START_PX) return;
    dragged.current = true;
    samples.current.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (samples.current.length > 6) samples.current.shift();
    x.set(pull(dx));
    y.set(pull(dy));
  };

  const endDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const s0 = start.current;
    start.current = null;
    pressTo(0);
    if (!s0 || !dragged.current || fired.current) return;
    const dx = e.clientX - s0.x;
    const dy = e.clientY - s0.y;
    // Release speed from the last ~80 ms of movement.
    const last = samples.current[samples.current.length - 1];
    const first = samples.current.find((p) => last.t - p.t <= 80) ?? samples.current[0];
    const dt = Math.max(1, last.t - first.t);
    const vx = (last.x - first.x) / dt;
    const vy = (last.y - first.y) / dt;
    const speed = Math.hypot(vx, vy);
    const dist = Math.hypot(dx, dy);
    const flick = !cancelled && (speed >= FLICK_SPEED || dist >= FLICK_DIST_PX);
    if (!flick) {
      animate(x, 0, SPRING_BACK);
      animate(y, 0, SPRING_BACK);
      return;
    }
    hapticImpact();
    // Roll the moment it leaves the hand: the roll hero picks the die up from
    // wherever it is and tumbles it into the middle. Until the hero arrives
    // (a network round trip in Together) it keeps sliding the way it was
    // pushed, slowing down, never fading.
    roll();
    if (reduceMotion) return;
    const [ux, uy] = speed > 0.05 ? [vx / speed, vy / speed] : [dx / dist, dy / dist];
    const slide = Math.min(SLIDE_MAX_PX, 40 + speed * 60);
    const ease = [0.22, 1, 0.36, 1] as const;
    animate(x, x.get() + ux * slide, { duration: SLIDE_S, ease });
    animate(y, y.get() + uy * slide, { duration: SLIDE_S, ease });
  };

  return (
    <motion.button
      type="button"
      ref={dieRef}
      data-testid="roll-flick"
      className="ww-no-press"
      aria-label="Your roll. Tap or flick the die to roll it."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      onClick={() => {
        // A drag ends in a click too; only a real tap (or Enter/Space) rolls.
        if (dragged.current) { dragged.current = false; return; }
        hapticImpact();
        roll();
      }}
      style={{
        all: "unset",
        x, y, rotate, scale,
        width: size, height: size, flex: "none",
        boxSizing: "border-box",
        background: RAW.cream,
        border: `2px solid ${RAW.warmBlack}`,
        borderRadius: 8,
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
        // The page must not scroll or zoom while the die is being thrown.
        touchAction: "none",
        cursor: "grab",
      }}
    >
      <YourRollLetters size={size} />
    </motion.button>
  );
};

/** "Your Roll!" lettering for a die face of `size` px. Shared with the roll
 *  hero, which shows it until the tumble starts so the hand-off is seamless. */
export const YourRollLetters: React.FC<{ size: number }> = ({ size }) => (
  <span style={{
    display: "flex", flexDirection: "column", alignItems: "center",
    color: RAW.warmBlack, fontFamily: FONT_FAMILY,
    fontSize: Math.round(size * 0.27), lineHeight: 0.92,
    letterSpacing: "-0.01em", textAlign: "center",
    userSelect: "none", pointerEvents: "none",
  }}>
    <span>Your</span>
    <span>Roll!</span>
  </span>
);

export default RollFlick;
