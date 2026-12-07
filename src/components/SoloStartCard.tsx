import React from "react";
import FelixPortrait from "@/components/FelixPortrait";
import { BORDER, BUTTON_PALETTE, COLORS, SPACE, buttonStyle, textStyle, type ButtonVariant } from "@/lib/tokens";
import { BOT_LEVEL_ORDER, type BotLevel } from "@/lib/whoopBrain";
import { SOLO_LEVEL_LABEL } from "@/lib/soloLevel";

/** One line per mood, in FELIX's own voice. */
const LEVEL_LINE: Record<BotLevel, string> = {
  easy: "Here for a good time.",
  normal: "May the best memory win.",
  hard: "I don't miss.",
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

/**
 * Solo's start card: which mood of FELIX you play (Chill / Focused / Wired =
 * easy / normal / hard). It fills the empty card area before the first roll of
 * every Solo game (rematches too), so the level can never change mid-game.
 * The board's own Play! button starts the game; `exiting` fades the card out.
 */
const SoloStartCard: React.FC<{
  level: BotLevel;
  onPick: (level: BotLevel) => void;
  exiting?: boolean;
  mobile?: boolean;
  /** Short screens: smaller portrait, tighter spacing. */
  compact?: boolean;
}> = ({ level, onPick, exiting = false, mobile = false, compact = false }) => (
  <div
    role="group"
    aria-labelledby="solo-start-title"
    data-testid="solo-start-card"
    className="ww-ui-modal-backdrop"
    data-motion-exit={exiting ? "true" : undefined}
    style={{
      // Fills the card area (its positioned parent) and covers the empty slots.
      position: "absolute",
      inset: 0,
      zIndex: 5,
      display: "flex",
      overflowY: "auto",
      // Same inset as the cards on the board (card area padding).
      padding: compact ? SPACE[5] : SPACE[8],
      background: "inherit",
      borderRadius: "inherit",
    }}
  >
      <div
        className="ww-ui-modal-panel"
        data-motion-exit={exiting ? "true" : undefined}
        style={{
          margin: "auto",
          width: "100%",
          maxWidth: 360,
          display: "flex",
          flexDirection: "column",
          gap: compact ? SPACE[3] : mobile ? SPACE[5] : SPACE[6],
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[3] }}>
          <FelixPortrait size={compact ? 44 : 64} background={BUTTON_PALETTE[LEVEL_BUTTON[level]].bg} />
          <h1 id="solo-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
            Which FELIX are you up against?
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
                  paddingInline: SPACE[8],
                  height: "auto",
                  minHeight: compact ? 52 : 64,
                  paddingBlock: compact ? SPACE[4] : SPACE[5],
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

      </div>
  </div>
);

export default SoloStartCard;
