import React from "react";
import { COLORS, SPACE, buttonStyle, panelStyle, textStyle } from "@/lib/tokens";
import { BOT_LEVEL_ORDER, type BotLevel } from "@/lib/whoopBrain";
import { SOLO_LEVEL_LABEL } from "@/lib/soloLevel";

const LEVEL_HINT: Record<BotLevel, string> = {
  easy: "Forgetful",
  normal: "Classic",
  hard: "Sharp",
};

/**
 * Solo difficulty choice, laid over the face-down board before the first roll.
 * The board stays put underneath, so the layout never shifts; the panel goes
 * away the moment the player rolls. Same radio pattern as the Daily study
 * picker (DailyStartDialog).
 */
const SoloLevelPicker: React.FC<{
  level: BotLevel;
  onPick: (level: BotLevel) => void;
  mobile: boolean;
}> = ({ level, onPick, mobile }) => (
  <div
    data-testid="solo-level-picker"
    style={{
      position: "absolute",
      inset: 0,
      zIndex: 5,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: SPACE[4],
      pointerEvents: "none",
    }}
  >
    <div
      style={{
        ...panelStyle("surface", 6),
        width: "100%",
        maxWidth: 320,
        display: "flex",
        flexDirection: "column",
        gap: SPACE[4],
        textAlign: "center",
        pointerEvents: "auto",
      }}
    >
      <h2 id="solo-level-title" style={{ ...textStyle("subhead", mobile), color: COLORS.ink, margin: 0 }}>
        How sharp is FELIX?
      </h2>
      <div
        role="radiogroup"
        aria-labelledby="solo-level-title"
        style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SPACE[2] }}
      >
        {BOT_LEVEL_ORDER.map((key) => {
          const active = level === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid="solo-level"
              data-level={key}
              onClick={() => onPick(key)}
              className="ww-press"
              style={{
                ...buttonStyle("quiet", "md", { mobile, selected: active }),
                padding: `${SPACE[2]}px 0`,
                flexDirection: "column",
                gap: 2,
                minWidth: 0,
              }}
            >
              <span>{SOLO_LEVEL_LABEL[key]}</span>
              <span style={{ ...textStyle("caption", mobile), color: "inherit" }}>{LEVEL_HINT[key]}</span>
            </button>
          );
        })}
      </div>
      <p style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, margin: 0 }}>
        Tap Play! when you're ready.
      </p>
    </div>
  </div>
);

export default SoloLevelPicker;
