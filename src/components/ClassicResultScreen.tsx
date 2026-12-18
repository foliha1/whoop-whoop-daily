import { LANG, tr } from "@/lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { umbrellaOn } from "@/lib/launch";
import { createPortal } from "react-dom";
import { usePortalHost } from "@/hooks/usePortalHost";
import DailyShapeRule from "@/components/DailyShapeRule";
import { DAILY_CONTENT_MAX_W } from "@/components/DailyFrame";
import MotionReveal from "@/components/MotionReveal";
import ChaseHeadline from "@/components/ChaseHeadline";
import DailyMilestoneConfetti from "@/components/DailyMilestoneConfetti";
import DailyEmailModal from "@/components/DailyEmailModal";
import { getSessionUserId, onAccountChange } from "@/lib/account";
import { trackDaily } from "@/lib/dailyEvents";
import { Link } from "react-router-dom";
import { MOOD_BUTTON } from "@/components/MoodLevelRow";
import { BOT_LEVEL_MOOD } from "@/lib/levelCounts";
import { soloBadgesEarnedBy } from "@/lib/levelBadges";
import { newYearChallengeActive } from "@/lib/newYearChallenge";
import { MATCH_RECORDED_EVENT, localMatchHistory, type MatchRecord } from "@/lib/playerStats";
import { SOLO_LEVEL_LABEL } from "@/lib/soloLevel";
import type { BotLevel } from "@/lib/whoopBrain";
import { badgeArt } from "@/lib/whoopTiers";
import { badgeName } from "@/lib/badgeCatalog";
import { shownScore, soloHeadline } from "@/lib/soloResult";
import {
  BORDER,
  BUTTON_PALETTE,
  RADIUS,
  COLORS,
  FONT_FAMILY,
  RAW,
  SPACE,
  buttonStyle,
  panelStyle,
  textStyle,
} from "@/lib/tokens";

/**
 * The Classic (multiplayer + solo) result screen.
 *
 * Presentation only — it reads the finished scores and renders standings. No
 * rules, no reducer, no Daily. It is portalled to the body so it covers the
 * whole viewport rather than the board's aspect box, and it reuses the Daily's
 * shared pattern strip (`DailyShapeRule`) top and bottom.
 *
 * Everything that must keep a literal colour in both themes reads from `RAW`.
 */

/** Strip width from the spec — the 402 column minus its 24px inset each side. */
const STRIP_W = 354;
const STRIP_H = 19;

const HEADLINE = tr("Great Game!");

/**
 * Vertical fit: the design is specced at 874px tall. On a 520px viewport the
 * natural column is measured and scaled down as a whole, so the composition
 * keeps its proportions instead of reflowing or clipping.
 */
