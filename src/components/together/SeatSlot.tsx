// ============================================================================
// One seat in the Together room ("Players"). When someone sits down the seat
// catches them with a small spring pop and their name rises into place; when
// they leave, the name fades out and the empty "---" fades back in. Before,
// names swapped in one frame (Felix, 15 Dec 2026, from the xando.space study:
// "your face and the open seat are the same things: they glide, never blink").
// Only a change of who sits here animates: re-renders and the first paint stay
// still, and reduced motion skips it all.
// ============================================================================

import React from "react";
import { BORDER, COLORS, RADIUS, SPACE, textStyle } from "@/lib/tokens";
import { cssEase, prefersReducedMotion, springPop } from "@/lib/motion";
import { rememberSeat } from "@/lib/seatHandoff";

export const SeatSlot: React.FC<{
  index: number;
  /** Who sits here (pid), or null for an open seat. */
  pid: string | null;
  label: string;
  height: number;
  pad: number;
  mobile: boolean;
}> = ({ index, pid, label, height, pad, mobile }) => {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const labelRef = React.useRef<HTMLDivElement>(null);
  const prevPid = React.useRef(pid);
  React.useLayoutEffect(() => {
    const before = prevPid.current;
    prevPid.current = pid;
    if (before === pid || prefersReducedMotion()) return;
    const el = labelRef.current;
    if (pid) {
      springPop(boxRef.current, 1.05);
      el?.animate?.(
        [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
        { duration: 320, easing: cssEase("out"), fill: "backwards" },
      );
    } else {
      el?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: cssEase("out"), fill: "backwards" });
    }
  }, [pid]);
  // Leaving the screen with someone seated (most often: the game starting),
  // keep this seat's spot so it can fly into the player's score chip.
  const pidNow = React.useRef(pid);
  pidNow.current = pid;
  React.useLayoutEffect(() => () => {
    if (pidNow.current) rememberSeat(pidNow.current, boxRef.current);
  }, []);
  return (
    <div ref={boxRef} data-ww-seat={index} style={{
      height,
      padding: pad,
      display: "flex",
      alignItems: "center",
      gap: SPACE[4],
      background: COLORS.surface,
      border: BORDER.heavy,
      borderRadius: RADIUS.sm,
      boxSizing: "border-box",
      minWidth: 0,
    }}>
      <div style={{
        ...textStyle("body", mobile),
        lineHeight: 1,
        width: SPACE[10],
        height: SPACE[10],
        background: COLORS.ink,
        borderRadius: 2,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        letterSpacing: "0.02em",
        color: COLORS.panel,
        flexShrink: 0,
      }}>
        {index + 1}
      </div>
      <div ref={labelRef} style={{
        ...textStyle("body", mobile),
        lineHeight: 1,
        letterSpacing: "0.04em",
        color: COLORS.ink,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        minWidth: 0,
        flex: 1,
      }}>
        {label}
      </div>
    </div>
  );
};

export default SeatSlot;
