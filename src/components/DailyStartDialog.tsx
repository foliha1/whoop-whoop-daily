import React from "react";
import { dailyTitle } from "@/lib/daily100";
import { DAILY_SCREEN_FADE_MS } from "@/lib/animationTiming";
import { COLORS, RADIUS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { STUDY_LEVELS_ENABLED } from "@/lib/featureFlags";
import { DEFAULT_STUDY_LEVEL, STUDY_LEVELS, getDailyStudyLevel, setDailyStudyLevel, type StudyLevel } from "@/lib/studyLevels";
import MoodLevelRow from "@/components/MoodLevelRow";

/** Returning-player welcome lines; one per puzzle, cycling by puzzle number. */
export const DAILY_WELCOME_LINES = [
  ["Cards down. Die up.", "Ready when you are."],
  ["Shape, number, or color?", "Ready to find out?"],
  ["Last chance to stretch.", "Then it’s go time."],
  ["Eyes up. Brain on.", "The cards are about to flip."],
  ["Don’t blink.", "Okay, blink a little."],
  ["Stretch your brain.", "It’s go time."],
  ["Same nine cards for everyone.", "Ready to beat them?"],
  ["Memory feeling good today?", "Let’s find out real quick."],
  ["It’s about to get dicey.", "You can laugh."],
  ["Rub those eyes.", "It’s Whoop! Whoop! time."],
  ["I’m sure today will go great.", "But it might not, and that’s fine."],
  ["Did you stretch before this?", "You probably should."],
] as const;

export const dailyWelcomeLine = (puzzleNumber: number): readonly [string, string] =>
  DAILY_WELCOME_LINES[((puzzleNumber % DAILY_WELCOME_LINES.length) + DAILY_WELCOME_LINES.length) % DAILY_WELCOME_LINES.length];

/** Placeholder until Felix picks the line (Dec 7 2026 options in the PR). */
export const DAILY_LEVEL_QUESTION = "How long do you want to look?";
/** Only Intense (key blink) earns a bonus: +0.5 per solved round, server-side
 *  (public.whoop_points_study_bonus, mirrored by studyLevelBonus). */
const BONUS_LEVEL: StudyLevel = "blink";
const BONUS_PER_ROUND = 0.5;

/** Below this card-area height the start card tightens its rows and spacing. */
const COMPACT_BELOW_H = 470;

/**
 * The Daily start card. Like Solo's start card it fills the empty card area
 * (its positioned parent: the board grid) before the run; the cards are not
 * dealt until Start is tapped. It picks the study level (Relaxed / Focused /
 * Intense, the same mood rows as Solo's FELIX picker), then fades out and hands
 * the level to onStart.
 */
const DailyStartDialog: React.FC<{
  puzzleNumber: number;
  mobile?: boolean;
  busy?: boolean;
  /** Height of the card area it covers; short areas get tighter rows. */
  areaHeight?: number;
  onStart: (level: StudyLevel) => void;
  onHowTo?: () => void;
}> = ({ puzzleNumber, mobile = false, busy = false, areaHeight, onStart, onHowTo }) => {
  const startedRef = React.useRef(false);
  const timerRef = React.useRef<number | null>(null);
  const [exiting, setExiting] = React.useState(false);
  const [level, setLevel] = React.useState<StudyLevel>(() => (STUDY_LEVELS_ENABLED ? getDailyStudyLevel() : DEFAULT_STUDY_LEVEL));
  const levelRef = React.useRef(level);
  levelRef.current = level;
  const compact = areaHeight !== undefined && areaHeight > 0 && areaHeight < COMPACT_BELOW_H;

  const start = React.useCallback(() => {
    if (busy || startedRef.current) return;
    startedRef.current = true;
    setExiting(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    // Flag off: the picker is not shown, so the run studies for the standard
    // 10s (Look), exactly as it did before the trial.
    const chosen = STUDY_LEVELS_ENABLED ? levelRef.current : DEFAULT_STUDY_LEVEL;
    if (STUDY_LEVELS_ENABLED) setDailyStudyLevel(chosen);
    timerRef.current = window.setTimeout(() => onStart(chosen), reduced ? 0 : DAILY_SCREEN_FADE_MS);
  }, [busy, onStart]);

  React.useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return (
    <div
      role="group"
      aria-labelledby="daily-start-title"
      aria-describedby="daily-start-body"
      data-testid="daily-start-dialog"
      className="ww-ui-modal-backdrop"
      data-motion-exit={exiting ? "true" : undefined}
      style={{
        // Fills the card area (the board grid) and covers the empty slots.
        position: "absolute",
        inset: 0,
        zIndex: 5,
        display: "flex",
        overflowY: "auto",
        boxSizing: "border-box",
        padding: compact ? SPACE[6] : SPACE[8],
        background: COLORS.surface,
        borderRadius: RADIUS.md,
      }}
    >
      <div
        className="ww-ui-modal-panel"
        data-motion-exit={exiting ? "true" : undefined}
        style={{
          margin: "auto",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          gap: compact ? SPACE[5] : SPACE[8],
          textAlign: "center",
        }}
      >
        {STUDY_LEVELS_ENABLED ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}>
              <h1 id="daily-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
                {dailyTitle(puzzleNumber)}
              </h1>
              <h2 style={{ ...textStyle("subhead", mobile), color: COLORS.ink, margin: 0 }}>
                {DAILY_LEVEL_QUESTION}
              </h2>
              <p id="daily-start-body" style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, margin: 0 }}>
                Intense scores +{BONUS_PER_ROUND} for every round you solve.
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Study time"
              style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}
            >
              {STUDY_LEVELS.map((opt) => (
                <MoodLevelRow
                  key={opt.key}
                  mood={opt.mood}
                  label={
                    <>
                      {opt.name} <span style={{ opacity: 0.7 }}>· {opt.ms / 1000}s</span>
                      {opt.key === BONUS_LEVEL ? (
                        <span
                          data-testid="daily-bonus-tag"
                          style={{
                            ...textStyle("caption", mobile),
                            marginLeft: SPACE[4],
                            padding: `0 ${SPACE[3]}px`,
                            borderRadius: 999,
                            border: "1.5px solid currentColor",
                            whiteSpace: "nowrap",
                            verticalAlign: "middle",
                          }}
                        >
                          +{BONUS_PER_ROUND} / round
                        </span>
                      ) : null}
                    </>
                  }
                  line={opt.line}
                  active={level === opt.key}
                  onPick={() => setLevel(opt.key)}
                  disabled={busy || exiting}
                  mobile={mobile}
                  compact={compact}
                  testId="daily-study-level"
                  dataLevel={opt.key}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            <h1 id="daily-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
              {dailyTitle(puzzleNumber)}
            </h1>
            <p id="daily-start-body" style={{ ...textStyle("body", mobile), color: COLORS.ink, margin: 0 }}>
              {dailyWelcomeLine(puzzleNumber)[0]}<br />{dailyWelcomeLine(puzzleNumber)[1]}
            </p>
          </>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[1] }}>
          <button
            type="button"
            autoFocus
            data-testid="daily-start"
            disabled={busy || exiting}
            aria-busy={busy || exiting || undefined}
            onClick={start}
            className="ww-press"
            style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true, disabled: busy || exiting }), width: "100%" }}
          >
            {busy ? "Dealing…" : STUDY_LEVELS_ENABLED && level === BONUS_LEVEL ? `Start · +${BONUS_PER_ROUND} a round` : "Start"}
          </button>
          {onHowTo ? (
            <button
              type="button"
              data-testid="daily-start-howto"
              disabled={busy || exiting}
              onClick={onHowTo}
              className="ww-press"
              style={{
                ...buttonStyle("quiet", "sm", { mobile, fullWidth: true, disabled: busy || exiting }),
                width: "100%",
                background: "transparent",
                border: "none",
                boxShadow: "none",
                textDecoration: "underline",
              }}
            >
              How to Play
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default DailyStartDialog;
