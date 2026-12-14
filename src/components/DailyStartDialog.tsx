import React from "react";
import { dailyTitle } from "@/lib/daily100";
import { DAILY_SCREEN_FADE_MS } from "@/lib/animationTiming";
import { BUTTON_PALETTE, COLORS, FONT_FAMILY_UI, FONT_WEIGHT, RADIUS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { STUDY_LEVELS_ENABLED } from "@/lib/featureFlags";
import { useDailyLevelCounts } from "@/hooks/useDailyLevelCounts";
import { DEFAULT_STUDY_LEVEL, STUDY_LEVELS, getDailyStudyLevel, setDailyStudyLevel, studyMsFor, type StudyLevel } from "@/lib/studyLevels";
import MoodLevelRow from "@/components/MoodLevelRow";
import { playConfirm, unlockAudio } from "@/lib/sounds";
import { tr, trn } from "@/lib/i18n";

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

/** Felix's pick, 7 Dec 2026. The puzzle name sits in the status bar above. */
export const DAILY_LEVEL_QUESTION = tr("How long do you need?");
/** Only Intense (key blink) earns a bonus: +0.5 per solved round, server-side
 *  (public.whoop_points_study_bonus, mirrored by studyLevelBonus). */
const BONUS_LEVEL: StudyLevel = "blink";
const BONUS_PER_ROUND = 0.5;
/** The tag matches the Start button: ink fill (black by day, cream at night). */
const BONUS_TONE = BUTTON_PALETTE.ink;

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
  /** Archive replay: the puzzle's own day. Shows the Archive chip, and the
   *  bonus line gives way to "not scored". */
  archiveDate?: string;
}> = ({ puzzleNumber, mobile = false, busy = false, areaHeight, onStart, onHowTo, archiveDate }) => {
  const archive = archiveDate !== undefined;
  const startedRef = React.useRef(false);
  const startRef = React.useRef<HTMLButtonElement>(null);
  // Focus Start without scrolling the card, so a short screen still opens
  // at the question rather than scrolled down to the button.
  React.useEffect(() => {
    startRef.current?.focus({ preventScroll: true });
  }, []);
  const timerRef = React.useRef<number | null>(null);
  const [exiting, setExiting] = React.useState(false);
  const [level, setLevel] = React.useState<StudyLevel>(() => (STUDY_LEVELS_ENABLED ? getDailyStudyLevel() : DEFAULT_STUDY_LEVEL));
  // Dailies played per level (Felix, 14 Dec 2026). Archive replays never count, so none shown there.
  const levelCounts = useDailyLevelCounts({ enabled: STUDY_LEVELS_ENABLED && !archive });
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
    unlockAudio();
    playConfirm();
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
          gap: compact ? SPACE[8] : SPACE[12],
          textAlign: "center",
        }}
      >
        {STUDY_LEVELS_ENABLED ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: compact ? SPACE[2] : SPACE[4] }}>
              {archive ? (
                // The Archive chip already sits in the status bar above.
                <p data-testid="archive-start-label" style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, margin: 0 }}>
                  {archiveDate}
                </p>
              ) : null}
              <h1 id="daily-start-title" style={{ ...textStyle(compact ? "title" : "hero", mobile), color: COLORS.ink, margin: 0 }}>
                {DAILY_LEVEL_QUESTION}
              </h1>
              {/* Archive: the note is a pill under the question, apart from How to Play (Felix, 13 Dec 2026). */}
              {archive ? (
                <p
                  id="daily-start-body"
                  data-testid="archive-start-note"
                  style={{
                    ...textStyle("captionItalic", mobile), color: COLORS.inkMuted, margin: 0, marginTop: SPACE[2],
                    background: COLORS.panel, borderRadius: RADIUS.sm, padding: `${SPACE[2]}px ${SPACE[4]}px`,
                  }}
                >
                  {tr("Archive games do not change your streak or score.")}
                </p>
              ) : null}
              {archive ? null : (
              <p id="daily-start-body" style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, margin: 0 }}>
                {tr("Intense = Bonus +{n} per round solved", { n: BONUS_PER_ROUND })}
              </p>
              )}
            </div>
            <div
              role="radiogroup"
              aria-label={tr("Study time")}
              style={{ display: "flex", flexDirection: "column", gap: compact ? SPACE[3] : SPACE[4] }}
            >
              {STUDY_LEVELS.map((opt, i) => (
                <MoodLevelRow
                  key={opt.key}
                  enterIndex={i}
                  mood={opt.mood}
                  trailing={
                    <span
                      data-testid="daily-level-seconds"
                      style={{ ...textStyle("title", mobile), lineHeight: 1, fontVariantNumeric: "tabular-nums" }}
                    >
                      {opt.ms / 1000}s
                    </span>
                  }
                  label={
                    <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[4] }}>
                      {tr(opt.name)}
                      {opt.key === BONUS_LEVEL && !archive ? (
                        // Same size as Solo's score chips (TogetherChips ChipCell):
                        // 22px tall, 4px radius, filled black (cream at night), set in Geist.
                        <span
                          data-testid="daily-bonus-tag"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            height: 22,
                            padding: `0 ${SPACE[4]}px`,
                            borderRadius: 4,
                            boxSizing: "border-box",
                            fontFamily: FONT_FAMILY_UI,
                            fontWeight: FONT_WEIGHT.medium,
                            fontStyle: "normal",
                            fontSize: 13,
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                            background: BONUS_TONE.bg,
                            color: BONUS_TONE.fg,
                          }}
                        >
                          {tr("+{n} / round", { n: BONUS_PER_ROUND })}
                        </span>
                      ) : null}
                    </span>
                  }
                  line={opt.line}
                  active={level === opt.key}
                  onPick={() => setLevel(opt.key)}
                  disabled={busy || exiting}
                  mobile={mobile}
                  compact={compact}
                  testId="daily-study-level"
                  dataLevel={opt.key}
                  note={levelCounts ? (
                    <span data-testid="daily-level-played">
                      {levelCounts[opt.mood] === 0 ? tr("Not played yet") : trn(levelCounts[opt.mood], "Played {n} time", "Played {n} times")}
                    </span>
                  ) : undefined}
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
              {tr(dailyWelcomeLine(puzzleNumber)[0])}<br />{tr(dailyWelcomeLine(puzzleNumber)[1])}
            </p>
          </>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[1] }}>
          <button
            ref={startRef}
            type="button"
            data-testid="daily-start"
            disabled={busy || exiting}
            aria-busy={busy || exiting || undefined}
            onClick={start}
            className="ww-press"
            style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true, disabled: busy || exiting }), width: "100%" }}
          >
            {busy ? tr("Dealing…") : STUDY_LEVELS_ENABLED ? tr("Start (you have {n}s)", { n: studyMsFor(level) / 1000 }) : tr("Start")}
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
              {tr("How to Play")}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default DailyStartDialog;
