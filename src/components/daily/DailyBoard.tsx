import React, { useState } from "react";
import { STATUS_BAR_H } from "@/components/DailyStatusBar";

/**
 * Card area that scales its cards to the space it is given instead of pushing
 * the page taller. Same approach as the multiplayer board: measure the content
 * box with a ResizeObserver, then take Math.min(byWidth, byHeight) so the real
 * 5:7 card proportions are always preserved.
 */
export const BOARD_COLS = 3;
export const BOARD_GAP = 8;
export const BOARD_RATIO = 7 / 5; // card height / card width
export const BOARD_MIN_CARD_W = 44;
// The status bar sits one card gap above the grid and is as wide as it.
export const BOARD_HEADER_H = STATUS_BAR_H;

/** Space kept clear around the board for the card shadow (src/lib/cardLift.ts). */
export const SHADOW_ROOM_X = 4;
export const SHADOW_ROOM_Y = 12;

export const DailyBoard: React.FC<{
  rows: number;
  /** The status bar (exit, round, rule, misses, Peek) travels with the grid. */
  header?: React.ReactNode;
  children: React.ReactNode;
  /** Covers the grid (cards stay out of it): the Daily start card. Gets the
   *  grid's size so it can tighten itself on short screens. */
  overlay?: (size: { w: number; h: number }) => React.ReactNode;
}> = ({ rows, header, children, overlay }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Layout effect: measure before the first paint, so on a slow phone the
  // board never paints once at minimum size and then jumps to full size.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (w: number, h: number) =>
      setBox((prev) =>
        Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }
      );
    const rect = el.getBoundingClientRect();
    apply(rect.width, rect.height);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) apply(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Leave room for the cards' moving shadow so the board's clip never cuts
  // it: a little at each side, more below for the drop as a card lifts.
  const byWidth = (box.w - 2 * SHADOW_ROOM_X - (BOARD_COLS - 1) * BOARD_GAP) / BOARD_COLS;
  // A measured height of zero (a browser that dropped a dvh declaration, or a
  // measurement taken before layout) must never collapse the board to minimum
  // cards: fall back to the viewport height instead.
  const availH =
    box.h > 0
      ? box.h
      : typeof window !== "undefined" && window.innerHeight > 0
      ? window.innerHeight
      : 0;
  const headerReserve = header ? BOARD_HEADER_H + BOARD_GAP : 0;
  const byHeight =
    (availH - SHADOW_ROOM_Y - headerReserve - (rows - 1) * BOARD_GAP) / rows / BOARD_RATIO;
  const raw = availH > 0 ? Math.min(byWidth, byHeight) : byWidth;
  const cardW = Math.floor(
    Math.max(BOARD_MIN_CARD_W, Number.isFinite(raw) && raw > 0 ? raw : BOARD_MIN_CARD_W)
  );
  const cardH = Math.round(cardW * BOARD_RATIO);
  const gridW = cardW * BOARD_COLS + (BOARD_COLS - 1) * BOARD_GAP;
  const gridH = cardH * rows + (rows - 1) * BOARD_GAP;

  return (
    <div
      ref={ref}
      style={{
        flex: "1 1 auto",
        minHeight: 0,
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: BOARD_GAP,
        }}
      >
        {header ? <div style={{ width: gridW, flex: "0 0 auto" }}>{header}</div> : null}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${BOARD_COLS}, ${cardW}px)`,
            gridAutoRows: `${cardH}px`,
            gap: BOARD_GAP,
            position: "relative",
          }}
        >
          {children}
          {overlay ? overlay({ w: gridW, h: gridH }) : null}
        </div>
      </div>
    </div>
  );
};
