// ============================================================================
// Holiday Snow: the falling snow. Purely decorative: a fixed full-viewport
// canvas of small round dots that drift down with a gentle sway. Light mode
// gives each dot a faint ink rim so white still reads on cream; night mode
// uses soft cream dots.
//
// Like the Spook ghost it never renders with the skin off or under reduced
// motion, stops while the tab is hidden, and fades out promptly while a Daily
// run or a live Solo or Together game is in progress (the shared
// setSpookGhostPaused signal), so it never drifts over cards being memorised.
// ============================================================================

import React, { useEffect, useRef, useState } from "react";
import { SNOW_AT_LOAD } from "@/lib/snowSkin";
import { isSpookGhostPaused, subscribeSpookGhostPaused } from "@/components/SpookGhost";

/** Keep in step with the opacity transition below. */
const FADE_MS = 450;

type Flake = { x: number; y: number; r: number; v: number; ph: number; amp: number; f: number };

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
  return {
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -6,
    r: 1.2 + Math.random() * 2.6,
    v: 14 + Math.random() * 26, // px per second
    ph: Math.random() * Math.PI * 2,
    amp: 6 + Math.random() * 14,
    f: 0.5 + Math.random() * 0.6,
  };
}

const SnowFallInner: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(isSpookGhostPaused);
  const [shown, setShown] = useState(!isSpookGhostPaused());

  // Follow the shared pause: fade out, then stop drawing; fade back in on resume.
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
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const night = isNight();
      ctx.fillStyle = night ? "rgba(248, 242, 233, 0.85)" : "#FFFFFF";
      ctx.strokeStyle = "rgba(35, 31, 32, 0.22)";
      ctx.lineWidth = 1;
      for (const fl of flakes) {
        fl.y += fl.v * dt;
        fl.ph += dt * fl.f;
        if (fl.y > h + 6) Object.assign(fl, makeFlake(w, h, false));
        ctx.beginPath();
        ctx.arc(fl.x + Math.sin(fl.ph) * fl.amp, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
        if (!night) ctx.stroke();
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
  return <SnowFallInner />;
};

export default SnowFall;
