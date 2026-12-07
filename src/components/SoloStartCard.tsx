import React from "react";
import FelixPortrait from "@/components/FelixPortrait";
import MoodLevelRow, { MOOD_BUTTON, type Mood } from "@/components/MoodLevelRow";
import { BUTTON_PALETTE, COLORS, SPACE, textStyle } from "@/lib/tokens";
import { BOT_LEVEL_ORDER, type BotLevel } from "@/lib/whoopBrain";
import { SOLO_LEVEL_LABEL } from "@/lib/soloLevel";

/** One line per mood, in FELIX's own voice. */
const LEVEL_LINE: Record<BotLevel, string> = {
  easy: "Here for a good time.",
  normal: "May the best memory win.",
  hard: "I don't miss.",
};
/** Solo levels are the three moods of FELIX (colours and pips in MoodLevelRow). */
const LEVEL_MOOD: Record<BotLevel, Mood> = { easy: "relaxed", normal: "focused", hard: "intense" };

/**
 * Solo's start card: which mood of FELIX you play (Relaxed / Focused / Intense =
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
          <FelixPortrait size={compact ? 44 : 64} background={BUTTON_PALETTE[MOOD_BUTTON[LEVEL_MOOD[level]]].bg} />
          <h1 id="solo-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
            Which FELIX are you up against?
          </h1>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="solo-start-title"
          style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}
        >
          {BOT_LEVEL_ORDER.map((key, i) => (
            <MoodLevelRow
              key={key}
              enterIndex={i}
              mood={LEVEL_MOOD[key]}
              label={SOLO_LEVEL_LABEL[key]}
              line={LEVEL_LINE[key]}
              active={level === key}
              onPick={() => onPick(key)}
              disabled={exiting}
              mobile={mobile}
              compact={compact}
              testId="solo-level"
              dataLevel={key}
            />
          ))}
        </div>

      </div>
  </div>
);

export default SoloStartCard;
