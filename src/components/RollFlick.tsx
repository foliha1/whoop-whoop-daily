import React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { ActionButton } from "@/components/together/TogetherControls";
import { hapticImpact } from "@/lib/haptics";

// Centre "Your Roll!": tap it, or grab it and flick it like tossing the die.
// A drag follows the finger (with a little resistance); letting go fast
// enough, or far enough, throws the button off in that direction and rolls.
// A slow, short drag springs back and rolls nothing, so a nervous thumb never
// rolls by accident. A plain tap still rolls, for mice and anyone who can't
// swipe.

const DRAG_START_PX = 8;      // movement before a press counts as a drag
const FOLLOW = 0.75;          // how much of the finger's travel the button follows
const MAX_PULL_PX = 140;      // follow cap, so it never leaves the card area mid-drag
const FLICK_SPEED = 0.45;     // px/ms at release that counts as a flick
const FLICK_DIST_PX = 70;     // or a long enough drag
const THROW_PX = 420;         // how far the button flies when thrown
const THROW_MS = 0.26;        // seconds
const SPRING_BACK = { type: "spring", stiffness: 520, damping: 30 } as const;

type Sample = { x: number; y: number; t: number };

export const RollFlick: React.FC<{ onRoll: () => void }> = ({ onRoll }) => {
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(1);
  // Tilts a little with sideways travel, like a die leaving the hand.
  const rotate = useTransform(x, [-MAX_PULL_PX, 0, MAX_PULL_PX], [-10, 0, 10]);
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

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (fired.current || e.button > 0) return;
    const s = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    start.current = s;
    samples.current = [s];
    dragged.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not needed to work */ }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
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

  const endDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const s0 = start.current;
    start.current = null;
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
    if (reduceMotion) {
      roll();
      return;
    }
    // Throw along the release direction (or the drag direction if the finger
    // stopped before letting go).
    const [ux, uy] = speed > 0.05 ? [vx / speed, vy / speed] : [dx / dist, dy / dist];
    const ease = [0.2, 0.6, 0.35, 1] as const;
    animate(x, x.get() + ux * THROW_PX, { duration: THROW_MS, ease });
    animate(y, y.get() + uy * THROW_PX, { duration: THROW_MS, ease });
    animate(opacity, 0, { duration: THROW_MS, ease: "easeIn" });
    // Roll as it leaves the hand, so the die hero starts while it flies.
    window.setTimeout(roll, THROW_MS * 1000 * 0.5);
  };

  return (
    <motion.div
      data-testid="roll-flick"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      style={{
        x, y, rotate, opacity,
        display: "flex", width: "100%", height: "100%",
        // The page must not scroll or zoom while the button is being thrown.
        touchAction: "none",
        cursor: "grab",
      }}
    >
      <ActionButton
        kind="YOUR_ROLL"
        label="Your Roll!"
        onClick={() => {
          // A drag ends in a click too; only a real tap rolls from here.
          if (dragged.current) { dragged.current = false; return; }
          roll();
        }}
      />
    </motion.div>
  );
};

export default RollFlick;
