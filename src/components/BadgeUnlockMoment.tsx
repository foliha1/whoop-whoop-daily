// ============================================================================
// BadgeUnlockMoment — the fanfare when today's Daily earns a badge.
//
// Plays between the end of the run and the results screen, one badge at a
// time (rarest first). A dark stage in both themes, so the badge art is the
// only bright thing: orange rays turn behind it, the badge spins in like a
// coin, lands with a flash ring, a confetti burst and a marimba fanfare, then
// "NEW BADGE!" stamps in above it.
//
// Reduced motion: no spin, rays or confetti; the badge and words fade in.
// The results screen then shows the same badges in the score panel (the
// "New badge!" row) and on the share image.
// ============================================================================

import React from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import { getBrandConfettiShapes } from "@/lib/confettiShapes";
import { SNOW_AT_LOAD } from "@/lib/snowSkin";
import { usePortalHost } from "@/hooks/usePortalHost";
import { badgeCriteria, badgeName } from "@/lib/badgeCatalog";
import { loadBadgeImage } from "@/lib/badgeImages";
import { badgeArt } from "@/lib/whoopTiers";
import { playBadge, playBadgeGlint, playBadgeMajor, playBadgeToss } from "@/lib/sounds";
import { isMajorBadge } from "@/lib/newBadges";
import { hapticSuccess } from "@/lib/haptics";
import { RAW, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

/** About when the spinning badge turns face-on and bursts (springs decide). */
export const BADGE_LAND_MS = 620;

// ── Motion rig ──────────────────────────────────────────────────────────────
// Springs, not keyframes (Felix, 11 Dec: the first cut felt still and linear).
// The badge is tossed up from below the screen, floats past its spot and
// settles back, spinning like a coin that slows down on its own. When the face
// turns to the player it bursts: a squash-and-puff, a flash ring, a shake of
// the stage, a ray pulse and a confetti blast from the badge itself.

class Spring {
  vel: number;
  private c: number;
  constructor(public v: number, public t: number, private k: number, zeta: number, vel = 0) {
    this.c = 2 * zeta * Math.sqrt(k);
    this.vel = vel;
  }
  step(dt: number) {
    const a = -this.k * (this.v - this.t) - this.c * this.vel;
    this.vel += a * dt;
    this.v += this.vel * dt;
  }
}

const CONFETTI_COLORS = [RAW.blue, RAW.orange, RAW.red, SNOW_AT_LOAD ? "#FFFFFF" : RAW.cream];

/** Three shots from the badge: a ring, then two side fountains. */
function fireBurst(x: number, y: number, major: boolean): () => void {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "1001" });
  document.body.appendChild(canvas);
  const fire = confetti.create(canvas, { resize: true, useWorker: false });
  const shapes = getBrandConfettiShapes();
  const base = { colors: CONFETTI_COLORS, shapes, disableForReducedMotion: true, origin: { x, y } };
  void fire({ ...base, particleCount: 70, spread: 360, startVelocity: 30, decay: 0.9, gravity: 0.65, scalar: 1.1, ticks: 200 });
  const timers: number[] = [];
  if (major) {
    // The big one: a second ring, a rain from the top and heavier fountains.
    timers.push(
      window.setTimeout(() => void fire({ ...base, particleCount: 90, spread: 360, startVelocity: 46, decay: 0.92, gravity: 0.6, scalar: 1.3, ticks: 240 }), 200),
      window.setTimeout(() => void fire({ ...base, particleCount: 70, angle: 270, spread: 120, startVelocity: 18, gravity: 0.7, ticks: 320, origin: { x: 0.5, y: -0.05 } }), 480),
      window.setTimeout(() => {
        void fire({ ...base, particleCount: 60, angle: 65, spread: 55, startVelocity: 60, gravity: 0.9, drift: 0.5, ticks: 300, origin: { x: 0.05, y: 0.95 } });
        void fire({ ...base, particleCount: 60, angle: 115, spread: 55, startVelocity: 60, gravity: 0.9, drift: -0.5, ticks: 300, origin: { x: 0.95, y: 0.95 } });
      }, 700),
    );
  }
  timers.push(
    window.setTimeout(() => {
      void fire({ ...base, particleCount: 45, angle: 60, spread: 50, startVelocity: 52, gravity: 0.9, drift: 0.4, ticks: 260, origin: { x: 0.08, y: 0.95 } });
      void fire({ ...base, particleCount: 45, angle: 120, spread: 50, startVelocity: 52, gravity: 0.9, drift: -0.4, ticks: 260, origin: { x: 0.92, y: 0.95 } });
    }, 140),
    window.setTimeout(() => {
      fire.reset();
      canvas.remove();
    }, major ? 5600 : 4200),
  );
  return () => {
    timers.forEach((t) => window.clearTimeout(t));
    fire.reset();
    canvas.remove();
  };
}

