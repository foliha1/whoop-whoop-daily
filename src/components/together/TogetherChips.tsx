import React from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { BORDER, COLORS, FONT_FAMILY, RADIUS, panelStyle, textStyle } from "@/lib/tokens";
import { prefersReducedMotion, PANEL, SEAT_COLORS, BORDER_HEAVY } from "@/lib/togetherViewConstants";
import { CHIP, type DerivedChip } from "@/lib/togetherChips";
import { TARGET_SCORE } from "@/hooks/useGameState";
import AutoFitText from "@/components/AutoFitText";
import { tr } from "@/lib/i18n";
import { EASE, springPop } from "@/lib/motion";
import { onScoreLand, pendingLandingIn } from "@/lib/scoreFlight";

// -------- Small building blocks --------

// Chip state changes (whose turn, WHOOP!, GREAT MATCH!) blend their colours
// and pop the new word in, so the turn visibly passes instead of snapping.
// Colours use a CSS transition because they are theme variables (night mode
// must keep repainting them); the word and the score use Motion.
const CHIP_COLOR_MS = 220;
const CHIP_LABEL_POP = { type: "spring", stiffness: 520, damping: 26, mass: 0.7 } as const;

/**
 * Bumps the score up when it rises and dips it when it falls. When a matched
 * pair is flying to this chip (src/lib/scoreFlight.ts), the old number holds
 * until the pair lands, so the point arrives with the cards.
 */
