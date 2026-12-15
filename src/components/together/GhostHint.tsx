// ============================================================================
// Ghost hints (src/lib/newPlayerHints.ts): a faint finger that taps the spot
// to touch, and a soft lift on the card to flip. They show the move and never
// make it. Pointer events pass straight through.
// ============================================================================

import React from "react";
import { createPortal } from "react-dom";
import { COLORS } from "@/lib/tokens";
import { cssEase, prefersReducedMotion } from "@/lib/motion";

/** A ghost finger tapping the middle of `target`, repeating until removed. */
export const GhostTap: React.FC<{ target: HTMLElement | null }> = ({ target }) => {
  const [pos, setPos] = React.useState<{ x: number; y: number } | null>(null);
  React.useLayoutEffect(() => {
    if (!target) { setPos(null); return; }
    const measure = () => {
      const r = target.getBoundingClientRect();
      if (!r.width) return;
      setPos((p) => {
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        return p && Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5 ? p : { x, y };
      });
    };
    measure();
    // The die and cards can settle or the window can turn: keep following.
    const t = window.setInterval(measure, 400);
    window.addEventListener("resize", measure);
    return () => { window.clearInterval(t); window.removeEventListener("resize", measure); };
  }, [target]);
  if (!pos || typeof document === "undefined") return null;
  return createPortal(
    <div
      aria-hidden="true"
      data-testid="ghost-tap"
      className="ww-ghost-tap"
      data-still={prefersReducedMotion() ? "1" : undefined}
      style={{ left: pos.x, top: pos.y, color: COLORS.ink }}
    >
      <span className="ww-ghost-tap-ring" />
      <span className="ww-ghost-tap-dot" />
    </div>,
    document.body,
  );
};

/** Lifts `el` a little, now and again, as if it wants to be turned over. */
export function useGhostLift(el: HTMLElement | null, on: boolean): void {
  React.useEffect(() => {
    if (!on || !el || typeof el.animate !== "function" || prefersReducedMotion()) return;
    const anim = el.animate(
      [
        { transform: "none" },
        { transform: "translateY(-7px) rotate(-2deg) scale(1.03)", offset: 0.22 },
        { transform: "none", offset: 0.5 },
        { transform: "none" },
      ],
      { duration: 1800, iterations: Infinity, easing: cssEase("out") },
    );
    return () => anim.cancel();
  }, [el, on]);
}
