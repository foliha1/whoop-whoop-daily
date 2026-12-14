import React from "react";
import { MOOD_ROW_ENTER_DELAY_MS, MOOD_ROW_STAGGER_MS } from "@/lib/animationTiming";
import { BORDER, BUTTON_PALETTE, COLORS, SPACE, buttonStyle, textStyle, type ButtonVariant } from "@/lib/tokens";

/** The three moods share one look everywhere: Relaxed blue, Focused orange,
 *  Intense red, with 1, 2 or 3 sharpness pips. */
export type Mood = "relaxed" | "focused" | "intense";
export const MOOD_ORDER: readonly Mood[] = ["relaxed", "focused", "intense"];
export const MOOD_BUTTON: Record<Mood, ButtonVariant> = {
  relaxed: "secondary",
  focused: "accent",
  intense: "primary",
};
export const MOOD_PIPS: Record<Mood, number> = { relaxed: 1, focused: 2, intense: 3 };

/**
 * One mood row: a radio button with the name, sharpness pips and a one-line
 * caption. Rows stay quiet with coloured pips; the pick fills with its colour.
 * Used by the Solo start card (moods of FELIX) and the Daily start dialog
 * (how long the player studies), so both pickers feel the same.
 */
const MoodLevelRow: React.FC<{
  mood: Mood;
  label: React.ReactNode;
  line: string;
  active: boolean;
  onPick: () => void;
  disabled?: boolean;
  mobile?: boolean;
  compact?: boolean;
  testId: string;
  dataLevel: string;
  /** Replaces the sharpness pips on the right (Daily shows its seconds there). */
  trailing?: React.ReactNode;
  /** Position in the list: rows rise in one after another on entry. */
  enterIndex?: number;
  /** Small note at the right end of the caption line (Daily: times played). */
  note?: React.ReactNode;
}> = ({ mood, label, line, active, onPick, disabled = false, mobile = false, compact = false, testId, dataLevel, trailing, enterIndex = 0, note }) => {
  const tone = BUTTON_PALETTE[MOOD_BUTTON[mood]];
  const ink = active ? tone.fg : COLORS.ink;
  const pipInk = active ? tone.fg : tone.bg;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      data-testid={testId}
      data-level={dataLevel}
      disabled={disabled}
      onClick={onPick}
      // ww-ui-list-in: the shared rise + fade (transform), which leaves the
      // press lift (CSS `scale`) free; reduced motion turns it into a fade.
      className="ww-press ww-ui-list-in"
      style={{
        ["--ww-ui-delay" as string]: `${MOOD_ROW_ENTER_DELAY_MS + enterIndex * MOOD_ROW_STAGGER_MS}ms`,
        ["--ww-ui-distance" as string]: "12px",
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
        <span>{label}</span>
        {trailing !== undefined ? (
          <span style={{ flex: "0 0 auto", color: pipInk }}>{trailing}</span>
        ) : (
          <span aria-hidden="true" style={{ display: "flex", gap: 4, flex: "0 0 auto" }}>
            {[1, 2, 3].map((i) => (
              <span
                key={i}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  border: `2px solid ${pipInk}`,
                  background: i <= MOOD_PIPS[mood] ? pipInk : "transparent",
                  boxSizing: "border-box",
                }}
              />
            ))}
          </span>
        )}
      </span>
      <span
        style={{
          ...textStyle("caption", mobile),
          color: "inherit",
          opacity: active ? 0.9 : 0.7,
          whiteSpace: "normal",
          width: "100%",
          display: note !== undefined ? "flex" : undefined,
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: SPACE[4],
        }}
      >
        {note !== undefined ? <><span>{line}</span><span style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}>{note}</span></> : line}
      </span>
    </button>
  );
};

export default MoodLevelRow;
