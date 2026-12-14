import React from "react";
import { MOOD_BUTTON, MOOD_ORDER, type Mood } from "@/components/MoodLevelRow";
import type { LevelCounts } from "@/lib/levelCounts";
import { BORDER, BUTTON_PALETTE, COLORS, RADIUS, SPACE, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

const MOOD_NAME: Record<Mood, string> = { relaxed: "Relaxed", focused: "Focused", intense: "Intense" };

/**
 * How many times the player has played each level: three small tiles in the
 * mood colours (Relaxed blue, Focused orange, Intense red). The level just
 * played is filled with its colour; the others stay quiet.
 */
const LevelCountStrip: React.FC<{
  counts: LevelCounts;
  current?: Mood | null;
  /** Small label above the tiles. */
  caption: string;
  mobile?: boolean;
  testId?: string;
  style?: React.CSSProperties;
}> = ({ counts, current = null, caption, mobile = false, testId = "level-counts", style }) => (
  <div data-testid={testId} style={{ display: "flex", flexDirection: "column", gap: SPACE[3], ...style }}>
    <span style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, textAlign: "center" }}>{caption}</span>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SPACE[3] }}>
      {MOOD_ORDER.map((mood) => {
        const tone = BUTTON_PALETTE[MOOD_BUTTON[mood]];
        const here = mood === current;
        return (
          <div
            key={mood}
            data-level={mood}
            data-current={here ? "1" : undefined}
            style={{
              boxSizing: "border-box",
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: SPACE[2],
              padding: `${SPACE[3]}px ${SPACE[4]}px`,
              border: BORDER.heavy,
              borderRadius: RADIUS.sm,
              background: here ? tone.bg : COLORS.surface,
              color: here ? tone.fg : COLORS.ink,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: SPACE[2], minWidth: 0 }}>
              {!here && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: tone.bg, flex: "0 0 auto" }} />}
              <span style={{ ...textStyle("caption", mobile), color: "inherit", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr(MOOD_NAME[mood])}</span>
            </span>
            <span style={{ ...textStyle("control", mobile), color: "inherit", flex: "0 0 auto" }}>{counts[mood]}</span>
          </div>
        );
      })}
    </div>
  </div>
);

export default LevelCountStrip;
