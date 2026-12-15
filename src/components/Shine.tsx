import React from "react";

/**
 * The one shine wipe used across the app: a tight pair of cream bars at
 * 30deg (thin leading, wide just behind and 40ms later) that cross the whole object and
 * leave it completely.
 *
 * Drop it inside any element that is `position: relative` (buttons, tiles,
 * cards, badges). It fills that element, clips to its corners, and measures
 * it with container units, so the bars always start fully off the left edge
 * and finish fully past the right edge, at any size. Every use shares the same
 * pacing: each pass takes 0.7s, slow start and quick finish, and repeats
 * every 10s.
 *
 * - `once`: a single pass, then the bars stay parked out of sight.
 * - `delayMs` (or `delay` for a CSS value): wait before the first pass.
 * - `count`: number of passes before it stops (default: forever).
 * - `paused`: hide and hold the shine (e.g. a button that is not live yet).
 */
export const Shine: React.FC<{
  once?: boolean;
  delayMs?: number;
  delay?: string;
  count?: number;
  paused?: boolean;
  className?: string;
  style?: React.CSSProperties;
}> = ({ once, delayMs, delay, count, paused, className, style }) => {
  const vars: Record<string, string> = {};
  if (delay !== undefined) vars["--ww-shine-delay"] = delay;
  else if (delayMs !== undefined) vars["--ww-shine-delay"] = `${delayMs}ms`;
  if (once) vars["--ww-shine-count"] = "1";
  else if (count !== undefined) vars["--ww-shine-count"] = String(count);
  return (
    <span
      aria-hidden="true"
      className={className ? `ww-shine ${className}` : "ww-shine"}
      data-paused={paused ? "1" : undefined}
      style={{ ...(vars as React.CSSProperties), ...style }}
    >
      <span className="ww-shine-pair">
        <span className="ww-shine-bar ww-shine-thin" />
        <span className="ww-shine-bar ww-shine-wide" />
      </span>
    </span>
  );
};

export default Shine;
