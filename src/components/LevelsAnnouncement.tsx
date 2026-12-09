import React from "react";
import MotionReveal from "@/components/MotionReveal";
import ReleaseAnnouncement, { hasSeenAnnouncement } from "@/components/ReleaseAnnouncement";
import { MOOD_BUTTON, MOOD_ORDER, MOOD_PIPS, type Mood } from "@/components/MoodLevelRow";
import { useIsMobile } from "@/hooks/use-mobile";
import { LAUNCHED } from "@/lib/launch";
import { BUTTON_PALETTE, COLORS, SPACE, textStyle } from "@/lib/tokens";

/**
 * "What's new" for the Relaxed / Focused / Intense levels (Dec 2026), in the
 * same release shell as the launch note. Shown once per player, on Home or on
 * the Daily start card, whichever they reach first (one shared seen key).
 */
export const LEVELS_NOTE_KEY = "ww-levels-note-v1";
export const LEVELS_NOTE_HEADLINE = "Pick how hard it gets";

/** Off since Dec 9 2026 (Felix: the Home pop-up got in the way). Flip to true to bring it back. */
export const LEVELS_NOTE_ENABLED = false;

/** Admin preview (pre-launch) shows it every time for review; after launch, once per player. */
export function shouldShowLevelsNote(): boolean {
  if (!LEVELS_NOTE_ENABLED) return false;
  return LAUNCHED ? !hasSeenAnnouncement(LEVELS_NOTE_KEY) : true;
}

const MOOD_NAME: Record<Mood, string> = { relaxed: "Relaxed", focused: "Focused", intense: "Intense" };

/** The three levels as small filled chips with their sharpness pips. */
const MoodChips = ({ mobile }: { mobile: boolean }) => (
  <div aria-hidden="true" style={{ display: "flex", gap: SPACE[3], flexWrap: "wrap" }}>
    {MOOD_ORDER.map((mood) => {
      const tone = BUTTON_PALETTE[MOOD_BUTTON[mood]];
      return (
        <span
          key={mood}
          style={{
            ...textStyle("control", mobile),
            display: "inline-flex",
            alignItems: "center",
            gap: SPACE[3],
            padding: `${SPACE[2]}px ${SPACE[5]}px`,
            borderRadius: 4,
            background: tone.bg,
            color: tone.fg,
          }}
        >
          {MOOD_NAME[mood]}
          <span style={{ display: "inline-flex", gap: 3 }}>
            {[1, 2, 3].map((i) => (
              <span
                key={i}
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  border: `1.5px solid ${tone.fg}`,
                  background: i <= MOOD_PIPS[mood] ? tone.fg : "transparent",
                  boxSizing: "border-box",
                }}
              />
            ))}
          </span>
        </span>
      );
    })}
  </div>
);

const LevelsAnnouncement: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const mobile = useIsMobile();
  return (
    <ReleaseAnnouncement
      seenKey={LEVELS_NOTE_KEY}
      title={LEVELS_NOTE_HEADLINE}
      primaryLabel="Let's Play"
      onPrimary={onClose}
      onDismiss={onClose}
      testId="levels-announcement"
    >
      <MotionReveal index={0}>
        <h2 style={{ ...textStyle("hero", mobile), margin: 0, color: COLORS.ink }}>{LEVELS_NOTE_HEADLINE}</h2>
      </MotionReveal>
      <MotionReveal index={1}>
        <p style={{ ...textStyle("body", mobile), margin: 0, color: COLORS.ink }}>
          The Daily and Solo now come in three levels. You pick one when you start.
        </p>
      </MotionReveal>
      <MotionReveal index={2}><MoodChips mobile={mobile} /></MotionReveal>
    </ReleaseAnnouncement>
  );
};

export default LevelsAnnouncement;
