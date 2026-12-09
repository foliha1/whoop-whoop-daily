import React from "react";
import { UI_ENTER_MS, UI_SECTION_STAGGER_MS, UI_SMALL_ENTER_MS } from "@/lib/animationTiming";
import { tr } from "@/lib/i18n";

/** Countdowns (study, Peek) turn red for their last three seconds. */
export const COUNTDOWN_RED_FROM = 3;

export const ATTR_LABEL: Record<string, string> = {
  SHAPE: tr("Match the Shape"),
  NUMBER: tr("Match the Number"),
  COLOR: tr("Match the Color"),
};

// Results-screen entrance motion: block stagger and the per-mark sequence.
export const BLOCK_STAGGER_MS = UI_SECTION_STAGGER_MS;
export const BLOCK_IN_MS = UI_ENTER_MS;
export const MARK_STAGGER_MS = 70;
export const MARK_IN_MS = UI_SMALL_ENTER_MS;
/** Delay index of each block, in the order they arrive. */
export const RESULT_BLOCK = {
  heading: 0,
  message: 1,
  stats: 2,
  rounds: 3,
  /** The Whoop Score panel, directly after today's result. */
  score: 4,
  /** The save-your-score ask, directly under the score it saves. */
  email: 5,
  solo: 6,
} as const;
export const blockIn = (block: keyof typeof RESULT_BLOCK): React.CSSProperties =>
  ({ "--ww-res-delay": `${RESULT_BLOCK[block] * BLOCK_STAGGER_MS}ms` } as React.CSSProperties);
/** Marks start once their block has landed. */
export const MARKS_BASE_DELAY_MS = RESULT_BLOCK.rounds * BLOCK_STAGGER_MS + BLOCK_IN_MS;