const ScoreBump: React.FC<{ score: number; color: string; seat: number }> = ({ score, color, seat }) => {
  const ref = React.useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const [shown, setShown] = React.useState(score);
  React.useEffect(() => {
    if (score === shown) return;
    const wait = score > shown && !reduce ? pendingLandingIn(seat) : null;
    if (wait == null) { setShown(score); return; }
    let done = false;
    const go = () => { if (!done) { done = true; setShown(score); } };
    const off = onScoreLand(seat, go);
    const timer = setTimeout(go, wait);
    return () => { off(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score, seat, reduce]);
  const prev = React.useRef(shown);
  React.useEffect(() => {
    const before = prev.current;
    prev.current = shown;
    if (reduce || !ref.current || shown === before) return;
    const peak = shown > before ? 1.35 : 0.8;
    const run = animate(ref.current, { scale: [1, peak, 1] }, { duration: 0.38, ease: EASE.press });
    return () => run.stop();
  }, [shown, reduce]);
  return (
    <span ref={ref} style={{
      display: "inline-block", transformOrigin: "center bottom",
      fontFamily: FONT_FAMILY, fontSize: 14, lineHeight: 1,
      letterSpacing: "0.02em", color,
    }}>{shown}</span>
  );
};

export const ChipCell: React.FC<{ chip: DerivedChip }> = ({ chip }) => {
  const c = CHIP[chip.kind];
  const reduce = useReducedMotion();
  const colorTransition = reduce
    ? undefined
    : `background-color ${CHIP_COLOR_MS}ms ease-out, border-color ${CHIP_COLOR_MS}ms ease-out`;
  const seatColor = SEAT_COLORS[chip.seat % SEAT_COLORS.length];
  const score = chip.score ?? 0;
  const progress = Math.min(1, Math.max(0, score / TARGET_SCORE));
  const atThreshold = score >= TARGET_SCORE - 2;
  // A matched pair landing here: the whole chip catches it with a small
  // spring pop (src/lib/motion.ts), on top of the number's own bump.
  const rootRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => onScoreLand(chip.seat, () => { springPop(rootRef.current, 1.08); }), [chip.seat]);
  return (
    <div
      ref={rootRef}
      data-ww-score-seat={chip.seat}
      role="group"
      aria-label={`${chip.name}${c.labelText ? ` — ${c.labelText}` : ""}, ${tr("{n} of {total}", { n: score, total: TARGET_SCORE })}`}
      style={{
        display: "flex", flexDirection: "row", alignItems: "stretch",
        padding: 0, height: 22, borderRadius: 4, minWidth: 0,
        background: c.bg, border: `2px solid ${c.border}`,
        transition: colorTransition,
        boxSizing: "border-box", overflow: "hidden",
        boxShadow: atThreshold ? `inset 0 0 0 2px ${seatColor}` : undefined,
      }}
    >
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "0 8px", flex: "1 1 0", minWidth: 0,
        background: c.nameBg, borderRight: `2px solid ${c.border}`,
        boxSizing: "border-box", position: "relative", overflow: "hidden",
      }}>
        {chip.score !== null && (
          <div aria-hidden="true" style={{
            // Bottom meter in theme ink (brand black / night off-white)
            // keeps the name at full contrast.
            position: "absolute", left: 0, bottom: 0, height: 3,
            width: `${progress * 100}%`,
            background: c.name,
            transition: prefersReducedMotion() ? "none" : "width 400ms ease-out",
          }} />
        )}
        <AutoFitText minScale={0.8} style={{
          margin: "0 auto", flex: "1 1 0", minWidth: 0, textAlign: "center",
          fontFamily: FONT_FAMILY, fontSize: 14, lineHeight: 1,
          letterSpacing: "0.04em", color: c.name,
          position: "relative", zIndex: 1,
          // A halo in the chip's own name background keeps every letter
          // readable wherever the seat-colored fill sits under it.
          textShadow: `0 0 2px ${c.nameBg}, 0 0 2px ${c.nameBg}, 0 0 3px ${c.nameBg}`,
        }}>{chip.name}</AutoFitText>
        {chip.score !== null && (
          <span style={{
            display: "inline-flex", alignItems: "baseline", gap: 1,
            borderRadius: 2, padding: "0 3px", flexShrink: 0,
            background: c.badgeBg, boxSizing: "border-box",
          }}>
            <ScoreBump score={chip.score} color={c.badgeText} seat={chip.seat} />
            <span style={{
              fontFamily: FONT_FAMILY, fontSize: 9, lineHeight: 1,
              color: c.badgeText, opacity: 0.65,
            }}>/{TARGET_SCORE}</span>
          </span>
        )}
      </div>
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "0 8px", flex: "1 1 0", minWidth: 0,
        background: "transparent", boxSizing: "border-box",
      }}>
        {c.labelText && (
          <motion.div
            key={c.labelText}
            initial={reduce ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={CHIP_LABEL_POP}
            style={{ display: "flex", flex: "1 1 0", minWidth: 0, justifyContent: "center" }}
          >
            <AutoFitText minScale={0.7} style={{
              margin: "0 auto", fontFamily: FONT_FAMILY, fontSize: 12, lineHeight: 1,
              letterSpacing: "0.04em", color: c.label,
              fontStyle: c.italic ? "italic" : "normal",
            }}>{c.labelText}</AutoFitText>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// Two-column grid — grows from one row to three as seats fill. No fixed
// height, so the card area (flex: 1 1 0) reclaims the space on small screens.
export const OpponentRow: React.FC<{ chips: DerivedChip[] }> = ({ chips }) => (
  <div style={{
    display: "grid", gridTemplateColumns: "1fr 1fr",
    columnGap: 8, rowGap: 4, padding: 8, flex: "none",
    background: PANEL, border: BORDER_HEAVY, borderRadius: 4,
    boxSizing: "border-box",
  }}>
    {chips.map((c) => <ChipCell key={c.seat} chip={c} />)}
  </div>
);

export const CallerSignal: React.FC<{ name: string }> = ({ name }) => (
  <div
    role="status"
    aria-live="assertive"
    style={{
      ...panelStyle("surface", 4),
      position: "absolute",
      inset: 0,
      zIndex: 9,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: 0,
      background: PANEL,
      color: COLORS.ink,
      border: BORDER.heavy,
      borderRadius: RADIUS.sm,
      pointerEvents: "none",
      overflow: "hidden",
    }}
  >
    <AutoFitText
      minScale={0.72}
      style={{ ...textStyle("control"), width: "100%", minWidth: 0, textAlign: "center", fontStyle: "italic" }}
    >
      {name} called Whoop! Whoop!
    </AutoFitText>
  </div>
);
