import React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { hapticImpact } from "@/lib/haptics";
import { playDieGrab, playDieToss } from "@/lib/sounds";
import { COLORS, FONT_FAMILY, RAW } from "@/lib/tokens";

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
    playDieToss();
    onRoll();
  }, [onRoll]);

  // Desktop: Space (or Enter when nothing else has focus) rolls too.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || fired.current || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== " " && e.key !== "Enter") return;
      const t = e.target as HTMLElement | null;
      // Leave typing and other focused controls alone (our own die is fine:
      // its click handler would roll anyway, so this just gets there first).
      if (t && t.closest?.("input, textarea, select, [contenteditable='true'], button, a, [role='button']") &&
          !t.closest?.("[data-testid='roll-flick']")) return;
      e.preventDefault();
      hapticImpact();
      roll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [roll]);

  const pull = (d: number) => Math.max(-MAX_PULL_PX, Math.min(MAX_PULL_PX, d * FOLLOW));

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (fired.current || e.button > 0) return;
    const s = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    start.current = s;
    samples.current = [s];
    dragged.current = false;
    pressTo(1);
    playDieGrab();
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
      <DieLetters size={size} />
    </motion.button>
  );
};

/** Lettering for the centre die's face: "Your / Roll!" by default, or
 *  "Sam's / Roll" while someone else rolls. Shared with the roll hero, which
 *  shows it until the tumble starts so the hand-off is seamless. */
export const DieLetters: React.FC<{ size: number; top?: string; bottom?: string; muted?: boolean }> = ({
  size, top = "Your", bottom = "Roll!", muted = false,
}) => {
  // Long names step the type down so they stay on one line.
  const longest = Math.max(top.length, bottom.length, 5);
  const fit = Math.min(1, 7 / longest);
  return (
    <span style={{
      display: "flex", flexDirection: "column", alignItems: "center",
      color: RAW.warmBlack, opacity: muted ? 0.5 : 1, fontFamily: FONT_FAMILY,
      fontSize: Math.round(size * 0.27 * fit), lineHeight: 0.92,
      letterSpacing: "-0.01em", textAlign: "center", whiteSpace: "nowrap",
      userSelect: "none", pointerEvents: "none",
    }}>
      <span>{top}</span>
      <span>{bottom}</span>
    </span>
  );
};

/** "Sam's" (or "FELIX's") for a name, cut to fit a die face. */
export const rollOwnerLabel = (name: string): string => {
  const n = name.trim() || "Player";
  const short = n.length > 12 ? `${n.slice(0, 11)}…` : n;
  return `${short}'s`;
};

/** The centre die face, static: what everyone else sees while someone rolls,
 *  and the How to Play demo's die. Same face, border, size and tilt as RollFlick. */
export const DieFace = React.forwardRef<HTMLDivElement, {
  size: number; top?: string; bottom?: string; style?: React.CSSProperties; testId?: string;
  /** Someone else's roll: same die, greyed and not for tapping. */
  muted?: boolean;
}>(({ size, top, bottom, style, testId, muted = false }, ref) => (
  <div
    ref={ref}
    data-testid={testId}
    style={{
      width: size, height: size, flex: "none", boxSizing: "border-box",
      background: muted ? `color-mix(in srgb, ${RAW.cream} 70%, ${COLORS.panel})` : RAW.cream,
      border: `2px solid ${muted ? `color-mix(in srgb, ${RAW.warmBlack} 45%, transparent)` : RAW.warmBlack}`,
      borderRadius: 8,
      display: "flex", alignItems: "center", justifyContent: "center",
      transform: `rotate(${BASE_TILT}deg)`,
      ...style,
    }}
  >
    <DieLetters size={size} top={top} bottom={bottom} muted={muted} />
  </div>
));
DieFace.displayName = "DieFace";

export default RollFlick;
