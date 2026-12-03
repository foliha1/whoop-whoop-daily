import { useEffect, useState } from "react";

/**
 * Live viewport height in CSS px, using the same visual-viewport-ish source the
 * `--ww-vh` frame mechanism resolves to (`window.innerHeight` tracks dvh in the
 * in-app browsers we care about). Read-only: nothing here writes to the frame.
 */
export function useViewportHeight(): number {
  const [h, setH] = useState(() =>
    typeof window === "undefined" ? 844 : window.innerHeight,
  );

  useEffect(() => {
    const onResize = () => setH(window.innerHeight);
    // iOS can report the old height while a rotation is still settling, so
    // read it again a little later or the layout keeps its landscape size.
    let timers: number[] = [];
    const onRotate = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers = [100, 350, 700].map((ms) => window.setTimeout(onResize, ms));
    };
    onResize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onRotate);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onRotate);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);

  return h;
}

/**
 * 0 → fully compressed (very short viewport), 1 → full-size layout.
 * Compression only begins below `full`, so tall phones (≥700px) are untouched.
 */
export function compressionFactor(height: number, min = 480, full = 760): number {
  if (!Number.isFinite(height) || height <= 0) return 1;
  return Math.max(0, Math.min(1, (height - min) / (full - min)));
}

/** Linear interpolate between the short-viewport value and the full value. */
export const lerpCompress = (t: number, short: number, full: number): number =>
  Math.round(short + (full - short) * t);