const FitScale: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const measure = () => {
      const avail = box.clientHeight;
      const natural = inner.scrollHeight;
      if (!avail || !natural) return;
      setScale(Math.min(1, avail / natural));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [children]);

  return (
    <div
      ref={boxRef}
      style={{
        width: "100%",
        flex: "1 1 auto",
        minHeight: 0,
        display: "flex",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <div
        ref={innerRef}
        style={{
          width: "100%",
          transform: scale < 1 ? `scale(${scale})` : undefined,
          transformOrigin: "center center",
          alignSelf: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
};

export type ResultEntry = { seat: number; name: string; score: number };

const ordinal = (rank: number) =>
  LANG === "es" ? `${rank}.º` : rank === 1 ? "1st" : rank === 2 ? "2nd" : rank === 3 ? "3rd" : `${rank}th`;

const ClassicResultScreen: React.FC<{
  entries: ResultEntry[];
  target: number;
  /** Host / solo only: joiners wait for the rematch. */
  canRematch: boolean;
  onPlayAgain: () => void;
  /** Omitted in solo — there is no table to share, so no button renders. */
  onInvite?: () => void;
  onDone: () => void;
  mobile?: boolean;
  /** Launched only: the viewer's seat, so a win gets the streak confetti. */
  mySeat?: number | null;
  /** Solo only: ask a signed-out player to sign in so their wins are kept. */
  askToSave?: boolean;
  /** Solo only: which FELIX was played. Shows the level, level counts, Share
   *  and a link to the Solo stats (Felix, 14 Dec 2026). */
  soloLevel?: BotLevel | null;
  /** The game moved on (Rematch): fade out over the new board, then unmount. */
  leaving?: boolean;
}> = ({ entries, target, canRematch, onPlayAgain, onInvite, onDone, mobile = false, mySeat = null, askToSave = false, soloLevel = null, leaving = false }) => {
  const portalHost = usePortalHost("mp-result");
  // The ask hides the moment the player signs in, here or in another tab.
  const [signedIn, setSignedIn] = useState(() => getSessionUserId() !== null);
  useEffect(() => onAccountChange(() => setSignedIn(getSessionUserId() !== null)), []);
  const showSaveAsk = askToSave && !signedIn;
  const [signInOpen, setSignInOpen] = useState(false);
  useEffect(() => {
    if (showSaveAsk) trackDaily("subscribe_shown", { props: { source: "solo" } });
  }, [showSaveAsk]);

  // Solo: counts per FELIX mood and any level badge this game earned. The
  // game is saved on this device just after this screen mounts, so listen.
  const [soloBadges, setSoloBadges] = useState<string[]>([]);
  useEffect(() => {
    if (!soloLevel) return;
    const onRecorded = (event: Event) => {
      const record = (event as CustomEvent<MatchRecord>).detail;
      const history = localMatchHistory();
      if (record?.mode === "solo") setSoloBadges(soloBadgesEarnedBy(history, record.id).filter((k) => badgeArt(k) !== null));
    };
    window.addEventListener(MATCH_RECORDED_EVENT, onRecorded);
    return () => window.removeEventListener(MATCH_RECORDED_EVENT, onRecorded);
  }, [soloLevel]);
  const soloMood = soloLevel ? BOT_LEVEL_MOOD[soloLevel] : null;
  const [shareState, setShareState] = useState<"idle" | "copied">("idle");
  const shareSolo = async () => {
    if (!soloLevel) return;
    const me = entries.find((e) => e.seat === mySeat);
    const felix = entries.find((e) => e.seat !== mySeat);
    const mine = shownScore(me?.score ?? 0, target);
    const theirs = shownScore(felix?.score ?? 0, target);
    const felixName = SOLO_LEVEL_LABEL[soloLevel];
    const line = mine > theirs
      ? tr("I beat {felix} {a}–{b} in Whoop! Whoop! Solo 🏆", { felix: felixName, a: mine, b: theirs })
      : mine === theirs
        ? tr("I tied {felix} {a}–{b} in Whoop! Whoop! Solo", { felix: felixName, a: mine, b: theirs })
        : tr("{felix} beat me {b}–{a} in Whoop! Whoop! Solo", { felix: felixName, a: mine, b: theirs });
    const dare = newYearChallengeActive() ? tr("Can you beat Intense FELIX before 2027? 🎆") : tr("Can you beat FELIX?");
    const text = [line, dare, "whoop-whoop.com/?mode=solo"].join("\n");
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ text });
        trackDaily("share_clicked", { props: { source: "solo", method: "native", level: soloLevel } });
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      trackDaily("share_clicked", { props: { source: "solo", method: "clipboard", level: soloLevel } });
      setShareState("copied");
      window.setTimeout(() => setShareState("idle"), 2000);
    } catch {
      /* clipboard refused: nothing to do */
    }
  };

  const ordered = entries.slice().sort((a, b) => b.score - a.score);
  // Standard competition ranking: equal scores share the position and the next
  // distinct score skips ahead (1st, 1st, 3rd).
  const rankOf = (score: number) =>
    1 + ordered.filter((o) => o.score > score).length;
  const top = ordered.length > 0 ? ordered[0].score : -Infinity;
  const winners = ordered.filter((e) => e.score === top);
  const rest = ordered.filter((e) => e.score !== top);
  const [celebrate] = useState(() =>
    umbrellaOn() && mySeat !== null && winners.some((w) => w.seat === mySeat)
    && !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
  );

  const soloMe = soloLevel ? entries.find((e) => e.seat === mySeat) : undefined;
  const soloFelix = soloLevel ? entries.find((e) => e.seat !== mySeat) : undefined;
  const headline = soloMe && soloFelix ? soloHeadline(soloMe.score, soloFelix.score) : HEADLINE;

  const strip = (
    <DailyShapeRule
      style={{ width: "100%", maxWidth: STRIP_W, height: STRIP_H, flex: "none" }}
    />
  );

  const winnerRow = (e: ResultEntry) => (
    <div
      key={e.seat}
      style={{
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: SPACE[8],
        width: "100%",
        minHeight: 57,
        padding: SPACE[4],
        background: RAW.blue,
        border: BORDER.heavy,
        borderColor: COLORS.ink,
        borderRadius: RADIUS.sm,
      }}
    >
      <span style={{ ...textStyle("resultWinner", mobile), color: RAW.blue2, flex: "0 0 auto" }}>
        {ordinal(rankOf(e.score))}
      </span>
      <span
        style={{
          ...textStyle("resultWinner", mobile),
          color: COLORS.onBlue,
          flex: "1 1 0",
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {e.name}
      </span>
      <span
        style={{
          ...textStyle("resultWinner", mobile),
          color: RAW.cream,
          flex: "0 0 auto",
          textAlign: "right",
        }}
      >
        {shownScore(e.score, target)}/{target}
      </span>
    </div>
  );

  const body = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr("Game over")}
      // Fades in over the finished board instead of covering it in one frame.
      className="ww-ui-modal-backdrop"
      data-motion-exit={leaving ? "true" : undefined}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        boxSizing: "border-box",
        height: "var(--ww-vh)",
        background: COLORS.surface,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[12],
        padding: SPACE[12],
        paddingBottom: `calc(${SPACE[12]}px + env(safe-area-inset-bottom))`,
        overflow: "hidden",
      }}
    >
      {strip}

      <FitScale>
        <div
          style={{
            width: "100%",
            maxWidth: DAILY_CONTENT_MAX_W,
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: SPACE[12],
          }}
        >
          <MotionReveal index={0}><ChaseHeadline text={headline} mobile={mobile} /></MotionReveal>

          {soloLevel && soloMood && (
            <MotionReveal index={0}><div style={{ display: "flex", justifyContent: "center" }}>
              <span
                data-testid="solo-result-level"
                data-level={soloLevel}
                style={{
                  ...textStyle("control", mobile),
                  display: "inline-flex",
                  alignItems: "center",
                  padding: `${SPACE[2]}px ${SPACE[6]}px`,
                  borderRadius: RADIUS.sm,
                  border: BORDER.heavy,
                  borderColor: COLORS.ink,
                  background: BUTTON_PALETTE[MOOD_BUTTON[soloMood]].bg,
                  color: BUTTON_PALETTE[MOOD_BUTTON[soloMood]].fg,
                }}
              >
                {tr("vs {felix}", { felix: SOLO_LEVEL_LABEL[soloLevel] })}
              </span>
            </div></MotionReveal>
          )}

          {/* Results block: standings (and a new badge) share one beige box,
              like the Daily + Archive group in the lobby (Felix, 14 Dec 2026). */}
          <MotionReveal index={1}><div
            data-testid="result-standings"
            style={{
              marginTop: soloLevel ? SPACE[4] : SPACE[16] + SPACE[2],
              display: "flex",
              flexDirection: "column",
              gap: SPACE[4],
              padding: SPACE[8],
              background: COLORS.panel,
              borderRadius: RADIUS.md,
            }}
          >
            {/* Ties at the top share 1st and each get a winner row. */}
            {winners.map((entry, index) => (
              <MotionReveal kind="list" index={index} key={entry.seat}>{winnerRow(entry)}</MotionReveal>
            ))}

            {rest.length > 0 && (
              <div
                style={{
                  ...panelStyle("panel", 4),
                  background: COLORS.surface,
                  borderColor: COLORS.ink,
                  borderRadius: RADIUS.sm,
                }}
              >
                {rest.map((e, i) => (
                  <MotionReveal kind="list" index={winners.length + i} key={e.seat}><div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: SPACE[8],
                      padding: `${SPACE[3]}px ${SPACE[2]}px`,
                      borderBottom:
                        i === rest.length - 1
                          ? undefined
                          : `2px solid ${COLORS.ink}`,
                    }}
                  >
                    <span
                      style={{
                        ...textStyle("resultRow", mobile),
                        color: COLORS.inkMuted,
                        flex: "0 0 auto",
                      }}
                    >
                      {ordinal(rankOf(e.score))}
                    </span>
                    <span
                      style={{
                        ...textStyle("resultRow", mobile),
                        color: COLORS.ink,
                        flex: "1 1 0",
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {e.name}
                    </span>
                    <span
                      style={{
                        ...textStyle("resultRow", mobile),
                        color: COLORS.ink,
                        flex: "0 0 auto",
                        textAlign: "right",
                      }}
                    >
                      {shownScore(e.score, target)}/{target}
                    </span>
                  </div></MotionReveal>
                ))}
              </div>
            )}
            {soloLevel && soloBadges.length > 0 && (
              <MotionReveal kind="list" index={entries.length}><div
                data-testid="solo-new-badge"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: SPACE[6],
                  padding: SPACE[4],
                  background: COLORS.orange,
                  border: BORDER.heavy,
                  borderColor: COLORS.ink,
                  borderRadius: RADIUS.sm,
                }}
              >
                {soloBadges.map((key) => (
                  <img key={key} src={badgeArt(key) ?? undefined} alt="" width={56} height={56} style={{ flex: "0 0 auto", display: "block" }} />
                ))}
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span style={{ ...textStyle("label", mobile), color: RAW.warmBlack }}>{soloBadges.length > 1 ? tr("New Badges!") : tr("New Badge!")}</span>
                  <span style={{ ...textStyle("control", mobile), color: RAW.warmBlack }}>{soloBadges.map((k) => badgeName(k)).join(", ")}</span>
                </div>
              </div></MotionReveal>
            )}
          </div></MotionReveal>

          {/* Solo save ask: a compact card that opens the shared sign-in
              dialog, so the keyboard never lands inside this scaled screen. */}
          {showSaveAsk && (
            <MotionReveal index={2}><div
              data-testid="solo-save-ask"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: SPACE[4],
                padding: SPACE[6],
                background: COLORS.blue,
                border: `2px solid ${RAW.warmBlack}`,
                borderRadius: RADIUS.sm,
              }}
            >
              <h2 style={{ fontFamily: FONT_FAMILY, fontSize: 28, lineHeight: 1.2, fontWeight: 400, color: COLORS.onBlue, margin: 0 }}>{tr("Save your wins!")}</h2>
              <p style={{ ...textStyle("body", mobile), color: COLORS.onBlue, margin: 0 }}>
                {tr("Keep your wins and stats on any device. No password, just a code.")}
              </p>
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                style={{ ...buttonStyle("accent", "lg", { mobile, fullWidth: true }), width: "100%" }}
              >
                {tr("Save My Wins")}
              </button>
            </div></MotionReveal>
          )}

          {/* Buttons */}
          <MotionReveal index={3}><div style={{ display: "flex", flexDirection: "column", gap: SPACE[4] }}>
            {canRematch ? (
              <button
                type="button"
                onClick={onPlayAgain}
                style={{
                  ...buttonStyle("primary", "lg", { mobile, fullWidth: true }),
                  ...textStyle("resultButton", mobile),
                  background: RAW.red,
                  color: COLORS.onRed,
                  border: BORDER.heavy,
                  borderColor: COLORS.ink,
                  borderRadius: RADIUS.sm,
                  minHeight: 79,
                }}
              >
                {tr("Rematch?")}
              </button>
            ) : (
              <div
                role="status"
                aria-live="polite"
                style={{
                  ...buttonStyle("quiet", "lg", { mobile, fullWidth: true, disabled: true }),
                  ...textStyle("resultButton", mobile),
                  background: COLORS.panel,
                  color: COLORS.inkMuted,
                  border: BORDER.heavy,
                  borderColor: COLORS.ink,
                  borderRadius: RADIUS.sm,
                  minHeight: 79,
                  cursor: "default",
                }}
              >
                WAITING…
              </div>
            )}

            <div style={{ display: "flex", gap: SPACE[4], width: "100%" }}>
              {!onInvite && soloLevel && (
                <button
                  type="button"
                  data-testid="solo-share"
                  onClick={() => void shareSolo()}
                  style={{
                    ...buttonStyle("secondary", "lg", { mobile }),
                    ...textStyle("resultButton", mobile),
                    background: RAW.blue,
                    color: COLORS.onBlue,
                    border: BORDER.heavy,
                    borderColor: COLORS.ink,
                    borderRadius: RADIUS.sm,
                    minHeight: 58,
                    flex: "1 1 0",
                    minWidth: 0,
                  }}
                >
                  {shareState === "copied" ? tr("Copied!") : tr("Share")}
                </button>
              )}
              {onInvite && (
                <button
                  type="button"
                  onClick={onInvite}
                  style={{
                    ...buttonStyle("secondary", "lg", { mobile }),
                    ...textStyle("resultButton", mobile),
                    background: RAW.blue,
                    color: COLORS.onBlue,
                    border: BORDER.heavy,
                    borderColor: COLORS.ink,
                    borderRadius: RADIUS.sm,
                    minHeight: 58,
                    flex: "1 1 0",
                    minWidth: 0,
                  }}
                >
                  {tr("Invite")}
                </button>
              )}
              <button
                type="button"
                onClick={onDone}
                style={{
                  ...buttonStyle("ink", "lg", { mobile, fullWidth: !onInvite && !soloLevel }),
                  ...textStyle("resultButton", mobile),
                  background: COLORS.ink,
                  color: COLORS.surface,
                  border: BORDER.heavy,
                  borderColor: COLORS.ink,
                  borderRadius: RADIUS.sm,
                  minHeight: 58,
                  flex: onInvite || soloLevel ? "0 0 124px" : "1 1 0",
                  width: onInvite || soloLevel ? 124 : undefined,
                }}
              >
                {tr("Done")}
              </button>
            </div>
            {soloLevel && (
              <Link
                to="/you?tab=solo"
                data-testid="solo-stats-link"
                style={{ ...textStyle("control", mobile), color: COLORS.ink, textAlign: "center", textDecoration: "underline", padding: SPACE[3], alignSelf: "center" }}
              >
                {tr("See your Solo Stats")}
              </Link>
            )}
          </div></MotionReveal>

        </div>

      </FitScale>

      {strip}
    </div>
  );

  return portalHost ? (
    <>
      {createPortal(body, portalHost)}
      {celebrate && <DailyMilestoneConfetti delayMs={330} />}
      {signInOpen && (
        <DailyEmailModal mode="restore" onClose={() => setSignInOpen(false)} />
      )}
    </>
  ) : null;
};

export default ClassicResultScreen;
