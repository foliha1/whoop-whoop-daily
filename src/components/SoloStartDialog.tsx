import React from "react";
import { createPortal } from "react-dom";
import FelixPortrait from "@/components/FelixPortrait";
import { DAILY_SCREEN_FADE_MS } from "@/lib/animationTiming";
import { BORDER, BUTTON_PALETTE, COLORS, SPACE, buttonStyle, panelStyle, textStyle, type ButtonVariant } from "@/lib/tokens";
import { BOT_LEVEL_ORDER, type BotLevel } from "@/lib/whoopBrain";
import { SOLO_LEVEL_LABEL } from "@/lib/soloLevel";

/** One line per mood, in FELIX's own voice. */
const LEVEL_LINE: Record<BotLevel, string> = {
  easy: "Here for a good time. Go easy on me.",
  normal: "May the best memory win.",
  hard: "Three espressos in. I don't miss.",
};
/** Each mood wears a brand colour: Chill blue, Focused orange, Wired red.
 *  Rows stay quiet with coloured pips; the pick fills with it. */
const LEVEL_BUTTON: Record<BotLevel, ButtonVariant> = {
  easy: "secondary",
  normal: "accent",
  hard: "primary",
};

/** Sharpness pips: 1, 2 or 3 of 3 filled. */
const LEVEL_PIPS: Record<BotLevel, number> = { easy: 1, normal: 2, hard: 3 };

const FOCUSABLE = '[data-testid="solo-level"], [data-testid="solo-start"], [data-testid="solo-start-home"]';

/**
 * Solo's start card: which mood of FELIX you play (Chill / Focused / Wired =
 * easy / normal / hard), then Play Solo!.
 * Shown before the first roll of every Solo game (rematches too), so the level
 * can never change mid-game. Same modal pattern as the Daily start dialog.
 */
const SoloStartDialog: React.FC<{
  level: BotLevel;
  onPick: (level: BotLevel) => void;
  onStart: () => void;
  onHome: () => void;
  mobile?: boolean;
  /** Drawn inside the empty card area (filling its parent) instead of as a
   *  modal over the board. */
  inline?: boolean;
  /** Short screens: inline card drops the portrait and tightens spacing. */
  compact?: boolean;
}> = ({ level, onPick, onStart, onHome, mobile = false, inline = false, compact = false }) => {
  const tight = inline && compact;
  const startedRef = React.useRef(false);
  const timerRef = React.useRef<number | null>(null);
  const [exiting, setExiting] = React.useState(false);

  const start = React.useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    setExiting(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    timerRef.current = window.setTimeout(onStart, reduced ? 0 : DAILY_SCREEN_FADE_MS);
  }, [onStart]);

  React.useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  // Keep keyboard focus inside the card (modal only).
  React.useEffect(() => {
    if (inline) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => !item.hasAttribute("disabled") && item.offsetParent !== null,
      );
      if (items.length < 2) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey
        ? (current <= 0 ? items.length - 1 : current - 1)
        : (current < 0 || current === items.length - 1 ? 0 : current + 1);
      event.preventDefault();
      items[next]?.focus();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [inline]);

  const content = (
    <div
      role={inline ? "group" : "dialog"}
      aria-modal={inline ? undefined : "true"}
      aria-labelledby="solo-start-title"
      data-testid="solo-start-dialog"
      className="ww-ui-modal-backdrop"
      data-motion-exit={exiting ? "true" : undefined}
      style={inline ? {
        // Fills the card area (its positioned parent) and covers the empty slots.
        position: "absolute",
        inset: 0,
        zIndex: 5,
        display: "flex",
        overflowY: "auto",
        padding: tight ? SPACE[2] : mobile ? SPACE[4] : SPACE[6],
        background: "inherit",
        borderRadius: "inherit",
      } : {
        position: "fixed",
        inset: 0,
        zIndex: 55,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: mobile ? SPACE[4] : SPACE[8],
        background: "rgba(35, 31, 32, 0.6)",
      }}
    >
      <div
        className="ww-ui-modal-panel"
        data-motion-exit={exiting ? "true" : undefined}
        style={{
          ...(inline ? { margin: "auto" } : panelStyle("surface", mobile ? 6 : 8)),
          width: "100%",
          maxWidth: 360,
          maxHeight: inline ? undefined : "100%",
          overflowY: inline ? undefined : "auto",
          display: "flex",
          flexDirection: "column",
          gap: tight ? SPACE[3] : mobile ? SPACE[5] : SPACE[6],
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[3] }}>
          {tight ? null : <FelixPortrait size={64} background={BUTTON_PALETTE[LEVEL_BUTTON[level]].bg} />}
          <h1 id="solo-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
            How's FELIX feeling?
          </h1>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="solo-start-title"
          style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}
        >
          {BOT_LEVEL_ORDER.map((key) => {
            const active = level === key;
            const tone = BUTTON_PALETTE[LEVEL_BUTTON[key]];
            const ink = active ? tone.fg : COLORS.ink;
            const pipInk = active ? tone.fg : tone.bg;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid="solo-level"
                data-level={key}
                disabled={exiting}
                onClick={() => onPick(key)}
                className="ww-press"
                style={{
                  ...buttonStyle("quiet", "lg", { mobile, fullWidth: true }),
                  background: active ? tone.bg : COLORS.surface,
                  color: ink,
                  ["--ww-button-hover" as string]: active ? tone.bg : COLORS.surface,
                  border: BORDER.heavy,
                  // Inline overflow: hidden is the snow skin's opt-out (src/styles/snow.css):
                  // no snow caps on the mood rows.
                  overflow: "hidden",
                  flexDirection: "column",
                  alignItems: "stretch",
                  justifyContent: "center",
                  textAlign: "left",
                  gap: 2,
                  paddingInline: SPACE[4],
                  height: "auto",
                  minHeight: tight ? 52 : 64,
                  paddingBlock: tight ? SPACE[2] : SPACE[3],
                }}
              >
                <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[3], width: "100%" }}>
                  <span>{SOLO_LEVEL_LABEL[key]}</span>
                  <span aria-hidden="true" style={{ display: "flex", gap: 4, flex: "0 0 auto" }}>
                    {[1, 2, 3].map((i) => (
                      <span
                        key={i}
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          border: `2px solid ${pipInk}`,
                          background: i <= LEVEL_PIPS[key] ? pipInk : "transparent",
                          boxSizing: "border-box",
                        }}
                      />
                    ))}
                  </span>
                </span>
                <span
                  style={{
                    ...textStyle("caption", mobile),
                    color: "inherit",
                    opacity: active ? 0.9 : 0.7,
                    whiteSpace: "normal",
                    width: "100%",
                  }}
                >
                  {LEVEL_LINE[key]}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[3] }}>
          <button
            type="button"
            autoFocus
            data-testid="solo-start"
            disabled={exiting}
            onClick={start}
            className="ww-press"
            style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true, disabled: exiting }), width: "100%" }}
          >
            Play Solo!
          </button>
          {tight ? null : <button
            type="button"
            data-testid="solo-start-home"
            disabled={exiting}
            onClick={onHome}
            className="ww-press"
            style={{ ...buttonStyle("quiet", "md", { mobile, fullWidth: true, disabled: exiting }), width: "100%" }}
          >
            Home
          </button>}
        </div>
      </div>
    </div>
  );
  return inline ? content : createPortal(content, document.body);
};

export default SoloStartDialog;
