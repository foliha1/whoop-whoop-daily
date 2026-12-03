// ============================================================================
// Holiday Snow: the moving parts. Purely decorative, all pointer-events none.
//
// - Falling snow: a fixed full-viewport canvas of small round dots that drift
//   down with a gentle sway. Light mode gives each dot a faint ink rim so
//   white still reads on cream; night mode uses soft cream dots.
//   On Christmas Day a few dots fall as tiny stars, and on 1 Jan the snow
//   turns to brand confetti and every other trace of snow goes (snowDay in
//   src/lib/snowSkin.ts, checked live, so midnight flips it without a reload).
// - Drift: on Home, snow slowly piles up along the bottom edge.
// - Sleigh: on Christmas Eve, Santa's sleigh crosses the sky behind the page
//   now and then, from either side, angled along its path.
// - Snow puff: tapping a capped button knocks a few flakes off its cap.
//
// Like the Spook ghost, none of it renders with the skin off or under reduced
// motion, it stops while the tab is hidden, and it fades out promptly while a
// Daily run or a live Solo or Together game is in progress (the shared
// setSpookGhostPaused signal), so it never drifts over cards being memorised.
// ============================================================================

import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { SNOW_AT_LOAD, snowDay } from "@/lib/snowSkin";
import { isSpookGhostPaused, subscribeSpookGhostPaused } from "@/components/SpookGhost";
import sleighSvg from "../assets/snow/sleigh.svg?raw";

/** Keep in step with the opacity transitions below. */
const FADE_MS = 450;

/** Brand confetti for New Year's Day: red, blue, orange (literal RAW hexes). */
const CONFETTI = ["#d72229", "#0072B2", "#E79024"];
const STAR = "#E79024";

type Flake = {
  x: number;
  y: number;
  r: number;
  v: number;
  ph: number;
  amp: number;
  f: number;
  kind: "dot" | "star" | "confetti";
  color: string;
  spin: number;
};

const isReducedMotion = (): boolean => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

const isNight = (): boolean => document.documentElement.getAttribute("data-theme") === "night";

/** About one flake per 6,000 px², capped so big screens stay calm. */
const flakeCount = (w: number, h: number): number =>
  Math.max(12, Math.min(90, Math.round((w * h) / 6000)));

function makeFlake(w: number, h: number, anywhere: boolean): Flake {
  const day = snowDay();
  const kind: Flake["kind"] =
    day === "newyear" ? "confetti" : day === "xmas" && Math.random() < 0.2 ? "star" : "dot";
  return {
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -8,
    r: kind === "star" ? 4.6 + Math.random() * 2.2 : 1.2 + Math.random() * 2.6,
    v: (kind === "confetti" ? 30 : 14) + Math.random() * 26, // px per second
    ph: Math.random() * Math.PI * 2,
    amp: 6 + Math.random() * 14,
    f: 0.5 + Math.random() * 0.6,
    kind,
    color: kind === "confetti" ? CONFETTI[Math.floor(Math.random() * CONFETTI.length)] : STAR,
    spin: Math.random() * Math.PI * 2,
  };
}

/** Shared pause, faded: `paused` drives the fade, `shown` unmounts after it. */
function usePausedFade(): { paused: boolean; shown: boolean } {
  const [paused, setPaused] = useState(isSpookGhostPaused);
  const [shown, setShown] = useState(!isSpookGhostPaused());
  useEffect(() => {
    let t: number | undefined;
    const sync = () => {
      const p = isSpookGhostPaused();
      setPaused(p);
      window.clearTimeout(t);
      if (p) t = window.setTimeout(() => setShown(false), FADE_MS + 50);
      else setShown(true);
    };
    const unsub = subscribeSpookGhostPaused(sync);
    return () => {
      window.clearTimeout(t);
      unsub();
    };
  }, []);
  return { paused, shown };
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  // Four-point sparkle, the same family as the brand's star shapes.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.38;
    const t = (i * Math.PI) / 4;
    ctx.lineTo(Math.cos(t) * rad, Math.sin(t) * rad);
  }
  ctx.closePath();
  ctx.restore();
}