const BadgeUnlockMoment: React.FC<{
  badges: string[];
  mobile: boolean;
  onDone: () => void;
}> = ({ badges, mobile, onDone }) => {
  const host = usePortalHost("badge-unlock");
  const [index, setIndex] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const badgeRef = React.useRef<HTMLDivElement>(null);
  const raysRef = React.useRef<HTMLDivElement>(null);
  const [popped, setPopped] = React.useState(false);
  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const key = badges[index];
  const last = index >= badges.length - 1;
  const major = key ? isMajorBadge(key) : false;

  // Decode the art before the stage plays, so the spin never starts on an
  // empty frame. A failed image skips straight past that badge.
  React.useEffect(() => {
    let live = true;
    setReady(false);
    void loadBadgeImage(key).then((img) => {
      if (!live) return;
      if (img === null) {
        if (last) onDone();
        else setIndex((i) => i + 1);
        return;
      }
      setReady(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // The rig: one rAF loop per badge, writing transforms straight to the DOM.
  React.useEffect(() => {
    if (!ready) return;
    setPopped(false);
    buttonRef.current?.focus();
    const pop = (x: number, y: number) => {
      setPopped(true);
      if (major) playBadgeMajor();
      else playBadge();
      hapticSuccess();
      return reduced ? () => {} : fireBurst(x, y, major);
    };
    if (reduced) {
      const stop = pop(0.5, 0.42);
      return stop;
    }
    const vh = window.innerHeight / 100;
    // A major milestone is tossed higher and spins three times, not two.
    const y = new Spring(major ? 80 : 62, 0, 90, 0.55);
    const ry = major ? new Spring(0, 1080, 26, 0.9, 1900) : new Spring(0, 720, 26, 0.9, 1250);
    const sc = new Spring(0.45, 1, 140, 0.5);
    const rz = new Spring(-28, 0, 120, 0.35);
    const squash = new Spring(0, 0, 260, 0.3);
    const shakeX = new Spring(0, 0, 900, 0.18);
    const shakeY = new Spring(0, 0, 900, 0.18);
    const rays = new Spring(0.5, 1, 60, 0.6);
    // Major milestones arrive as a glowing white silhouette; the colour is
    // revealed at the landing and the glow burns off.
    const glow = new Spring(1, 1, 40, 1);
    let burst = false;
    let stopBurst: () => void = () => {};
    let glintTimer = 0;
    let last = performance.now();
    let raf = 0;
    playBadgeToss(major);
    const frame = (now: number) => {
      // Fixed small steps keep the springs stable on slow frames.
      let left = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (left > 0) {
        const dt = Math.min(left, 1 / 240);
        [y, ry, sc, rz, squash, shakeX, shakeY, rays, glow].forEach((q) => q.step(dt));
        left -= dt;
      }
      if (!burst && ry.v > ry.t - 70) {
        burst = true;
        glintTimer = window.setTimeout(playBadgeGlint, 520);
        const m = major ? 1.7 : 1;
        squash.vel = 7 * m;
        sc.vel += 2.2 * m;
        shakeX.vel = 220 * m;
        shakeY.vel = -160 * m;
        rays.vel = 2.5 * m;
        glow.t = 0;
        const r = badgeRef.current?.getBoundingClientRect();
        stopBurst = pop(
          r ? (r.left + r.width / 2) / window.innerWidth : 0.5,
          r ? (r.top + r.height / 2) / window.innerHeight : 0.42,
        );
      }
      const face = Math.abs(Math.cos((ry.v * Math.PI) / 180));
      const b = badgeRef.current;
      if (b) {
        const s1 = sc.v * (1 + squash.v * 0.08);
        const s2 = sc.v * (1 - squash.v * 0.08);
        b.style.transform = `translateY(${y.v * vh}px) perspective(900px) rotateZ(${rz.v}deg) rotateY(${ry.v}deg) scale(${s1}, ${s2})`;
        if (major) {
          const g = Math.max(0, glow.v);
          const pulse = burst ? 0 : 6 * Math.sin(now / 90);
          b.style.filter = `drop-shadow(0 0 ${Math.max(0, 10 + 34 * g + pulse)}px rgba(248,242,233,${(0.95 * g).toFixed(3)})) drop-shadow(0 14px 30px rgba(0,0,0,${burst ? 0.45 : 0.2}))`;
        } else {
          b.style.filter = `brightness(${0.7 + 0.3 * face}) drop-shadow(0 14px 30px rgba(0,0,0,0.45))`;
        }
        b.style.opacity = "1";
      }
      if (stageRef.current) stageRef.current.style.transform = `translate(${shakeX.v * 0.05}px, ${shakeY.v * 0.05}px)`;
      if (raysRef.current) raysRef.current.style.scale = String(rays.v);
      raf = window.requestAnimationFrame(frame);
    };
    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(glintTimer);
      stopBurst();
    };
  }, [ready, key, reduced, major]);

  const next = React.useCallback(() => {
    if (leaving) return;
    if (!last) {
      setIndex((i) => i + 1);
      return;
    }
    setLeaving(true);
    window.setTimeout(onDone, reduced ? 0 : 260);
  }, [last, leaving, onDone, reduced]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next]);

  if (!host || !key) return null;
  const art = badgeArt(key);
  const size = major
    ? mobile ? "min(76vw, 292px)" : "min(56vw, 330px)"
    : mobile ? "min(62vw, 232px)" : "min(48vw, 264px)";
  const title = major
    ? tr("Milestone!")
    : badges.length > 1 ? tr("New badge {n} of {total}", { n: index + 1, total: badges.length }) : tr("New Badge!");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} ${badgeName(key)}`}
      data-testid="badge-unlock"
      data-badge={key}
      className={`ww-unlock${leaving ? " ww-unlock-leave" : ""}${reduced ? " ww-unlock-reduced" : ""}${major ? " ww-unlock-major" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && ready) next();
      }}
      style={{
        position: "fixed",
        inset: 0,
        height: "var(--ww-vh, 100vh)",
        zIndex: 1000,
        background: RAW.warmBlack,
        color: RAW.cream,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: SPACE[6],
        boxSizing: "border-box",
        overflow: "hidden",
        textAlign: "center",
      }}
    >
      {/* Rays sit behind everything and never take taps. */}
      <div ref={raysRef} aria-hidden="true" className="ww-unlock-rays" />

      {ready && popped && major && !reduced && <div aria-hidden="true" className="ww-unlock-flash" />}
      {ready && (
        <div
          key={key}
          ref={stageRef}
          data-popped={popped ? "1" : undefined}
          className="ww-unlock-stage"
          style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}
        >
          <p
            className="ww-unlock-stamp"
            style={{
              ...textStyle("hero", mobile),
              color: RAW.cream,
              margin: 0,
              marginBottom: SPACE[6],
              textTransform: "uppercase",
            }}
          >
            {title}
          </p>
          <div style={{ position: "relative", width: size, height: size, flex: "0 0 auto" }}>
            <span aria-hidden="true" className="ww-unlock-ring" />
            <div
              ref={badgeRef}
              className="ww-unlock-badge"
              style={{ position: "absolute", inset: 0, opacity: reduced ? 1 : 0, willChange: "transform" }}
            >
              {art && (
                <img
                  src={art}
                  alt=""
                  draggable={false}
                  style={{ display: "block", width: "100%", height: "100%" }}
                />
              )}
              {/* Hidden until the landing: a white copy of the art over the real one. */}
              {art && major && !reduced && (
                <img
                  src={art}
                  alt=""
                  draggable={false}
                  aria-hidden="true"
                  className="ww-unlock-white"
                  style={{ display: "block", width: "100%", height: "100%", position: "absolute", inset: 0 }}
                />
              )}
              {/* The buttons' two-bar glint, in the badge's circle. */}
              <span aria-hidden="true" className="ww-unlock-shine">
                <span className="ww-unlock-glint-thin" />
                <span className="ww-unlock-glint-wide" />
              </span>
            </div>
          </div>
          <h2
            className="ww-unlock-words"
            style={{ ...textStyle("heading", mobile), color: RAW.cream, margin: 0, marginTop: SPACE[8] }}
          >
            {badgeName(key)}
          </h2>
          <p
            className="ww-unlock-words"
            style={{
              ...textStyle("body", mobile),
              color: "rgba(248, 242, 233, 0.75)",
              margin: 0,
              marginTop: SPACE[2],
              maxWidth: 320,
            }}
          >
            {badgeCriteria(key)}
          </p>
          <button
            ref={buttonRef}
            type="button"
            data-testid="badge-unlock-next"
            className="ww-press ww-unlock-words ww-unlock-button"
            onClick={next}
            style={{
              ...buttonStyle("accent", "lg", { mobile }),
              // The words class fades it in after the burst; drop the
              // button's own opacity so the class can hold it at 0 first.
              opacity: undefined,
              marginTop: SPACE[10],
              minWidth: 200,
            }}
          >
            {last ? tr("Nice!") : tr("Next badge")}
          </button>
        </div>
      )}
    </div>,
    host,
  );
};

export default BadgeUnlockMoment;
