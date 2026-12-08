import React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { hapticImpact } from "@/lib/haptics";
import { playDieGrab, playDieToss } from "@/lib/sounds";
import { FONT_FAMILY, RAW } from "@/lib/tokens";
import { MatchDie } from "@/components/MatchDie";

// Centre "Your Roll!": the real match die (the same CSS cube the roll hero
// tumbles) with "Your Roll!" on its front face, resting turned a little so its
// top and side show. It stays where it is: dragging spins it around in place
// (Felix, 8 Dec 2026), like turning a die in your fingers. Let go with a fast
// spin and it rolls: the roll hero carries on from that pose, spinning the
// same way. A slow spin settles back to rest and rolls nothing, so a nervous
// thumb never rolls by accident. A plain tap (or Space) still rolls. With
// reduced motion it is a flat face that a flick or tap rolls.

const DRAG_START_PX = 8;      // movement before a press counts as a drag
const FOLLOW = 0.75;          // how much of the finger's travel the button follows
const MAX_PULL_PX = 140;      // follow cap, so it never leaves the card area mid-drag
const FLICK_SPEED = 0.45;     // px/ms at release that counts as a flick
const FLICK_DIST_PX = 70;     // or a long enough drag
const SLIDE_MAX_PX = 110;     // how far a pushed die keeps sliding
const SLIDE_S = 0.6;          // seconds
const SPRING_BACK = { type: "spring", stiffness: 520, damping: 30 } as const;
const BASE_TILT = -3.65;      // same resting tilt as the die in the tray (flat face)
/** Resting pose of the 3D die: turned so the top and right faces show. */
export const DIE_REST_POSE = { x: -16, y: -24 } as const;
/** A cube's front face sits half a die nearer the camera (MatchDie's 420px
 *  perspective), so it looks ~1.3× its size; this keeps the visible die the
 *  size the layout asked for, 3D corners included. */
export const cubeSizeFor = (visual: number) => Math.round(visual / 1.4);
const SPIN_PER_PX = 0.55;     // degrees the cube turns per px of drag
const SPIN_PERIOD_PX = 360 / SPIN_PER_PX; // drag for one full turn
const SPIN_ROLL_DIST_PX = 160; // or a long enough spin (about a quarter turn+)
const SPIN_CARRY_PX = 220;    // momentum after a rolling release, scaled by speed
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
  // 3D: the drag turns the cube in place (drag up = top rolls away).
  const rx = useTransform(y, (v) => DIE_REST_POSE.x - v * SPIN_PER_PX);
  const ry = useTransform(x, (v) => DIE_REST_POSE.y + v * SPIN_PER_PX);
  const cubeRef = React.useRef<HTMLDivElement | null>(null);
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  React.useEffect(() => {
    const write = () => {
      const a = rx.get(), b = ry.get();
      if (cubeRef.current) cubeRef.current.style.transform = `rotateX(${a}deg) rotateY(${b}deg)`;
      // The roll hero reads the pose it takes over from here.
      if (btnRef.current) btnRef.current.dataset.pose = `${a.toFixed(2)},${b.toFixed(2)}`;
    };
    write();
    const u1 = rx.on("change", write);
    const u2 = ry.on("change", write);
    return () => { u1(); u2(); };
  }, [rx, ry]);
  const flat = !!reduceMotion;
  const cube = cubeSizeFor(size);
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
    // Flat face: follows the finger a little. Cube: spins, no limit.
    x.set(flat ? pull(dx) : dx);
    y.set(flat ? pull(dy) : dy);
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
    const flick = !cancelled && (speed >= FLICK_SPEED || dist >= (flat ? FLICK_DIST_PX : SPIN_ROLL_DIST_PX));
    if (!flick) {
      if (!flat) {
        // Settle to the nearest resting turn, never unwinding whole spins.
        x.set(x.get() - Math.round(x.get() / SPIN_PERIOD_PX) * SPIN_PERIOD_PX);
        y.set(y.get() - Math.round(y.get() / SPIN_PERIOD_PX) * SPIN_PERIOD_PX);
      }
      animate(x, 0, SPRING_BACK);
      animate(y, 0, SPRING_BACK);
      return;
    }
    // Which way it was spun, for the roll hero to keep going the same way.
    if (!flat && btnRef.current) {
      const sx = Math.abs(vy) > 0.05 ? -Math.sign(vy) : 0; // rotateX grows when dragged up
      const sy = Math.abs(vx) > 0.05 ? Math.sign(vx) : 0;
      btnRef.current.dataset.spin = `${sx},${sy}`;
    }
    hapticImpact();
    // Roll the moment it leaves the hand: the roll hero picks the die up from
    // wherever it is and tumbles it into the middle. Until the hero arrives
    // (a network round trip in Together) it keeps sliding the way it was
    // pushed, slowing down, never fading.
    roll();
    if (reduceMotion) return;
    const [ux, uy] = speed > 0.05 ? [vx / speed, vy / speed] : [dx / dist, dy / dist];
    const ease = [0.22, 1, 0.36, 1] as const;
    // Keep going until the roll hero takes over: the cube keeps spinning in
    // place; the flat face keeps sliding the way it was pushed.
    const carry = flat ? Math.min(SLIDE_MAX_PX, 40 + speed * 60) : SPIN_CARRY_PX * Math.min(2, Math.max(0.6, speed));
    animate(x, x.get() + ux * carry, { duration: SLIDE_S, ease });
    animate(y, y.get() + uy * carry, { duration: SLIDE_S, ease });
  };

  return (
    <motion.button
      type="button"
      ref={(el: HTMLButtonElement | null) => {
        btnRef.current = el;
        if (typeof dieRef === "function") dieRef(el);
        else if (dieRef) (dieRef as React.MutableRefObject<HTMLButtonElement | null>).current = el;
      }}
      data-cube={flat ? undefined : cube}
      data-testid="roll-flick"
      className="ww-no-press"
      aria-label="Your roll. Tap or spin the die to roll it."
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
        scale,
        ...(flat ? {
          x, y, rotate,
          background: RAW.cream,
          border: `2px solid ${RAW.warmBlack}`,
          borderRadius: 8,
        } : {}),
        width: size, height: size, flex: "none",
        boxSizing: "border-box",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
        // The page must not scroll or zoom while the die is being thrown.
        touchAction: "none",
        cursor: "grab",
      }}
    >
      {flat ? <DieLetters size={size} /> : (
        <MatchDie
          size={cube}
          attribute="SHAPE"
          faceIndex={0}
          rotation={`rotateX(${DIE_REST_POSE.x}deg) rotateY(${DIE_REST_POSE.y}deg)`}
          cubeRef={cubeRef}
          frontContent={<FrontFace size={cube} />}
        />
      )}
    </motion.button>
  );
};