const Snowfall: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { paused, shown } = usePausedFade();

  useEffect(() => {
    if (!shown) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = flakeCount(w, h);
      while (flakes.length < n) flakes.push(makeFlake(w, h, true));
      flakes = flakes.slice(0, n);
    };
    resize();

    let raf = 0;
    let last = performance.now();
    let checked = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // Once a second: if New Year's Day has begun, any snow still falling
      // turns to confetti on the spot.
      if (now - checked > 1000) {
        checked = now;
        if (snowDay() === "newyear") {
          for (const fl of flakes) {
            if (fl.kind !== "confetti") Object.assign(fl, makeFlake(w, h, false), { x: fl.x, y: fl.y });
          }
        }
      }
      ctx.clearRect(0, 0, w, h);
      const night = isNight();
      ctx.strokeStyle = "rgba(35, 31, 32, 0.22)";
      ctx.lineWidth = 1;
      for (const fl of flakes) {
        fl.y += fl.v * dt;
        fl.ph += dt * fl.f;
        fl.spin += dt * (fl.kind === "confetti" ? 3 : 0.6);
        if (fl.y > h + 8) Object.assign(fl, makeFlake(w, h, false));
        const x = fl.x + Math.sin(fl.ph) * fl.amp;
        if (fl.kind === "dot") {
          ctx.beginPath();
          ctx.arc(x, fl.y, fl.r, 0, Math.PI * 2);
          ctx.fillStyle = night ? "rgba(248, 242, 233, 0.85)" : "#FFFFFF";
          ctx.fill();
          if (!night) ctx.stroke();
        } else if (fl.kind === "star") {
          drawStar(ctx, x, fl.y, fl.r, fl.spin);
          ctx.fillStyle = fl.color;
          ctx.fill();
          if (!night) ctx.stroke();
        } else {
          // Confetti: a small tumbling strip; its width follows the spin.
          ctx.save();
          ctx.translate(x, fl.y);
          ctx.rotate(fl.spin * 0.5);
          ctx.fillStyle = fl.color;
          const cw = 2 + Math.abs(Math.cos(fl.spin)) * fl.r * 1.6;
          ctx.fillRect(-cw / 2, -fl.r * 1.4, cw, fl.r * 2.8);
          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(frame);
    };
    const start = () => {
      window.cancelAnimationFrame(raf);
      if (document.hidden) return;
      last = performance.now();
      raf = window.requestAnimationFrame(frame);
    };
    start();
    document.addEventListener("visibilitychange", start);
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("resize", resize);
    };
  }, [shown]);

  if (!shown) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="snow-fall"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 30,
        opacity: paused ? 0 : 1,
        transition: `opacity ${FADE_MS}ms ease`,
      }}
    />
  );
};

/** Home only: snow builds up along the bottom edge over about three minutes. */
const Drift: React.FC = () => {
  const { pathname } = useLocation();
  const { paused, shown } = usePausedFade();
  if (pathname !== "/" || !shown) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="snow-drift"
      className="ww-snow-drift"
      style={{ opacity: paused ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}
    />
  );
};

type Flight = { id: number; sx: number; sy: number; ex: number; ey: number; rot: number; flip: 1 | -1; ms: number };

/** One crossing: a random side, height and climb, angled along its path. */
function planFlight(id: number): Flight {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const size = Math.min(280, Math.max(150, w * 0.44));
  const fromLeft = Math.random() < 0.5;
  const sy = h * (0.08 + Math.random() * 0.3);
  // Mostly climbing, sometimes level or gently descending.
  const ey = sy - h * (Math.random() * 0.22 - 0.04);
  const sx = fromLeft ? -size - 20 : w + 20;
  const ex = fromLeft ? w + 20 : -size - 20;
  const dx = ex - sx;
  const dy = ey - sy;
  // The art faces left. Heading right it is mirrored; either way the nose
  // follows the path.
  const deg = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
  return {
    id,
    sx,
    sy,
    ex,
    ey,
    rot: fromLeft ? deg : -deg,
    flip: fromLeft ? -1 : 1,
    // 55–80 px a second: about 10s across a phone, longer on a desktop.
    ms: Math.round((Math.abs(dx) / (55 + Math.random() * 25)) * 1000),
  };
}

/**
 * Christmas Eve: the sleigh crosses the sky behind the page now and then,
 * from either side, at a random height and climb. It sits under all content
 * (z-index -1; the full-screen page surfaces turn transparent for the day in
 * snow.css so it shows through).
 */
