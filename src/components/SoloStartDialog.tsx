import React from "react";
import { createPortal } from "react-dom";
import felixPortrait from "@/assets/felix-portrait-red.svg.asset.json";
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
/** Each mood wears a brand colour: Chill blue, Classic orange, Wired red.
 *  Rows stay quiet with coloured pips; the pick and Play Solo! fill with it. */
const LEVEL_BUTTON: Record<BotLevel, ButtonVariant> = {
  easy: "secondary",
  normal: "accent",
  hard: "primary",
};

/** Sharpness pips: 1, 2 or 3 of 3 filled. */
const LEVEL_PIPS: Record<BotLevel, number> = { easy: 1, normal: 2, hard: 3 };

const FOCUSABLE = '[data-testid="solo-level"], [data-testid="solo-start"], [data-testid="solo-start-home"]';

/**
 * Solo's start card: which mood of FELIX you play (Chill / Classic / Wired =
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
}> = ({ level, onPick, onStart, onHome, mobile = false }) => {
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

  // Keep keyboard focus inside the card.
  React.useEffect(() => {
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
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solo-start-title"
      data-testid="solo-start-dialog"
      className="ww-ui-modal-backdrop"
      data-motion-exit={exiting ? "true" : undefined}
      style={{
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
          ...panelStyle("surface", mobile ? 6 : 8),
          width: "100%",
          maxWidth: 360,
          maxHeight: "100%",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: mobile ? SPACE[5] : SPACE[6],
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[3] }}>
          <img
            src={felixPortrait.url}
            alt=""
            width={64}
            height={64}
            style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover", border: `2px solid ${COLORS.ink}` }}
          />
          <h1 id="solo-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
            Which FELIX shows up?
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
                  flexDirection: "column",
                  alignItems: "stretch",
                  justifyContent: "center",
                  textAlign: "left",
                  gap: 2,
                  paddingBlock: SPACE[3],
                  paddingInline: SPACE[4],
                  height: "auto",
                  minHeight: 64,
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
            style={{ ...buttonStyle(LEVEL_BUTTON[level], "lg", { mobile, fullWidth: true, disabled: exiting }), width: "100%" }}
          >
            Play Solo!
          </button>
          <button
            type="button"
            data-testid="solo-start-home"
            disabled={exiting}
            onClick={onHome}
            className="ww-press"
            style={{ ...buttonStyle("quiet", "md", { mobile, fullWidth: true, disabled: exiting }), width: "100%" }}
          >
            Home
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default SoloStartDialog;
