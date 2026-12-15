import { studyLevelLabel } from "@/lib/studyLevels";
import { Shine } from "@/components/Shine";
import React from "react";
import { STUDY_LEVELS_ENABLED } from "@/lib/featureFlags";
import { DAILY_100_NUMBER, dailyTitle, hasDaily100Keepsake } from "@/lib/daily100";
import { Share } from "lucide-react";
import DailyEmailCapture from "@/components/DailyEmailCapture";
import { DAILY_ROUNDS, type DailyMark } from "@/lib/dailyEngine";
import { type DailyResult } from "@/lib/daily";
import { useDailyShareImage } from "@/hooks/useDailyShareImage";
import DailySoloPrompt from "@/components/DailySoloPrompt";
import WhoopPointsChange from "@/components/WhoopPointsChange";
import { badgeArt, formatPointsChange } from "@/lib/whoopTiers";
import { WhoopPoints } from "@/lib/whoopPoints";
import { BORDER, COLORS, RAW, RADIUS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { useThemeMode } from "@/lib/nightMode";
import DailyMilestoneConfetti from "@/components/DailyMilestoneConfetti";
import { hasCelebrated, isMilestonePreview, isMilestoneStreak, markCelebrated, PREVIEW_STREAK } from "@/lib/dailyMilestone";
import { ATTR_LABEL, BLOCK_STAGGER_MS, BLOCK_IN_MS, MARK_STAGGER_MS, MARK_IN_MS, RESULT_BLOCK, blockIn, MARKS_BASE_DELAY_MS } from "@/lib/dailyPageConstants";
import { RoundMarks, ShareBlock } from "@/components/daily/DailyShareBlock";
import { tr, trn } from "@/lib/i18n";
import { isTierBadge } from "@/lib/newBadges";
import ArchiveTag from "@/components/daily/ArchiveTag";
import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { formatNextDaily } from "@/lib/nextDaily";
import { ARCHIVE_PATH } from "@/lib/dailyArchive";

export const DailyResultCard: React.FC<{
  puzzleNumber: number;
  attributes: ("SHAPE" | "NUMBER" | "COLOR")[];
  roundsSolved: number;
  totalMisses: number;
  roundEvents: DailyMark[][];
  peekUsed: boolean;
  peekRound: number | null;
  failed: boolean;
  shareText: string;
  /** The stored run, used to render the share image. */
  result: DailyResult;
  /** Null hides the streak line entirely — never show a zero. */
  streak: number | null;
  /**
   * The Whoop Score, read only AFTER today's run was written — otherwise the
   * change line would compare against yesterday. Null hides the block.
   */
  whoop: WhoopPoints | null;
  /** Called after an email signup so the parent can re-read streak/stats. */
  onSubscribed?: (email: string, restored: boolean) => void;
  /** Hides the signup form: an address is already on file (locally or server). */
  subscribed: boolean;
  /** Today's game is kept on this device until the player signs in to save it. */
  needsSignInToSave?: boolean;
  mobile: boolean;
  revisit: boolean;
  onLeave: () => void;
  /** Badges today's game earned, rarest first (tiers included). */
  newBadges?: string[];
  /** The unlock moment already celebrated them: no second burst here, and
   *  the badges land in the score panel instead. */
  celebrated?: boolean;
  /** An archive replay: no streak, score, signup or FELIX prompt; it says
   *  "not scored" and leads back to the archive instead. */
  archive?: { date: string };
}> = ({
  archive,
  newBadges = [],
  celebrated = false,
  puzzleNumber,
  attributes,
  roundsSolved,
  totalMisses,
  roundEvents,
  peekUsed,
  peekRound,
  failed,
  shareText,
  result,
  streak,
  whoop,
  onSubscribed,
  subscribed,
  needsSignInToSave = false,
  mobile,
  revisit,
  onLeave,
}) => {
  // Once an unsigned player begins this capture, keep it mounted across the
  // auth-session update. Verification publishes the new session before the
  // merge response tells DailySignIn whether consent is still required.
  // Archive replays save nothing, so there is nothing to sign in for.
  const [emailCaptureOpen, setEmailCaptureOpen] = React.useState(() => !archive && (!subscribed || needsSignInToSave));
  React.useEffect(() => {
    if (needsSignInToSave && !archive) setEmailCaptureOpen(true);
  }, [needsSignInToSave, archive]);
  const [reminderChoiceRequired, setReminderChoiceRequired] = React.useState(false);
  // Share normally lives inside the score panel. The stand-alone Share only
  // appears if the score read is slow or failed, so it never pops in under the
  // rounds and then jumps into the panel a moment later.
  const [fallbackShare, setFallbackShare] = React.useState(false);
  React.useEffect(() => {
    if (whoop !== null) { setFallbackShare(false); return; }
    const t = window.setTimeout(() => setFallbackShare(true), 2500);
    return () => window.clearTimeout(t);
  }, [whoop]);
  // Rendered once, here: shown in the share modal and handed to the share sheet.
  // The card defaults to whatever theme the app is in; the modal's toggle is
  // per-share and never touches the app's own theme.
  const appTheme = useThemeMode().theme;
  // The rarest badge earned today goes on the share image.
  const shareBadge = newBadges[0] ?? null;
  const shareImage = useDailyShareImage(result, streak, true, appTheme, shareBadge);
  // Tier badges already show in the tier tile; the row is for everything else.
  const earnedBadges = newBadges.filter((key) => !isTierBadge(key));

  // ── 10-day streak milestone ───────────────────────────────────────────────
  // Every multiple of 10, no hardcoded list. The streak read here is the same
  // number the Streak tile displays — nothing is recomputed.
  //
  // COLLISION RULE: a clean-run celebration is planned but not built. On a
  // milestone day the milestone wins and the clean-run celebration is skipped.
  const milestonePreview = isMilestonePreview();
  // Display-only nudge so `?milestone=1` can be seen without a real streak.
  // Nothing is written and no stored streak is touched.
  const shownStreak =
    milestonePreview && !isMilestoneStreak(streak) ? PREVIEW_STREAK : streak;
  const isMilestone = isMilestoneStreak(shownStreak);
  const reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The orange tile is STATE, not animation: it applies in both motion modes.
  // Only the confetti and the shine are motion, and both are dropped entirely
  // under reduced motion — no quieter variant.
  const celebrate = isMilestone && !reducedMotion && !revisit && !celebrated;
  // Fires once per puzzle: revisits show the orange tile but no burst. Preview
  // never sets (or reads) the guard.
  const [burst] = React.useState(
    () => celebrate && (milestonePreview || !hasCelebrated(puzzleNumber))
  );
  React.useEffect(() => {
    if (burst && !milestonePreview) markCelebrated(puzzleNumber);
  }, [burst, milestonePreview, puzzleNumber]);

  // ── A new tier is a moment ────────────────────────────────────────────────
  // Crossing into a higher tier than the total sat in before today's game — or
  // earning a badge dated today — is marked on the block and hooked to the SAME
  // milestone confetti. No second celebration was invented. On a streak
  // milestone day the milestone burst already fired, so this adds nothing.
  const scoreChange =
    whoop !== null
      ? formatPointsChange(whoop.todayPoints, whoop.totalBeforeToday, whoop.total)
      : null;
  const badgeToday =
    whoop !== null &&
    whoop.badges.some(
      (b) => b.earnedOn === new Date().toISOString().slice(0, 10) && badgeArt(b.key) !== null
    );
  // Daily #100 keepsake: same orange block + same burst, with a New Badge! row.
  const keepsakeToday = puzzleNumber === DAILY_100_NUMBER && hasDaily100Keepsake();
  const newTier = (scoreChange?.tierUp ?? false) || badgeToday || keepsakeToday;
  const tierUp = newTier || earnedBadges.length > 0;
  const tierBurst = tierUp && !reducedMotion && !burst && !revisit && !celebrated;

  const resultClass = revisit ? undefined : "ww-res-in";
  const resultMotion = (block: keyof typeof RESULT_BLOCK): React.CSSProperties =>
    revisit ? {} : blockIn(block);
  const scoreSlotMotion = typeof window !== "undefined" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;


  const tileLabelStyle: React.CSSProperties = {
    ...textStyle("label", mobile),
    color: COLORS.inkMuted,
  };


  /**
   * `milestone` paints the tile brand orange with the warm-black ink used on
   * accent buttons (6.53:1 for both the number and the label) and adds the
   * looping shine. Box model — border, radius, padding, flex — is identical in
   * both states, so the tile keeps its exact dimensions.
   */
  const stat = (label: string, value: string, milestone = false) => (
    <div
      key={label}
      data-testid="stat-tile"
      data-milestone={milestone ? "1" : undefined}
      style={{
        flex: "1 1 0",
        minWidth: 0,
        border: BORDER.heavy,
        borderRadius: RADIUS.sm,
        // Archive results sit on the blue page, so their tiles stay cream.
        background: milestone ? COLORS.orange : archive ? COLORS.surface : COLORS.panel,
        padding: `${SPACE[3]}px ${SPACE[2]}px`,
        textAlign: "center",
        ...(milestone ? { position: "relative", overflow: "hidden" } : null),
      }}
    >
      <div
        style={{
          ...textStyle("heading", mobile),
          color: milestone ? RAW.warmBlack : COLORS.ink,
        }}
      >
        {value}
      </div>
      <div style={{ ...tileLabelStyle, ...(milestone ? { color: RAW.warmBlack } : null) }}>
        {label}
      </div>
      {/* Looping shine — motion only, so it is omitted under reduced motion. */}
      {milestone && !reducedMotion && (
        <span data-testid="milestone-shine" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {/* The app's shine wipe; three passes (~30s), so nothing runs
              forever on a screen left open. */}
          <Shine count={3} />
        </span>
      )}
    </div>
  );



  // Running index of each round's first mark, so the marks read as one
  // left-to-right sequence across all three rounds.
  const markOffsets: number[] = [];
  let markCount = 0;
  for (const events of roundEvents) {
    markOffsets.push(markCount);
    markCount += Math.max(1, events.length);
  }
  const sweepDelayMs = MARKS_BASE_DELAY_MS + markCount * MARK_STAGGER_MS + MARK_IN_MS;

  return (
    <div
      className={revisit ? "ww-ui-revisit" : undefined}
      style={{
        width: "100%",
        alignSelf: "stretch",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        // Rhythm is set per block below (four tiers) rather than by one uniform
        // gap, so proximity does the grouping.
        gap: 0,
      }}
    >
      {/* Hooked to the `stats` block delay (RESULT_BLOCK.stats = 2), which is
          the block the Streak tile lives in: 2 × 40ms stagger + 250ms block-in
          = 330ms, so the burst fires as the tile lands, not on frame one. */}
      {burst && (
        <DailyMilestoneConfetti
          delayMs={RESULT_BLOCK.stats * BLOCK_STAGGER_MS + BLOCK_IN_MS}
        />
      )}
      {/* A new tier reuses the same burst, timed to the score block instead. */}
      {tierBurst && (
        <DailyMilestoneConfetti
          delayMs={RESULT_BLOCK.score * BLOCK_STAGGER_MS + BLOCK_IN_MS}
        />
      )}



      <h1
        className={resultClass}
        style={{ ...textStyle("title", mobile), color: COLORS.ink, textAlign: "center", margin: 0, ...resultMotion("heading") }}
      >
        {dailyTitle(puzzleNumber, "Whoop! Whoop!")}
      </h1>
      {archive ? (
        <div
          data-testid="archive-result-label"
          className={resultClass}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: SPACE[3], flexWrap: "wrap", marginTop: SPACE[3], ...resultMotion("heading") }}
        >
          <ArchiveTag />
          <span style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted }}>{archive.date}</span>
        </div>
      ) : null}
      {/* No subhead on a completed run: the title carries it. Only a failed
          run still says its one thing; a revisit shows its results instead. */}
      {failed && (
        <p
          className={resultClass}
          style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0, marginTop: SPACE[6], ...resultMotion("message") }}
        >
          {archive ? tr("Whooped! Try another one from the archive.") : tr("Whooped! Better luck tomorrow.")}
        </p>
      )}
      {/* Your daily results: this run's numbers, the round rows, and the
          crowd comparison. */}
      <div
        className={resultClass}
        style={{ alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 0, marginTop: SPACE[6], ...resultMotion("stats") }}
      >
        <h2 style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0 }}>
          {archive ? tr("Your archive results") : tr("Your daily results")}
        </h2>

        {/* Tier 1 — a label sits close to the content it names. */}
        <div style={{ display: "flex", gap: SPACE[4], alignSelf: "stretch", marginTop: SPACE[4] }}>

          {stat(tr("Solved"), `${roundsSolved}/${DAILY_ROUNDS}`)}
          {stat(tr("Misses"), `${totalMisses}`)}
          {/* Keep the three-column summary stable while the post-write streak
              read is pending. An em dash avoids inventing a zero streak. */}
          {archive ? null : stat(
            tr("Streak"),
            shownStreak !== null && shownStreak >= 1
              ? trn(shownStreak, "{n} day", "{n} days")
              : "—",
            isMilestone
          )}

        </div>
        {STUDY_LEVELS_ENABLED ? (
          <p
            data-testid="result-study-level"
            style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0, marginTop: SPACE[2] }}
          >
            {tr("Study level: {level}", { level: studyLevelLabel(result.studyLevel) })}
          </p>
        ) : null}
        {/* Round review rows — today's information, so they live here, without
            a heading of their own. */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: SPACE[6],
          }}
        >
          {roundEvents.map((events, i) => {
            const cell: React.CSSProperties = {
              ...textStyle("caption", mobile),
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              paddingTop: SPACE[4],
              paddingBottom: SPACE[4],
            };

            return (
              <div
                key={`round-${i}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "auto minmax(0, 1fr) auto",
                  alignItems: "stretch",
                  columnGap: SPACE[3],
                  ...(i === 0 ? {} : { borderTop: `1px solid ${COLORS.inkMuted}` }),
                }}
              >
                <div style={{ ...cell, color: COLORS.inkMuted }}>R{i + 1}</div>
                <div style={{ ...cell, color: COLORS.ink }}>
                  {attributes[i] ? ATTR_LABEL[attributes[i]] : ""}
                </div>
                <div
                  style={{
                    ...cell,
                    justifyContent: "flex-end",
                    gap: SPACE[2],
                  }}
                >

                  {peekUsed && peekRound === i + 1 && (
                    <span aria-label={tr("Peek used this round")} title={tr("Peek used")}>
                      👀
                    </span>
                  )}
                  <RoundMarks
                    events={events}
                    animateFrom={revisit ? undefined : markOffsets[i]}
                    baseDelayMs={MARKS_BASE_DELAY_MS}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {archive ? (
        <div
          data-testid="archive-result-note"
          className={resultClass}
          style={{
            alignSelf: "stretch",
            display: "flex",
            flexDirection: "column",
            gap: SPACE[4],
            marginTop: SPACE[6],
            padding: SPACE[5],
            border: BORDER.heavy,
            borderRadius: RADIUS.sm,
            background: COLORS.surface,
            ...resultMotion("score"),
          }}
        >
          <p style={{ ...textStyle("body", mobile), color: COLORS.ink, margin: 0, textAlign: "center" }}>
            {tr("Archive games are just for fun. Your streak, Whoop Score and badges stay the same.")}
          </p>
          <ShareBlock
            text={shareText}
            result={result}
            streak={null}
            mobile={mobile}
            sweepDelayMs={sweepDelayMs}
            image={shareImage}
            badge={null}
          />
        </div>
      ) : null}

      {/* Did today move me. Slotted into the same staggered entry, directly
          after today's result. Absent until the score read returns — which
          only happens after the run was written. */}
      <div
        className={resultClass}
        style={{
          alignSelf: "stretch",
          display: "grid",
          // Late score reads open their slot smoothly instead of shoving
          // the share block down in one frame.
          gridTemplateRows: whoop && !archive ? "1fr" : "0fr",
          marginTop: whoop ? SPACE[6] : 0,
          transition: scoreSlotMotion
            ? "grid-template-rows 450ms cubic-bezier(.2,.8,.2,1), margin-top 450ms cubic-bezier(.2,.8,.2,1)"
            : "none",
          ...resultMotion("score"),
        }}
      >
        <div style={{
          minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column",
          opacity: whoop ? 1 : 0,
          transition: scoreSlotMotion ? "opacity 300ms ease-out 150ms" : "none",
        }}>
          <WhoopPointsChange
            points={whoop}
            mobile={mobile}
            tierUp={tierUp}
            newTier={newTier}
            newBadge={keepsakeToday}
            earnedBadges={earnedBadges}
            landBadges={celebrated && !revisit}
            animate={false}
            showStatsLink={subscribed}
            shareAction={
              <ShareBlock
                text={shareText}
                result={result}
                streak={streak}
                mobile={mobile}
                sweepDelayMs={sweepDelayMs}
                image={shareImage}
                badge={shareBadge}
                size="lg"
              />
            }
          />
        </div>
      </div>

      {/* A failed score read must never take sharing down with it. The normal
          placement remains inside the score panel whenever points resolve. */}
      {!archive && whoop === null && fallbackShare && (
        <div
          className={resultClass}
          style={{ alignSelf: "stretch", marginTop: SPACE[6], ...resultMotion("score") }}
        >
          <ShareBlock
            text={shareText}
            result={result}
            streak={streak}
            mobile={mobile}
            sweepDelayMs={sweepDelayMs}
            image={shareImage}
            badge={shareBadge}
            size="lg"
          />
        </div>
      )}

      {/* The save-your-score ask sits right after the score it saves. Share
          stays available inside that score panel whether or not this appears. */}
      {emailCaptureOpen && (
        <div
          data-testid="results-email-capture"
          className={resultClass}
          style={{
            alignSelf: "stretch",
            border: `2px solid ${RAW.warmBlack}`,
            borderRadius: RADIUS.sm,
            // Blue, not orange: the score panel turns orange on a tier-up day,
            // and two orange blocks in a row hid the ask.
            background: COLORS.blue,
            padding: SPACE[6],
            display: "flex",
            flexDirection: "column",
            marginTop: SPACE[6],
            ...resultMotion("email"),
          }}
        >
          {needsSignInToSave && (
            <p
              data-testid="sign-in-to-save"
              style={{ ...textStyle("body", mobile), color: COLORS.onBlue, margin: 0, marginBottom: SPACE[4] }}
            >
              {tr("Sign in to save this game.")}
            </p>
          )}
          <DailyEmailCapture
            onBlueSurface
            onSubscribed={(email, restored) => {
              setEmailCaptureOpen(false);
              onSubscribed?.(email, restored);
            }}
            onChoiceRequiredChange={setReminderChoiceRequired}
          />
        </div>
      )}

      <div
        className={resultClass}
        style={{ alignSelf: "stretch", marginTop: SPACE[4], ...resultMotion("solo") }}
      >
        {archive ? (
          <div data-testid="archive-exit-actions" style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: SPACE[3] }}>
            <button
              type="button"
              className="ww-press"
              data-testid="archive-more"
              onClick={onLeave}
              style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true }), minWidth: 0, paddingInline: SPACE[3] }}
            >
              {tr("Back to the Archive")}
            </button>
            <Link
              to="/"
              className="ww-press"
              data-testid="archive-home"
              style={{ ...buttonStyle("secondary", "lg", { mobile, fullWidth: true }), minWidth: 0, gap: SPACE[2], paddingInline: SPACE[3] }}
            >
              <Home size={20} aria-hidden="true" />
              {tr("Home")}
            </Link>
          </div>
        ) : (
        <DailySoloPrompt
          roundsSolved={roundsSolved}
          totalMisses={totalMisses}
          streak={streak}
          // Restored results do not retain the peek round. Without that
          // round-level evidence the round list shows no peek, so FELIX must
          // not contradict the run by attributing one to the player.
          peekUsed={peekUsed && peekRound !== null}
          seed={result.puzzleNumber}
          mobile={mobile}
          // When the next Daily is hours away, the archive is the other
          // answer to "I want another one" (Felix, 12 Dec 2026). It sits in
          // the same keep-playing box, one step quieter than Solo.
          secondary={
            <Link
              to={ARCHIVE_PATH}
              data-testid="results-archive"
              className="ww-press"
              style={{ ...textStyle("body", mobile), fontWeight: 600, minHeight: 44, display: "inline-flex", alignItems: "center", color: RAW.warmBlack, textDecoration: "underline", textUnderlineOffset: 3 }}
            >
              {tr("or replay a past Daily")}
            </Link>
          }
        />
        )}
      </div>

      {/* Leaving is the quietest choice on the page: a text link, with the
          countdown that says when there is a new Daily to come back for. */}
      {!archive ? (
        <div
          data-testid="results-footer"
          className={resultClass}
          style={{ alignSelf: "stretch", display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[3], marginTop: SPACE[3], ...resultMotion("solo") }}
        >
          <span data-testid="results-next-daily" style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted }}>
            {formatNextDaily().visible}
          </span>
          <button
            type="button"
            className="ww-press"
            data-testid="results-done"
            onClick={() => { if (!reminderChoiceRequired) onLeave(); }}
            disabled={reminderChoiceRequired}
            style={{
              ...textStyle("body", mobile),
              fontWeight: 600,
              minHeight: 44,
              display: "inline-flex",
              alignItems: "center",
              gap: SPACE[2],
              padding: 0,
              background: "none",
              border: "none",
              color: reminderChoiceRequired ? COLORS.inkMuted : COLORS.ink,
              cursor: reminderChoiceRequired ? "default" : "pointer",
              textDecoration: "underline",
              textUnderlineOffset: 3,
            }}
          >
            <Home size={18} aria-hidden="true" />
            {tr("Home")}
          </button>
        </div>
      ) : null}
    </div>
  );
};