const Sleigh: React.FC<{ on: boolean }> = ({ on }) => {
  const { paused, shown } = usePausedFade();
  const [flight, setFlight] = useState<Flight | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!on || !shown) return;
    let n = 0;
    timer.current = window.setTimeout(() => setFlight(planFlight(++n)), 4000);
    return () => window.clearTimeout(timer.current);
  }, [on, shown]);

  const landed = () => {
    setFlight(null);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => setFlight((f) => planFlight((f?.id ?? 0) + 1)),
      18_000 + Math.random() * 22_000,
    );
  };

  if (!on || !shown || !flight) return null;
  const vars = {
    "--sx": `${flight.sx}px`,
    "--sy": `${flight.sy}px`,
    "--ex": `${flight.ex}px`,
    "--ey": `${flight.ey}px`,
    "--rot": `${flight.rot}deg`,
    "--flip": flight.flip,
    animationDuration: `${flight.ms}ms`,
  } as React.CSSProperties;
  return (
    <div
      aria-hidden="true"
      data-testid="snow-sleigh"
      className="ww-snow-sleigh"
      style={{ opacity: paused ? 0 : undefined, transition: `opacity ${FADE_MS}ms ease` }}
    >
      <div key={flight.id} className="ww-snow-sleigh__fly" style={vars} onAnimationEnd={landed}>
        <div className="ww-snow-sleigh__tilt" dangerouslySetInnerHTML={{ __html: sleighSvg }} />
      </div>
    </div>
  );
};

/** Keeps html[data-snow-day] in step with the local date (checked each minute). */
function useSnowDayAttr(): ReturnType<typeof snowDay> {
  const [day, setDay] = useState(snowDay);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const d = snowDay();
      setDay(d);
      if (d) root.setAttribute("data-snow-day", d);
      else root.removeAttribute("data-snow-day");
    };
    sync();
    const id = window.setInterval(sync, 60_000);
    return () => {
      window.clearInterval(id);
      root.removeAttribute("data-snow-day");
    };
  }, []);
  return day;
}

/** Tapping a capped button knocks a few flakes off and the cap dips. */
function usePuffs(): void {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      try {
        if (isSpookGhostPaused() || snowDay() === "newyear") return;
        const btn = (e.target as Element | null)?.closest?.("button");
        if (!btn) return;
        if (getComputedStyle(btn, "::after").content === "none") return;
        const box = btn.getBoundingClientRect();
        btn.classList.remove("ww-snow-puffed");
        // Restart the dip if it is tapped again mid-animation.
        void btn.offsetWidth;
        btn.classList.add("ww-snow-puffed");
        window.setTimeout(() => btn.classList.remove("ww-snow-puffed"), 1400);
        const layer = document.createElement("div");
        layer.className = "ww-snow-puff";
        layer.setAttribute("aria-hidden", "true");
        const n = 5 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const d = document.createElement("span");
          const size = 3 + Math.random() * 4;
          d.style.left = `${box.left + 8 + Math.random() * Math.max(0, box.width - 16)}px`;
          d.style.top = `${box.top - 4 - Math.random() * 6}px`;
          d.style.width = d.style.height = `${size}px`;
          d.style.setProperty("--dx", `${(Math.random() - 0.5) * 36}px`);
          d.style.setProperty("--dy", `${26 + Math.random() * 30}px`);
          d.style.animationDelay = `${Math.random() * 90}ms`;
          layer.appendChild(d);
        }
        document.body.appendChild(layer);
        window.setTimeout(() => layer.remove(), 1000);
      } catch {
        /* decoration only: never get in the way of the tap */
      }
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
}

const SnowExtras: React.FC = () => {
  usePuffs();
  const day = useSnowDayAttr();
  return (
    <>
      <Sleigh on={day === "eve"} />
      {/* New Year's Day is confetti only: no drift (caps go in snow.css). */}
      {day !== "newyear" && <Drift />}
      <Snowfall />
    </>
  );
};

const SnowFall: React.FC = () => {
  const [reduced, setReduced] = useState(isReducedMotion);
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    const sync = () => setReduced(isReducedMotion());
    try {
      mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", sync);
    } catch {
      /* older engines: the first read still applies */
    }
    return () => mq?.removeEventListener("change", sync);
  }, []);
  // SNOW_AT_LOAD is frozen for the session, so this early return is stable.
  if (!SNOW_AT_LOAD || reduced) return null;
  return <SnowExtras />;
};

export default SnowFall;