/** Lettering for the centre die's face: "Your / Roll!". Shared with the roll hero, which
 *  shows it until the tumble starts so the hand-off is seamless. */
export const DieLetters: React.FC<{ size: number; top?: string; bottom?: string }> = ({
  size, top = "Your", bottom = "Roll!",
}) => {
  // Long names step the type down so they stay on one line.
  const longest = Math.max(top.length, bottom.length, 5);
  const fit = Math.min(1, 7 / longest);
  return (
    <span style={{
      display: "flex", flexDirection: "column", alignItems: "center",
      color: RAW.warmBlack, fontFamily: FONT_FAMILY,
      fontSize: Math.round(size * 0.27 * fit), lineHeight: 0.92,
      letterSpacing: "-0.01em", textAlign: "center", whiteSpace: "nowrap",
      userSelect: "none", pointerEvents: "none",
    }}>
      <span>{top}</span>
      <span>{bottom}</span>
    </span>
  );
};

/** The cube size and pose a centre die (RollFlick or DieFace) reports, for
 *  the roll hero to take over from. Empty for a flat face. */
export const readDieCube = (el: HTMLElement | null): {
  launchCube?: number; launchPose?: { x: number; y: number } | null; launchSpin?: { x: number; y: number } | null;
} => {
  const cube = Number(el?.dataset.cube);
  const pose = el?.dataset.pose?.split(",").map(Number);
  if (!el || !cube || !pose || pose.length !== 2 || pose.some((n) => !Number.isFinite(n))) return {};
  const spin = el.dataset.spin?.split(",").map(Number);
  return {
    launchCube: cube,
    launchPose: { x: pose[0], y: pose[1] },
    launchSpin: spin && spin.length === 2 && spin.every(Number.isFinite) ? { x: spin[0], y: spin[1] } : null,
  };
};

/** The "Your Roll!" front face, filling a MatchDie face. */
export const FrontFace: React.FC<{ size: number }> = ({ size }) => (
  <span style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
    <DieLetters size={size} />
  </span>
);

/** The centre die, static: the How to Play demo's die. The same cube and pose
 *  as RollFlick (flat face under reduced motion), with the same data-cube /
 *  data-pose the roll hero reads to take over. */
export const DieFace = React.forwardRef<HTMLDivElement, {
  size: number; style?: React.CSSProperties; testId?: string; flat?: boolean;
}>(({ size, style, testId, flat = false }, ref) => {
  const cube = cubeSizeFor(size);
  return (
    <div
      ref={ref}
      data-testid={testId}
      data-cube={flat ? undefined : cube}
      data-pose={flat ? undefined : `${DIE_REST_POSE.x},${DIE_REST_POSE.y}`}
      style={{
        width: size, height: size, flex: "none", boxSizing: "border-box",
        display: "flex", alignItems: "center", justifyContent: "center",
        ...(flat ? {
          background: RAW.cream, border: `2px solid ${RAW.warmBlack}`, borderRadius: 8,
          transform: `rotate(${BASE_TILT}deg)`,
        } : {}),
        ...style,
      }}
    >
      {flat ? <DieLetters size={size} /> : (
        <MatchDie
          size={cube}
          attribute="SHAPE"
          faceIndex={0}
          rotation={`rotateX(${DIE_REST_POSE.x}deg) rotateY(${DIE_REST_POSE.y}deg)`}
          frontContent={<FrontFace size={cube} />}
        />
      )}
    </div>
  );
});
DieFace.displayName = "DieFace";

export default RollFlick;
