// ============================================================================
// MultiplayerGameView — prompt 12b, Figma-accurate multiplayer surface.
//
// Rendering-only. All state comes from PublicState + the transient event
// stream. No reducer touches, no new tokens. Pixel values below are
// transcribed from the Figma spec at a 385px content column; card grid uses
// aspect-ratio so it scales gracefully on narrower phones without changing
// the ratio.
//
// Chip state derivation is deterministic:
//   claimBy === seat           → WHOOP!  (arbiter grant is authoritative)
//   event GREAT_MATCH on seat  → NICE!  (transient, 1.4s window)
//   disconnected[seat]         → GONE   (see report — invented state)
//   AWAITING_ROLL && roller    → ROLLING!
//   FLIPPING     && flipper    → FLIPPING
//   otherwise                  → idle
// Precedence is top-down so a claim winner reads WHOOP! even if they were
// also the flipper the moment before.
//
// TOO SLOW! chip state is included in the style map but does not fire on
// opponent chips in normal flow — the arbiter's `won:false` is a local-only
// signal to the loser (see multiplayer.ts). The design system carries the
// state; the game currently only surfaces it on the SELF banner.
// ============================================================================

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { House, Settings as SettingsIcon, X } from "lucide-react";
import { usePortalHost } from "@/hooks/usePortalHost";
import { useMotionExit } from "@/hooks/useMotionExit";
import SettingsSheet from "@/components/SettingsSheet";
// Lazy: ClassicDemo shows this file's real board pieces, so a static import
// here would be a cycle.
const ClassicDemo = React.lazy(() => import("@/components/ClassicDemo"));

import { MOBILE_SHELL_PAD } from "@/lib/layout";
import GameCard from "@/components/GameCard";
import ClassicResultScreen from "@/components/ClassicResultScreen";
import { BORDER, COLORS, CONTROL_H, FONT_FAMILY, MOTION, RADIUS, RAW, SHADOW, SPACE, textStyle, buttonStyle, panelStyle, applySelectionPulseVars } from "@/lib/tokens";
import { DAILY_CONTENT_MAX_W } from "@/components/DailyFrame";
import type { PublicState } from "@/lib/publicState";
import type { IntentAction, RollAttribute, RollCommitPayload, TransientEvent } from "@/lib/multiplayer";
import { ROLL_HERO_MS } from "@/lib/multiplayer";
import {
  CARD_FLIP_MS, DEAL_LAND_MS, DEAL_STAGGER_MS, DIE_SETTLE_MS,
  MUSIC_LOBBY_OUT_MS, MUSIC_PLAY_IN_MS, MUSIC_PLAY_FADE_MS, MUSIC_PLAY_OUT_MS, MUSIC_RESULTS_IN_MS, MUSIC_RESULTS_FADE_MS,
} from "@/lib/animationTiming";
import { flipStartAngle } from "@/lib/flipStartAngle";
import {
  GREAT_MATCH_DELAY_MS, DEAL_MOVE_MS, WRONG_ANIM_MS, SETTLE_REVEAL_HOLD_MS, DAILY_MATCH_REVEAL_MS,
  applyAnimationTimingVars,
  CLAIM_ABANDON_MS,
  JOINER_TAP_ACK_TIMEOUT_MS,
} from "@/lib/animationTiming";
import {
  claimWindowLive, presentationElapsed, shouldClearTapAck, type TapAck,
} from "@/lib/classicResponsiveness";
import { beginTimingGame, flushTiming, noteClaimSeen, noteClaimTap, noteClaimVerdict, recordHostTap, setTimingClock, watchFrames } from "@/lib/classicTiming";
import { SETTLE_MATCH_MS, SETTLE_WRONG_MS } from "@/hooks/useGameState";
import DailyMatchGhost, { type GhostCard } from "@/components/DailyMatchGhost";
import { serverNow } from "@/hooks/useServerClock";
import { TARGET_SCORE, MAX_WRONG_CLAIMS_PER_ROUND } from "@/hooks/useGameState";

import RollHeroOverlay, { TUMBLE_MS } from "@/components/RollHeroOverlay";
import { CLASSIC_ACTION_ROW_HEIGHT } from "@/lib/layout";
import { MATCH_ART_SRC } from "@/components/MatchDie";
import type { Card } from "@/cardData";
import { callClaimLock, type ClaimLockResult } from "@/lib/claimLock";
import {
  playFlip, playDiceRoll, playWhoopCall, playCorrect, playWrong, playDeal,
  playSelect, playDeselect, playDieLand, playFinale, playStart, playWin, playLose,
  unlockAudio, startTheme, stopTheme, CLASSIC_THEME_FILE, GAMEPLAY_THEME_FILE,
} from "@/lib/sounds";
import AutoFitText from "@/components/AutoFitText";
import { hapticTap, hapticImpact, hapticSuccess, hapticError } from "@/lib/haptics";
import { useUmbrella } from "@/lib/launch";
import { screenMusic } from "@/lib/screenMusic";
import { setSpookGhostPaused } from "@/components/SpookGhost";
import { useTogetherStatsRecorder } from "@/hooks/useTogetherStatsRecorder";
import { debugQueryOn } from "@/lib/previewHost";
import type { BotLevel } from "@/lib/whoopBrain";
import SoloLevelPicker from "@/components/SoloLevelPicker";

const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/**
 * The pair a wrong claim just locked: the cards newly added to one seat's
 * wrongBy set. Every client receives wrongBy, so this works even when a
 * joiner never saw the two-card selection (throttled broadcasts).
 */
export function wrongPairFromGrowth(
  before: number[][],
  after: number[][],
): { seat: number; idxs: number[] } | null {
  for (let seat = 0; seat < after.length; seat++) {
    const prev = new Set(before[seat] ?? []);
    const added = (after[seat] ?? []).filter((i) => !prev.has(i));
    if (added.length === 2) return { seat, idxs: added.sort((a, b) => a - b) };
  }
  return null;
}

/** Slots the match-settle ghost copies are built from. */
/** Win or lose for the end-of-game cue. A shared top score is a win. */
export function gameOutcome(
  scores: number[], seat: number | null, tableEmptied: boolean,
): "win" | "lose" | "neutral" {
  if (tableEmptied || seat === null || scores[seat] === undefined || scores.length === 0) return "neutral";
  return scores[seat] === Math.max(...scores) ? "win" : "lose";
}

export function matchGhostIndices(matchedCards: number[], lastPair: number[]): number[] {
  return matchedCards.length > 0 ? [...matchedCards] : [...lastPair];
}

interface Props {
  publicState: PublicState;
  mySeat: number | null; // null = spectator
  events?: TransientEvent[];
  // Latest server-committed roll. Drives the hero overlay when its window
  // ([startAt, startAt + ROLL_HERO_MS]) is still live on the server clock.
  rollCommit?: RollCommitPayload | null;
  // Latest host-emitted claim rejection (window mismatch). When its seat
  // matches mySeat, the pressing player sees CONNECTION ISSUE — TRY AGAIN
  // instead of a silently stuck LOCKING… state.
  lastClaimReject?: { seat: number; grant_claim_window: number; host_claim_window: number; reason: string } | null;
  onIntent: (a: IntentAction) => void;
  onLeave: () => void;
  mobile?: boolean;
  roomId: string;
  // This tab's session player key (channel identity).
  visitorId: string;
  // This browser's own id. Sent only to the claim arbiter, never broadcast.
  browserId?: string;
  /** Secret session key; sent only to the claim arbiter. */
  playerKey?: string;
  isHost: boolean;
  // Live list of visitor_ids currently present via Realtime Presence.
  // Diagnostic-only: used by the ?debug=1 overlay to compute the client's
  // view of disconnectedSeats independent of the reducer.
  presenceVisitorIds?: string[];
  // Diagnostic-only: heartbeat-derived seat sets. The overlay displays the
  // breakdown so testers do not confuse presence-only absence with the union
  // the host actually dispatches to the reducer.
  heartbeatStale?: number[];
  awaySkip?: number[];
  hostDisconnectedSeats?: number[];
  // When not "connected" AND a game is in progress, an overlay Reconnecting…
  // banner covers the board. Purely visual — no phase change, no gate.
  presenceStatus?: "connecting" | "connected" | "error";
  // Solo bypass: when true, WHOOP dispatches PLAYER_ENTER_CLAIM through
  // onIntent instead of hitting the (nonexistent) claim-lock arbiter.
  soloMode?: boolean;
  /** Shares the table link the same way the lobby's Share button does.
   *  Omitted in solo, where there is no table to invite anyone to. */
  onInvite?: () => void;
  /**
   * Together on the table server: WHOOP! WHOOP! asks the server instead of
   * the claim-lock referee. Same answer shape, so the optimistic claim flow
   * is unchanged. Omitted: the referee, as before.
   */
  claim?: (claimWindow: number) => Promise<ClaimLockResult>;
  /**
   * The game runs on the table server: the host's phone is just another
   * player (its taps get the same pressed feedback, and leaving does not end
   * the game for everyone).
   */
  tableServer?: boolean;
  /** Who may start a rematch. Default: the host (and Solo). */
  canRematch?: boolean;
  /** Solo only: FELIX's difficulty, picked on the board before the first roll. */
  soloLevel?: BotLevel;
  onSoloLevel?: (level: BotLevel) => void;
}

// -------- Figma-transcribed constants --------
const INK = COLORS.ink;               // #231F20
const SURFACE = COLORS.surface;       // #F8F2E9
const PANEL = COLORS.panel;           // #D0C3AF
const IDLE_HINT_MS = 6000;           // ON-only idle nudge delay
const MUTED = COLORS.inkMuted;        // #544C4A
const RED = COLORS.red;               // #D72229
const BLUE = COLORS.blue;             // #0072B2
const ORANGE = COLORS.orange;         // #E79024
const GREEN = COLORS.success;         // #59CD90

export const SEAT_COLORS = [RED, BLUE, ORANGE, RAW.seat4, RAW.seat5, RAW.seat6];

const R_CARD = 6.33043;

const R_BOX = 4;
const R_STRIP = 6.33043;
const BORDER_HEAVY = `2px solid ${INK}`;
const CARD_SHADOW = "0px 4px 4px rgba(0,0,0,0.25)";

type ChipKind =
  | "WHOOP"
  | "GREAT_MATCH"
  | "ROLLING"
  | "FLIPPING"
  | "PENALTY"
  | "GONE"
  | "DISCONNECTED"
  | "IDLE"
  | "EMPTY";

interface ChipStyle {
  bg: string; border: string; nameBg: string; nameBorder: string;
  name: string; badgeBg: string; badgeText: string;
  label: string; labelText: string | null; italic: boolean;
}

const CHIP: Record<ChipKind, ChipStyle> = {
  // Fixed brand fills always get a fixed foreground (Rule 1): red and blue
  // use onRed/onBlue, orange and green carry RAW.warmBlack — never themed
  // surface/ink, which flips in night mode. Spook purple supports large text at 3:1.
  IDLE:         { bg: PANEL,  border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: INK,     labelText: null,           italic: false },
  ROLLING:      { bg: ORANGE, border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: RAW.warmBlack, labelText: "ROLLING",      italic: false },
  WHOOP:        { bg: RED,    border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: COLORS.onRed,     labelText: "WHOOP!", italic: true  },
  FLIPPING:     { bg: BLUE,   border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: COLORS.onBlue,     labelText: "FLIPPING",     italic: false },
  GREAT_MATCH:  { bg: GREEN,  border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: RAW.warmBlack, labelText: "GREAT MATCH!", italic: true  },
  // Round-scoped wrong-claim lockout (v6.4).
  // Red-on-themed-surface text fails contrast (red on panel/surface drops
  // below 4.5:1, worst in night mode), so the name/label use theme ink and
  // the red survives as the border and badge cue — same pattern as the
  // destructive button correction.
  PENALTY:      { bg: RED,    border: RED,   nameBg: PANEL,   nameBorder: RED,   name: INK,   badgeBg: RED,   badgeText: COLORS.onRed, label: COLORS.onRed,  labelText: "PENALTY",      italic: false },
  // GONE — heartbeat stale, seat presumed lost. Harsher than DISCONNECTED.
  GONE:         { bg: PANEL,  border: RED,   nameBg: SURFACE, nameBorder: RED,   name: INK,   badgeBg: RED,   badgeText: COLORS.onRed, label: INK,     labelText: "GONE",         italic: false },
  // DISCONNECTED — self-reported backgrounded tab; gentler, takes precedence
  // over GONE so a reversible absence never reads as the harsher state.
  DISCONNECTED: { bg: MUTED,  border: MUTED, nameBg: PANEL,   nameBorder: MUTED, name: MUTED, badgeBg: MUTED, badgeText: PANEL,   label: PANEL,   labelText: "DISCONNECTED", italic: false },
  EMPTY:        { bg: PANEL,  border: MUTED, nameBg: PANEL,   nameBorder: MUTED, name: MUTED, badgeBg: MUTED, badgeText: PANEL,   label: MUTED,   labelText: null,           italic: false },
};

export interface DerivedChip { kind: ChipKind; name: string; score: number | null; seat: number; }

// One chip per seat, in seat order, including the human seat (rendered as
// "YOU"). Seats the host reserved but nobody joined render as EMPTY.
function deriveChips(
  s: PublicState,
  mySeat: number | null,
  events: TransientEvent[],
  penaltySeat: number | null,
): DerivedChip[] {
  const great = new Set<number>();
  for (const e of events) if (e.kind === "GREAT_MATCH") great.add(e.seat);

  const out: DerivedChip[] = [];
  for (let seat = 0; seat < s.seatCount; seat++) {
    const entry = s.seatMap.find((e) => e.seat === seat);
    if (!entry) {
      out.push({ kind: "EMPTY", name: "---", score: 0, seat });
      continue;

    }
    let kind: ChipKind = "IDLE";
    if (s.awaySeats?.includes(seat)) kind = "DISCONNECTED";
    else if (s.disconnectedSeats.includes(seat)) kind = "GONE";
    else if (s.claimBy === seat) kind = "WHOOP";
    else if (great.has(seat)) kind = "GREAT_MATCH";
    else if (penaltySeat === seat) kind = "PENALTY";
    else if ((s.phase === "AWAITING_ROLL" && s.roller === seat) || (s.rolling && s.roller === seat)) kind = "ROLLING";
    else if (s.phase === "FLIPPING" && s.flipper === seat) kind = "FLIPPING";
    out.push({
      kind,
      name: seat === mySeat ? "YOU" : entry.display_name,
      score: s.scores[seat] ?? 0,
      seat,
    });

  }
  return out;
}

// -------- Small building blocks --------

// Chip state changes (whose turn, WHOOP!, GREAT MATCH!) blend their colours
// and pop the new word in, so the turn visibly passes instead of snapping.
// Colours use a CSS transition because they are theme variables (night mode
// must keep repainting them); the word and the score use Motion.
const CHIP_COLOR_MS = 220;
const CHIP_LABEL_POP = { type: "spring", stiffness: 520, damping: 26, mass: 0.7 } as const;

/** Bumps the score up when it rises and dips it when it falls. */
const ScoreBump: React.FC<{ score: number; color: string }> = ({ score, color }) => {
  const ref = React.useRef<HTMLSpanElement>(null);
  const prev = React.useRef(score);
  const reduce = useReducedMotion();
  React.useEffect(() => {
    const before = prev.current;
    prev.current = score;
    if (reduce || !ref.current || score === before) return;
    const peak = score > before ? 1.35 : 0.8;
    const run = animate(ref.current, { scale: [1, peak, 1] }, { duration: 0.38, ease: [0.33, 0, 0.2, 1] });
    return () => run.stop();
  }, [score, reduce]);
  return (
    <span ref={ref} style={{
      display: "inline-block", transformOrigin: "center bottom",
      fontFamily: FONT_FAMILY, fontSize: 14, lineHeight: 1,
      letterSpacing: "0.02em", color,
    }}>{score}</span>
  );
};

export const ChipCell: React.FC<{ chip: DerivedChip }> = ({ chip }) => {
  const c = CHIP[chip.kind];
  const reduce = useReducedMotion();
  const colorTransition = reduce
    ? undefined
    : `background-color ${CHIP_COLOR_MS}ms ease-out, border-color ${CHIP_COLOR_MS}ms ease-out`;
  const seatColor = SEAT_COLORS[chip.seat % SEAT_COLORS.length];
  const score = chip.score ?? 0;
  const progress = Math.min(1, Math.max(0, score / TARGET_SCORE));
  const atThreshold = score >= TARGET_SCORE - 2;
  return (
    <div
      role="group"
      aria-label={`${chip.name}${c.labelText ? ` — ${c.labelText}` : ""}, ${score} of ${TARGET_SCORE}`}
      style={{
        display: "flex", flexDirection: "row", alignItems: "stretch",
        padding: 0, height: 22, borderRadius: 4, minWidth: 0,
        background: c.bg, border: `2px solid ${c.border}`,
        transition: colorTransition,
        boxSizing: "border-box", overflow: "hidden",
        boxShadow: atThreshold ? `inset 0 0 0 2px ${seatColor}` : undefined,
      }}
    >
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "0 8px", flex: "1 1 0", minWidth: 0,
        background: c.nameBg, borderRight: `2px solid ${c.border}`,
        boxSizing: "border-box", position: "relative", overflow: "hidden",
      }}>
        {chip.score !== null && (
          <div aria-hidden="true" style={{
            // Bottom meter in theme ink (brand black / night off-white)
            // keeps the name at full contrast.
            position: "absolute", left: 0, bottom: 0, height: 3,
            width: `${progress * 100}%`,
            background: c.name,
            transition: prefersReducedMotion() ? "none" : "width 400ms ease-out",
          }} />
        )}
        <AutoFitText minScale={0.8} style={{
          margin: "0 auto", flex: "1 1 0", minWidth: 0, textAlign: "center",
          fontFamily: FONT_FAMILY, fontSize: 14, lineHeight: 1,
          letterSpacing: "0.04em", color: c.name,
          position: "relative", zIndex: 1,
          // A halo in the chip's own name background keeps every letter
          // readable wherever the seat-colored fill sits under it.
          textShadow: `0 0 2px ${c.nameBg}, 0 0 2px ${c.nameBg}, 0 0 3px ${c.nameBg}`,
        }}>{chip.name}</AutoFitText>
        {chip.score !== null && (
          <span style={{
            display: "inline-flex", alignItems: "baseline", gap: 1,
            borderRadius: 2, padding: "0 3px", flexShrink: 0,
            background: c.badgeBg, boxSizing: "border-box",
          }}>
            <ScoreBump score={chip.score} color={c.badgeText} />
            <span style={{
              fontFamily: FONT_FAMILY, fontSize: 9, lineHeight: 1,
              color: c.badgeText, opacity: 0.65,
            }}>/{TARGET_SCORE}</span>
          </span>
        )}
      </div>
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "0 8px", flex: "1 1 0", minWidth: 0,
        background: "transparent", boxSizing: "border-box",
      }}>
        {c.labelText && (
          <motion.div
            key={c.labelText}
            initial={reduce ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={CHIP_LABEL_POP}
            style={{ display: "flex", flex: "1 1 0", minWidth: 0, justifyContent: "center" }}
          >
            <AutoFitText minScale={0.7} style={{
              margin: "0 auto", fontFamily: FONT_FAMILY, fontSize: 12, lineHeight: 1,
              letterSpacing: "0.04em", color: c.label,
              fontStyle: c.italic ? "italic" : "normal",
            }}>{c.labelText}</AutoFitText>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// Two-column grid — grows from one row to three as seats fill. No fixed
// height, so the card area (flex: 1 1 0) reclaims the space on small screens.
const OpponentRow: React.FC<{ chips: DerivedChip[] }> = ({ chips }) => (
  <div style={{
    display: "grid", gridTemplateColumns: "1fr 1fr",
    columnGap: 8, rowGap: 4, padding: 8, flex: "none",
    background: PANEL, border: BORDER_HEAVY, borderRadius: 4,
    boxSizing: "border-box",
  }}>
    {chips.map((c) => <ChipCell key={c.seat} chip={c} />)}
  </div>
);

const CallerSignal: React.FC<{ name: string }> = ({ name }) => (
  <div
    role="status"
    aria-live="assertive"
    style={{
      ...panelStyle("surface", 4),
      position: "absolute",
      inset: 0,
      zIndex: 9,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: 0,
      background: PANEL,
      color: COLORS.ink,
      border: BORDER.heavy,
      borderRadius: RADIUS.sm,
      pointerEvents: "none",
      overflow: "hidden",
    }}
  >
    <AutoFitText
      minScale={0.72}
      style={{ ...textStyle("control"), width: "100%", minWidth: 0, textAlign: "center", fontStyle: "italic" }}
    >
      {name} called Whoop! Whoop!
    </AutoFitText>
  </div>
);



// Top bar — 30px readout row. Settings and leave now live in the fixed
// site header, so this bar carries only the round / deck readout.
const Header: React.FC<{
  round: number;
  deckCount: number;
  umbrella: boolean;
  /** ON + Solo: the leave control shows the Home icon (still confirms). */
  solo?: boolean;
  onLeave: () => void;
  onSettings: () => void;
}> = ({ round, deckCount, umbrella, solo = false, onLeave, onSettings }) => {
  const half: React.CSSProperties = {
    flex: "1 1 0", display: "flex", alignItems: "center",
    justifyContent: "center", padding: "0 4px", minWidth: 0,
    overflow: "hidden",
  };
  const text: React.CSSProperties = {
    fontFamily: FONT_FAMILY, fontWeight: 400, fontSize: 18, lineHeight: 1,
    color: SURFACE, textAlign: "center",
    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
  };
  const leaveButton = (
    <button
      type="button"
      className="mp-header-btn"
      onClick={onLeave}
      aria-label={umbrella && solo ? "Home" : "Leave game"}
      data-testid="classic-game-leave"
      data-icon={umbrella && solo ? "home" : "x"}
      style={{
        all: "unset",
        ...(umbrella && solo
          ? { background: INK, color: SURFACE, border: BORDER.heavy, borderRadius: RADIUS.sm }
          : buttonStyle("danger", "md")),
        boxSizing: "border-box",
        width: 44, height: 44, flex: "none",
        display: "flex", alignItems: "center", justifyContent: "center",
        cursor: "pointer",
      }}
    >
      {umbrella && solo ? <House size={22} aria-hidden="true" /> : <X size={22} aria-hidden="true" />}
    </button>
  );
  return (
    <div style={{
      display: "flex", flexDirection: "row", gap: 8, height: 44, flex: "none",
    }}>
      {umbrella ? leaveButton : null}
      {/* 44px bar - 2px borders = 40px content box; 8px inset top and bottom
          makes the stretched divider exactly 24px tall. */}
      <div style={{
        flex: "1 1 0", height: 44, boxSizing: "border-box",
        display: "flex", alignItems: "center",
        padding: "8px 4px", gap: 4, overflow: "hidden",
        background: INK, border: BORDER_HEAVY, borderRadius: R_BOX,
      }}>
        <div style={half}><AutoFitText minScale={0.6} style={text}>Round: {round}</AutoFitText></div>
        <div aria-hidden="true" style={{ width: 2, background: SURFACE, alignSelf: "stretch", flex: "none" }} />
        <div style={half}><AutoFitText minScale={0.6} style={text}>{deckCount} Cards Left</AutoFitText></div>
      </div>
      <button
        type="button"
        className="mp-header-btn"
        onClick={onSettings}
        aria-label="Settings"
        style={{
          all: "unset",
          boxSizing: "border-box",
          width: 44, height: 44, flex: "none",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: INK, border: BORDER_HEAVY, borderRadius: R_BOX,
          cursor: "pointer",
        }}
      >
        <SettingsIcon size={22} color={SURFACE} aria-hidden="true" />
      </button>
      {umbrella ? null : leaveButton}
    </div>
  );
};


// Focus outline for keyboard users on the header buttons.
const HEADER_FOCUS_CSS = `
.mp-header-btn:focus-visible { outline: 2px solid ${ORANGE}; outline-offset: 2px; }
`;

const ModalShell: React.FC<{
  titleId: string;
  onCancel: () => void;
  children: React.ReactNode;
  /** ON: match the shared Daily modal panel exactly. */
  unified?: boolean;
}> = ({ titleId, onCancel, children, unified = false }) => {
  // Portalled to body: the game column is capped at 420px (and scaled entry
  // frames apply transforms), so an in-tree fixed/absolute overlay only ever
  // covered the mobile-width column. A modal must take over the full screen.
  const portalHost = usePortalHost("mp-modal");
  const { exiting, requestExit } = useMotionExit(onCancel);
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); requestExit(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestExit]);
  if (!portalHost) return null;
  return createPortal(
    <div
      role="presentation"
      onClick={requestExit}
      className="ww-ui-modal-backdrop"
      data-motion-exit={exiting ? "true" : undefined}
      style={{
        position: "fixed", inset: 0, zIndex: 1000,
        background: unified ? "rgba(35, 31, 32, 0.6)" : "rgba(0,0,0,0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: unified ? SPACE[8] : 16,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="ww-ui-modal-panel"
        data-motion-exit={exiting ? "true" : undefined}
        style={unified ? {
          ...panelStyle("surface", 8), maxWidth: 340, width: "100%",
          display: "flex", flexDirection: "column", gap: SPACE[8],
          fontFamily: FONT_FAMILY, color: INK,
        } : {
          background: SURFACE, border: BORDER_HEAVY, borderRadius: R_BOX,
          padding: 16, maxWidth: 340, width: "100%",
          display: "flex", flexDirection: "column", gap: 12,
          fontFamily: FONT_FAMILY, color: INK,
        }}
      >
        {children}
      </div>
    </div>,
    portalHost,
  );
};

/** Full-screen liveness veil. Portalled to body so it covers the whole
    viewport, not just the width-capped game column. */
const ReconnectingOverlay: React.FC = () => {
  const portalHost = usePortalHost("mp-reconnecting");
  if (!portalHost) return null;
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed", inset: 0, zIndex: 1100,
        background: "rgba(35,31,32,0.85)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 24, pointerEvents: "auto",
      }}
    >
      <div style={{
        background: INK, color: SURFACE, border: `2px solid ${SURFACE}`,
        borderRadius: R_BOX, padding: "14px 22px", textAlign: "center",
        ...textStyle("label"),
      }}>
        Reconnecting…
      </div>
    </div>,
    portalHost,
  );
};

/** Full-screen dice-roll layer: the ROLLING scrim plus the hero die overlay.
    Portalled to body with position:fixed so it covers the entire viewport,
    not just the width-capped game column. home/target rects are measured
    with getBoundingClientRect (viewport coordinates), so the portal parent
    rect is a zero-origin rect at the viewport origin. */
const RollOverlayPortal: React.FC<{
  isRolling: boolean;
  activeCommit: RollCommitPayload | null;
  heroRects: { home: DOMRect; target: DOMRect } | null;
  onComplete: () => void;
}> = ({ isRolling, activeCommit, heroRects, onComplete }) => {
  const portalHost = usePortalHost("mp-roll");
  if (!portalHost) return null;
  const zeroParent = new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 900, pointerEvents: "none" }}>
      {/* ROLLING scrim — beneath the die overlay, above the play content.
          Pointer-events none so header controls stay reachable; the card
          grid and WHOOP button are blocked independently. */}
      <div
        aria-hidden
        style={{
          position: "absolute", inset: 0,
          background: "rgba(35,31,32,0.6)",
          opacity: isRolling ? 1 : 0,
          pointerEvents: "none",
          transition: "opacity 250ms ease",
        }}
      />
      {activeCommit && heroRects && (
        <RollHeroOverlay
          commit={activeCommit}
          homeRect={heroRects.home}
          targetRect={heroRects.target}
          parentRect={zeroParent}
          onComplete={onComplete}
        />
      )}
    </div>,
    portalHost,
  );
};

type BannerKind = "YOUR_FLIP" | "TOO_SLOW" | "CLAIM_ERROR" | "CLAIM_LATE" | "CLAIM_WAIT" | "PENALTY" | "CANCEL" | null;


const BannerStyles: Record<Exclude<BannerKind, null>, { bg: string; text: string; label: string; icon?: boolean }> = {
  YOUR_FLIP:   { bg: BLUE,    text: COLORS.onBlue, label: "YOUR FLIP!" },
  TOO_SLOW:    { bg: INK,     text: SURFACE, label: "SOMEONE BEAT YOU TO IT" },
  // GENUINE transport failure only: the arbiter never answered and the host
  // never spoke either. A claim the host explicitly refused is CLAIM_LATE.
  CLAIM_ERROR: { bg: RED,     text: COLORS.onRed, label: "CONNECTION ISSUE — TRY AGAIN" },
  // The host refused the claim (its window had already moved on). The network
  // was fine, so this must never be dressed up as a connection problem.
  CLAIM_LATE:  { bg: INK,     text: SURFACE, label: "JUST MISSED IT — TRY AGAIN" },
  // Unknown, not lost: the arbiter's answer never reached us, so we hold the
  // claim open and follow the host. Never phrased as being beaten to it.
  CLAIM_WAIT:  { bg: INK,     text: SURFACE, label: "SLOW CONNECTION — HOLD ON" },
  PENALTY:     { bg: MUTED,   text: SURFACE, label: "PENALTY" },
  // Ink text on the themed surface; the red lives in the X icon as the cue.
  CANCEL:      { bg: SURFACE, text: INK,     label: "Cancel Match", icon: true },
};

const CancelX: React.FC = () => (
  <span aria-hidden="true" style={{
    display: "inline-block", position: "relative", width: 14.55, height: 14.55,
    marginRight: 8, flex: "0 0 auto",
  }}>
    <span style={{
      position: "absolute", top: "50%", left: "50%",
      width: 18.99, height: 1.58, background: RED,
      transform: "translate(-50%, -50%) rotate(45deg)",
    }} />
    <span style={{
      position: "absolute", top: "50%", left: "50%",
      width: 18.99, height: 1.58, background: RED,
      transform: "translate(-50%, -50%) rotate(-45deg)",
    }} />
  </span>
);

const ScoreRow: React.FC<{
  score?: number; cardsLeft?: number; banner: BannerKind; onCancel?: () => void;
}> = ({ score = 0, cardsLeft = 0, banner, onCancel }) => {
  const box: React.CSSProperties = {
    flex: "1 1 0", height: 49.32, background: SURFACE,
    border: BORDER_HEAVY, borderRadius: R_STRIP, padding: 12.6609,
    boxSizing: "border-box", display: "flex", alignItems: "center",
    fontFamily: FONT_FAMILY, fontSize: 20, lineHeight: "24px",
  };
  if (banner) {
    const b = BannerStyles[banner];
    const clickable = banner === "CANCEL" && !!onCancel;
    return (
      <div style={{
        width: "100%", height: "100%", boxSizing: "border-box",
        display: "flex", alignItems: "stretch",
      }}>
        <button
          type="button"
          onClick={clickable ? onCancel : undefined}
          disabled={!clickable}
          aria-label={b.label}
          style={{
            all: "unset", cursor: clickable ? "pointer" : "default",
            width: "100%", height: "100%", background: b.bg, color: b.text,
            border: BORDER_HEAVY, borderRadius: R_STRIP, boxSizing: "border-box",
            padding: "6px 8px",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: FONT_FAMILY, fontSize: 16, lineHeight: 1,
            pointerEvents: clickable ? "auto" : "none",
          }}
        >
          {b.icon && <CancelX />}
          <AutoFitText minScale={0.55}>{b.label}</AutoFitText>
        </button>
      </div>
    );
  }
  return (
    <div style={{
      height: 65.32, background: PANEL, border: BORDER_HEAVY,
      borderRadius: R_BOX, padding: 8, gap: 8, boxSizing: "border-box",
      display: "flex", alignItems: "center",
    }}>
      <div style={box}>
        <span style={{ color: INK }}>Your Score:&nbsp;</span>
        <span style={{ color: RED }}>{score}</span>
      </div>
      <div style={box}>
        <span style={{ color: INK }}>Cards Left: {cardsLeft}</span>
      </div>
    </div>
  );
};

/** Exported so the scripted How to Play demo can show the real call button. */
export type ButtonKind = "WHOOP" | "YOUR_ROLL" | "SELECT_MATCH" | "DISABLED";
const ButtonStyles: Record<ButtonKind, { bg: string; text: string; label: string }> = {
  WHOOP:        { bg: RED,    text: COLORS.onRed,     label: "Whoop! Whoop!" },
  YOUR_ROLL:    { bg: ORANGE, text: RAW.warmBlack, label: "Your Roll!" },
  SELECT_MATCH: { bg: BLUE,   text: COLORS.onBlue,     label: "Select Match" },
  DISABLED:     { bg: PANEL,  text: MUTED,   label: "Wait" },
};

export const DieBox: React.FC<{
  rule: string;
  heroActive: boolean;
  waiting: boolean;
  homeRef?: React.Ref<HTMLDivElement>;
}> = ({ rule, heroActive, waiting, homeRef }) => (
  <div style={{
    width: 111, height: "100%", flex: "none", boxSizing: "border-box", background: ORANGE,
    border: BORDER_HEAVY, borderRadius: R_BOX, padding: 8,
    display: "flex", flexDirection: "column", alignItems: "center",
    justifyContent: "center",
  }}>
    {/* The 89×89 cream box is the home cell for the roll-hero overlay. When
        the overlay is live we hide the art so the animation lands cleanly.
        While AWAITING_ROLL (and not mid-hero) the face is blank — the prior
        round's rule must not read as current. Size stays fixed so layout
        does not shift when the rule appears on settle. */}
    <div
      ref={homeRef}
      style={{
        width: 89, height: 89, background: RAW.cream, borderRadius: 8,
        transform: "rotate(-3.65deg)", filter: `drop-shadow(${CARD_SHADOW})`,
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: "8%", boxSizing: "border-box",
        opacity: heroActive ? 0 : 1, overflow: "hidden",
      }}
    >
      {waiting ? (
        <span
          aria-label="Waiting for roll"
          style={{
            fontFamily: FONT_FAMILY, fontStyle: "italic", fontWeight: 400,
            fontSize: 18, lineHeight: "18px", color: RAW.warmBlack, opacity: 0.55,
            textAlign: "center", transform: "rotate(3.65deg)",
            userSelect: "none", pointerEvents: "none",
          }}
        >
          waiting<br/>for roll…
        </span>
      ) : (
        <img
          src={MATCH_ART_SRC[rule as RollAttribute]}
          alt={`Match the ${rule}`}
          draggable={false}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", pointerEvents: "none" }}
        />
      )}
    </div>
  </div>
);

// Same press/hover numbers as GameCard, so the call button and the cards
// feel like one set of things on the table.
const BTN_PRESS_SCALE = 0.04;
const BTN_HOVER_SCALE = 0.02;
const BTN_PRESS_DOWN = { duration: 0.08, ease: [0.33, 0, 0.2, 1] as const };
const BTN_PRESS_UP = { type: "spring", stiffness: 520, damping: 22, mass: 0.6 } as const;
const BTN_HOVER_EASE = { duration: 0.18, ease: [0.33, 0, 0.2, 1] as const };
const btnCanHover = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(hover: hover) and (pointer: fine)").matches === true;

export const ActionButton: React.FC<{
  kind: ButtonKind; disabled?: boolean; onClick?: () => void; label?: string;
}> = ({ kind, disabled, onClick, label }) => {
  const s = ButtonStyles[kind];
  const isDisabled = disabled || kind === "DISABLED";
  // Shine sweep only runs while it is the human seat's turn to roll.
  const shineOn = kind === "YOUR_ROLL" && !isDisabled;
  const shineStyle: React.CSSProperties = {
    pointerEvents: "none",
    background: "#F8F2E9",
    transformOrigin: "0 0",
    animationPlayState: shineOn ? "running" : "paused",
    opacity: shineOn ? 1 : 0,
  };
  // Text starts at the action role and AutoFitText only gives up a modest
  // amount of scale. Its explicit flexible width leaves room for italic glyph
  // overhang, so every state fits without making Whoop! Whoop! timid.
  const text = label ?? s.label;
  // Press and hover, the same feel as a card (GameCard): a press sinks the
  // button (smaller, a touch darker) and springs back on release; a mouse
  // hover lifts it (a little bigger, no shadow).
  const reduceMotion = useReducedMotion();
  const press = useMotionValue(0);
  const hover = useMotionValue(0);
  const btnScale = useTransform(() => (1 - BTN_PRESS_SCALE * press.get()) * (1 + BTN_HOVER_SCALE * hover.get()));
  const btnFilter = useTransform(press, (p) => (p > 0.001 ? `brightness(${1 - 0.08 * p})` : "none"));
  const pressTo = (v: number) => {
    if (reduceMotion) return;
    animate(press, v, v ? BTN_PRESS_DOWN : BTN_PRESS_UP);
  };
  const hoverTo = (v: number) => {
    if (reduceMotion) return;
    animate(hover, v, BTN_HOVER_EASE);
  };
  // A button that turns off mid-press or mid-hover settles back.
  useEffect(() => {
    if (!isDisabled) return;
    if (press.get() !== 0) animate(press, 0, BTN_PRESS_UP);
    if (hover.get() !== 0) animate(hover, 0, BTN_HOVER_EASE);
  }, [isDisabled, press, hover]);
  return (
    <motion.button
      type="button"
      className="ww-no-press"
      onClick={isDisabled ? undefined : () => { hapticImpact(); onClick?.(); }}
      disabled={isDisabled}
      onPointerDown={isDisabled ? undefined : () => pressTo(1)}
      onPointerUp={() => pressTo(0)}
      onPointerCancel={() => pressTo(0)}
      onPointerEnter={isDisabled ? undefined : (e) => { if (e.pointerType === "mouse" && btnCanHover()) hoverTo(1); }}
      onPointerLeave={() => { pressTo(0); hoverTo(0); }}
      style={{
        all: "unset", cursor: isDisabled ? "not-allowed" : "pointer",
        scale: btnScale,
        filter: btnFilter,
        WebkitTapHighlightColor: "transparent",
        touchAction: "manipulation",
        flex: "1 1 0", minWidth: 0, alignSelf: "stretch", background: s.bg, color: s.text,
        border: BORDER_HEAVY, borderRadius: R_BOX, boxSizing: "border-box",
        display: "flex", alignItems: "center", justifyContent: "center",
        ...textStyle("action", true),
        textAlign: "center",
        padding: `0 ${SPACE[4]}px`,
        position: "relative", overflow: "hidden",
      }}
    >
      <AutoFitText minScale={0.72} style={{ position: "relative", zIndex: 1, width: "100%", minWidth: 0, textAlign: "center" }}>
        {text}
      </AutoFitText>


      <span aria-hidden="true" className="ww-shine-thin" style={shineStyle} />
      <span aria-hidden="true" className="ww-shine-wide" style={shineStyle} />
    </motion.button>
  );
};

// -------- Diagnostic overlay (?debug=1) --------
//
// Inert unless window.location.search contains debug=1. Values are read
// live from props on every render — no snapshots. Never mutates state or
// intercepts pointer events.
const useDebugFlag = (): boolean => {
  const read = () =>
    typeof window !== "undefined" && debugQueryOn();
  const [on, setOn] = React.useState<boolean>(read);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = () => setOn(read());
    window.addEventListener("popstate", handler);
    window.addEventListener("hashchange", handler);
    return () => {
      window.removeEventListener("popstate", handler);
      window.removeEventListener("hashchange", handler);
    };
  }, []);
  return on;
};

const PresenceDebugOverlay: React.FC<{
  mySeat: number | null;
  visitorId: string;
  seatMap: PublicState["seatMap"];
  reducerDisconnectedSeats: number[];
  presenceVisitorIds?: string[];
  heartbeatStale?: number[];
  awaySkip?: number[];
  hostDisconnectedSeats?: number[];
}> = ({
  mySeat,
  visitorId,
  seatMap,
  reducerDisconnectedSeats,
  presenceVisitorIds,
  heartbeatStale = [],
  awaySkip = [],
  hostDisconnectedSeats = [],
}) => {
  const on = useDebugFlag();
  if (!on) return null;
  const present = new Set(presenceVisitorIds ?? []);
  const total = seatMap.length;
  const presenceOnlyMissing = seatMap
    .filter((e) => !present.has(e.pid))
    .map((e) => e.seat);
  const connected = total - presenceOnlyMissing.length;
  return (
    <div
      style={{
        position: "absolute",
        bottom: 4,
        left: 4,
        zIndex: 1000,
        background: "rgba(35,31,32,0.88)",
        color: "#F8F2E9",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
        lineHeight: "14px",
        padding: "6px 8px",
        borderRadius: 4,
        maxWidth: 320,
        pointerEvents: "none",
        whiteSpace: "pre-wrap",
      }}
      aria-hidden="true"
      data-testid="presence-debug-overlay"
    >
      {`mySeat: ${mySeat ?? "-"}
pid: ${visitorId}
connected: ${connected}/${total}
presenceOnlyMissing: [${presenceOnlyMissing.join(",")}]
heartbeatStale: [${heartbeatStale.join(",")}]
awaySkip: [${awaySkip.join(",")}]
hostDisconnectedSeats: [${hostDisconnectedSeats.join(",")}]
reducer.disconnected: [${reducerDisconnectedSeats.join(",")}]
presenceIds: ${presenceVisitorIds ? presenceVisitorIds.length : "n/a"}`}
    </div>
  );
};

// Debug-only action buttons (?debug=1). Inert otherwise.
const DebugControls: React.FC<{
  deckCount: number;
  isHost: boolean;
  onIntent: (a: IntentAction) => void;
}> = ({ deckCount, isHost, onIntent }) => {
  const on = useDebugFlag();
  // Host/solo only: joiners have no debug authority, so don't offer the UI.
  if (!on || !isHost) return null;
  return (
    <div style={{ position: "absolute", bottom: 4, right: 4, zIndex: 1001, display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
      <button
        type="button"
        onClick={() => onIntent({ type: "DEBUG_DRAIN_DECK" })}
        style={{
          background: "rgba(35,31,32,0.88)",
          color: "#F8F2E9",
          border: "1px solid #F8F2E9",
          borderRadius: 4,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 11,
          padding: "4px 8px",
          cursor: "pointer",
        }}
        data-testid="debug-drain-deck"
      >
        {`Drain draw pile (${deckCount})`}
      </button>
      <button
        type="button"
        onClick={() => onIntent({ type: "DEBUG_FORCE_END_GAME" })}
        style={{
          background: "rgba(35,31,32,0.88)",
          color: "#F8F2E9",
          border: "1px solid #F8F2E9",
          borderRadius: 4,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 11,
          padding: "4px 8px",
          cursor: "pointer",
        }}
        data-testid="debug-force-end-game"
      >
        Force End Game
      </button>
    </div>
  );
};

// -------- Main component --------


const MultiplayerGameView: React.FC<Props> = ({
  publicState: s, mySeat, events = [], rollCommit = null, lastClaimReject = null, onIntent, onLeave, mobile = false, roomId, visitorId, browserId = "", playerKey, isHost, presenceVisitorIds,
  heartbeatStale, awaySkip, hostDisconnectedSeats, presenceStatus, soloMode = false, onInvite, claim, tableServer = false, canRematch: canRematchProp, soloLevel, onSoloLevel,
}) => {
  const umbrella = useUmbrella();
  useTogetherStatsRecorder(s, mySeat, umbrella && !soloMode);
  const [showSettings, setShowSettings] = React.useState(false);
  const [showLeave, setShowLeave] = React.useState(false);
  const [showHowTo, setShowHowTo] = React.useState(false);
  const modalOpen = showSettings || showLeave || showHowTo;


  // Fade in a radial vignette over the persistent intro-animation still once
  // gameplay mounts, softening the background pattern behind the board.
  // Fade it back out when the game ends so the background returns cleanly.
  const isGameOver = s.phase === "GAME_OVER";
  const [bgOverlayVisible, setBgOverlayVisible] = useState(false);
  // End of game. Fires on the transition only, and the ref is seeded from the
  // phase at mount, so joining a finished table plays nothing.
  const wasGameOverRef = React.useRef(isGameOver);
  useEffect(() => {
    const was = wasGameOverRef.current;
    wasGameOverRef.current = isGameOver;
    // The closing cue leans into the results theme (see the music story
    // below). A seat at the top score (ties included, like the confetti)
    // hears the win; any other seat hears the kind lose. A table that
    // emptied out, or a viewer with no seat, gets the plain finale.
    if (was || !isGameOver) return;
    const outcome = gameOutcome(s.scores, mySeat, s.messageType === "warning");
    if (outcome === "win") playWin();
    else if (outcome === "lose") playLose();
    else playFinale();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGameOver]);

  // ---- Music: the story of a game (Felix, 3 Dec 2026) --------------------
  // 1. Gather: the lobby theme (MultiplayerWindow).
  // 2. Curtain up: the lobby fades out; playStart's single low A lands
  //    with the first dealt card (see the deal effect).
  // 3. Focus: the play loop (the lobby's marimba, stripped down) fades in
  //    once the opening deal has settled.
  // 4. Reveal: at game over the loop fades and playFinale's chord rings.
  // 5. Celebrate: the results theme fades in as the chord opens out.
  // While the How to Play demo is open it owns the music; this effect re-runs
  // when the demo closes and restores the right state. A table that was
  // already over when this view mounted goes straight to the results theme.
  const mountedOverRef = React.useRef(isGameOver);
  useEffect(() => {
    if (showHowTo) return;
    const results = screenMusic("results", umbrella, CLASSIC_THEME_FILE) ?? undefined;
    let t: ReturnType<typeof setTimeout> | undefined;
    if (isGameOver && mountedOverRef.current) {
      startTheme(results);
    } else if (isGameOver) {
      stopTheme({ fadeOutMs: MUSIC_PLAY_OUT_MS });
      t = setTimeout(() => startTheme(results, { fadeInMs: MUSIC_RESULTS_FADE_MS }), MUSIC_RESULTS_IN_MS);
    } else {
      stopTheme({ fadeOutMs: MUSIC_LOBBY_OUT_MS });
      t = setTimeout(() => startTheme(GAMEPLAY_THEME_FILE, { fadeInMs: MUSIC_PLAY_FADE_MS }), MUSIC_PLAY_IN_MS);
    }
    return () => { if (t) clearTimeout(t); };
  }, [isGameOver, showHowTo, umbrella]);

  // The Spook ghost stays out of live play (Solo and Together alike); it only
  // drifts back in on the result screen.
  useEffect(() => {
    setSpookGhostPaused(!isGameOver);
    return () => setSpookGhostPaused(false);
  }, [isGameOver]);

  useEffect(() => {
    if (isGameOver) {
      setBgOverlayVisible(false);
      return;
    }
    const id = requestAnimationFrame(() => setBgOverlayVisible(true));
    return () => cancelAnimationFrame(id);
  }, [isGameOver]);

  // ---- roll-hero overlay wiring ----------------------------------------
  // Root of the play area — the overlay is absolutely positioned inside it.
  // Home ref points at the 80×80 cream box inside the dice tray.
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const homeRef = React.useRef<HTMLDivElement | null>(null);
  // `activeCommit` is the commit we're CURRENTLY animating. It becomes null
  // when the 1100ms window expires (or is skipped if we arrived too late).
  // Pending sound timers, cleared on unmount so no chime outlives the board.
  const soundTimersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  React.useEffect(() => {
    applyAnimationTimingVars();
    applySelectionPulseVars();
    return () => { soundTimersRef.current.forEach(clearTimeout); soundTimersRef.current = []; };
  }, []);

  const [activeCommit, setActiveCommit] = React.useState<RollCommitPayload | null>(null);
  const [heroRects, setHeroRects] = React.useState<{
    home: DOMRect; target: DOMRect; parent: DOMRect;
  } | null>(null);
  React.useEffect(() => {
    if (!rollCommit) return;
    // Ignore repeats of the same commit (state updates after we've completed).
    if (activeCommit && activeCommit.startAt === rollCommit.startAt) return;
    const elapsed = serverNow() - rollCommit.startAt;
    if (elapsed >= ROLL_HERO_MS) return; // arrived too late — skip animation
    const home = homeRef.current?.getBoundingClientRect() ?? null;
    const target = cardAreaRef.current?.getBoundingClientRect() ?? null;
    const parent = rootRef.current?.getBoundingClientRect() ?? null;
    if (!home || !target || !parent) return;
    setHeroRects({ home, target, parent });
    setActiveCommit(rollCommit);
    playDiceRoll();
    // The cube looks settled at DIE_SETTLE_MS (the tumble's tail runs on to
    // TUMBLE_MS unseen). The landing pat is scheduled against the same server
    // clock, so a client that joined the roll late never hears a landing that
    // already happened.
    const landAt = setTimeout(() => playDieLand(), Math.max(0, DIE_SETTLE_MS - elapsed));
    soundTimersRef.current.push(landAt);
    hapticImpact();
    // cardAreaRef is declared below; the ref itself is stable so eslint's
    // dependency check is not helpful here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollCommit]);
  const heroActive = activeCommit !== null;
  // Last-flip claim window: no timer is ever shown. The host's server-clock
  // end only decides the exact moment the Whoop! Whoop! button stops being
  // live, so a late or returning client never offers a dead claim.
  const [windowLive, setWindowLive] = React.useState(true);
  React.useEffect(() => {
    if (s.phase !== "CLAIM_WINDOW" || s.claimWindowEndsAt == null) {
      setWindowLive(true);
      return;
    }
    const endsAt = s.claimWindowEndsAt;
    const live = claimWindowLive(endsAt, serverNow());
    setWindowLive(live);
    if (!live) return;
    const t = setTimeout(() => setWindowLive(false), Math.max(0, endsAt - serverNow()));
    return () => clearTimeout(t);
  }, [s.phase, s.claimWindowEndsAt]);
  const isMyTurnToRoll = mySeat !== null && s.roller === mySeat && s.phase === "AWAITING_ROLL" && !s.rolling;
  const isMyTurnToFlip = mySeat !== null && s.flipper === mySeat && s.phase === "FLIPPING" && s.peekingCard === null;
  // ON-only idle nudge: after IDLE_HINT_MS of waiting on my roll/flip, show a
  // hint. The key changes on every new turn (face-up count moves on a flip), so
  // the timer restarts per turn and clears the instant the player acts.
  const idleKind: "roll" | "flip" | null = !umbrella ? null : isMyTurnToRoll ? "roll" : isMyTurnToFlip ? "flip" : null;
  const idleKey = idleKind ? `${idleKind}:${s.grid.filter((g) => g.card !== null).length}` : "";
  const [idleHint, setIdleHint] = React.useState<"roll" | "flip" | null>(null);
  React.useEffect(() => {
    setIdleHint(null);
    if (!idleKey) return;
    const kind = idleKey.split(":")[0] as "roll" | "flip";
    const t = setTimeout(() => setIdleHint(kind), IDLE_HINT_MS);
    return () => clearTimeout(t);
  }, [idleKey]);
  // NOTE: the old ~500ms "flip rotation freeze" on WHOOP was removed — a
  // player may claim mid-flip, so there is no window where the button is inert.
  // Cards must LOOK inert while another seat holds an open claim — otherwise a
  // player taps, nothing happens, and the game reads as frozen.
  const otherSeatClaiming =
    mySeat !== null && s.claimBy !== null && s.claimBy !== mySeat;
  // Cards this player burned on a wrong claim this round. Locked for them,
  // still live for every other seat — so this is derived from MY seat only
  // and never from the wrongBy union.
  const lockedForMe = React.useMemo(
    () => new Set<number>(mySeat === null ? [] : s.wrongBy[mySeat] ?? []),
    [s.wrongBy, mySeat],
  );
  // RULES: a player may call out at ANY moment once the round's rule is
  // rolled — during someone else's flip, between turns, before a single card
  // has been turned. There is deliberately NO flip requirement here: the only
  // guards are the rolled-rule gate (phase), an open claim, SETTLING, game
  // over, and a seat that is out of the game.
  const seatOutOfGame =
    mySeat !== null && (s.disconnectedSeats?.includes(mySeat) ?? false);
  // v7.2: two wrong calls per round and this seat is out of calls until the
  // round ends. Derived from MY seat only — never shown for anyone else.
  const myMisses = mySeat === null ? 0 : s.missesThisRound?.[mySeat] ?? 0;
  const outOfCalls = myMisses >= MAX_WRONG_CLAIMS_PER_ROUND;
  const canClaim =
    mySeat !== null &&
    !seatOutOfGame &&
    !outOfCalls &&
    // The rotation claim window keeps claims live after the last flip of a
    // rotation. No countdown UI — the live WHOOP! button is the only signal.
    (s.phase === "FLIPPING" || (s.phase === "CLAIM_WINDOW" && windowLive)) &&
    s.claimBy === null;
  const inClaimMode = s.phase === "CLAIM_SELECTING" && s.claimBy === mySeat;
  const [claimBusy, setClaimBusy] = React.useState(false);
  const [tooSlowAt, setTooSlowAt] = React.useState<number | null>(null);
  const [claimErrAt, setClaimErrAt] = React.useState<number | null>(null);
  // Host said no (its claim window had moved on). Not a transport failure.
  const [claimLateAt, setClaimLateAt] = React.useState<number | null>(null);
  // "Unknown, not lost": the arbiter's answer never reached us. Purely a
  // message — it never pulls the claim.
  const [claimWaitAt, setClaimWaitAt] = React.useState<number | null>(null);
  // ---- optimistic claim entry -------------------------------------------
  // The arbiter (claim_locks UNIQUE index) is untouched and still decides who
  // claimed. What is optimistic is ONLY this client's UI: the claimant opens
  // claim mode the instant they press and may lock both cards while the
  // arbiter's answer is in flight. Selections made before the host's grant
  // arrives are buffered locally and flushed as real intents on grant, so the
  // host stays the single authority for state. If the arbiter says lost, the
  // claim is pulled: buffered selections are dropped and nothing was ever
  // sent, so there is no residue to undo.
  const [pendingClaim, setPendingClaim] = React.useState<number | null>(null);
  // Cancel pressed while the claim was still in flight: honoured locally at
  // once (the UI leaves claim mode) and replayed to the host if the grant
  // still lands, so host and client never diverge.
  const [pendingCancelled, setPendingCancelled] = React.useState(false);
  const cancelPendingRef = React.useRef(false);
  const claimPending = pendingClaim !== null && !pendingCancelled;
  const claimMode = inClaimMode || claimPending;
  // Board lock: from the press until the claim resolves, a seat with a claim
  // in flight (or another seat's open claim) cannot tap or focus any card.
  // During an authoritative claim the shared pulse is the visible lock signal;
  // dimming would fight its stroke/glow. Claimant-specific wrong-card locks
  // remain dimmed independently below.
  const boardLocked =
    otherSeatClaiming || (claimBusy && !claimMode) || (pendingCancelled && claimBusy);
  const cardsInteractive = !boardLocked;

  // Clear transient claim feedback when the claim window rotates.
  React.useEffect(() => {
    setTooSlowAt(null);
    setClaimErrAt(null);
    setClaimLateAt(null);
    setClaimWaitAt(null);
    setPendingClaim(null);
    setPendingCancelled(false);
    cancelPendingRef.current = false;
  }, [s.claimWindow]);


  // Auto-clear TOO SLOW after a short interval so the banner doesn't stick.
  React.useEffect(() => {
    if (tooSlowAt === null) return;
    const t = setTimeout(() => setTooSlowAt(null), 1400);
    return () => clearTimeout(t);
  }, [tooSlowAt]);
  // Auto-clear claim-error banner similarly.
  React.useEffect(() => {
    if (claimErrAt === null) return;
    const t = setTimeout(() => setClaimErrAt(null), 1800);
    return () => clearTimeout(t);
  }, [claimErrAt]);
  React.useEffect(() => {
    if (claimLateAt === null) return;
    const t = setTimeout(() => setClaimLateAt(null), 1800);
    return () => clearTimeout(t);
  }, [claimLateAt]);
  // The "unknown" notice clears the moment the host's authoritative claim
  // arrives for us — the fast path failed but the claim was real.
  React.useEffect(() => {
    if (inClaimMode) setClaimWaitAt(null);
  }, [inClaimMode]);

  // Bounded local wait. If our claim is still only optimistic after the host's
  // own abandon bound, the insert never landed: drop the optimistic claim so
  // the player can press again. This is a "try again", never a loss.
  React.useEffect(() => {
    if (!claimPending || inClaimMode) return;
    const t = setTimeout(() => {
      setPendingClaim(null);
      setPendingCancelled(false);
      cancelPendingRef.current = false;
      setOptimisticSel([]);
      setClaimWaitAt(null);
      setClaimErrAt(Date.now());
    }, CLAIM_ABANDON_MS);
    return () => clearTimeout(t);
  }, [claimPending, inClaimMode]);



  // Host refused our claim grant (its claim window had already moved on, or
  // the board never became claimable in time). The connection was fine — the
  // claim simply did not stick — so this shows JUST MISSED IT, never the
  // CONNECTION ISSUE banner, which is reserved for real transport silence.
  const lastRejectKeyRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!lastClaimReject || mySeat === null) return;
    if (lastClaimReject.seat !== mySeat) return;
    const key = `${lastClaimReject.grant_claim_window}:${lastClaimReject.host_claim_window}:${lastClaimReject.reason}`;
    if (lastRejectKeyRef.current === key) return;
    lastRejectKeyRef.current = key;
    console.warn("[claim_reject:self]", lastClaimReject);
    setClaimBusy(false);
    // Pull the optimistic claim: the host never opened one for us.
    setPendingClaim(null);
    setClaimWaitAt(null);
    setClaimLateAt(Date.now());

  }, [lastClaimReject, mySeat]);

  // -------- Sound effects --------
  // Each fires once per event using refs to remember previous values / seen
  // event ids. Do not derive from render — refs survive re-renders and dedupe
  // re-broadcasts of the same PublicState snapshot.
  const prevPeekForSoundRef = React.useRef<number | null>(s.peekingCard);
  React.useEffect(() => {
    const prev = prevPeekForSoundRef.current;
    prevPeekForSoundRef.current = s.peekingCard;
    // Same near-subliminal cue both ways: a card flipping up, and the same
    // card flipping back down when the peek ends.
    if (prev === null && s.peekingCard !== null) playFlip();
    else if (prev !== null && s.peekingCard === null) playFlip();
  }, [s.peekingCard]);

  const prevClaimByRef = React.useRef<number | null>(s.claimBy);
  React.useEffect(() => {
    const prev = prevClaimByRef.current;
    prevClaimByRef.current = s.claimBy;
    if (prev === null && s.claimBy !== null) playWhoopCall();
  }, [s.claimBy]);

  // Remember the last pair of touched cards. The NOPE event lands on the tick
  // after the claim resolves, when selectedCards is already empty — so this
  // ref is never cleared, only overwritten by the next full pair.
  // Layout effect, and declared BEFORE the settle effects below, so a claim
  // that lands its pair and its SETTLING phase in the same commit (the bot's
  // claims do) still has the pair recorded when the reward layer measures.
  const lastPairRef = React.useRef<number[]>([]);
  React.useLayoutEffect(() => {
    if (s.selectedCards.length === 2) {
      lastPairRef.current = [...s.selectedCards];
    }
  }, [s.selectedCards]);

  // Last seat to hold an open claim — the settle state itself no longer
  // carries the claimant once the claim window closes.
  const lastClaimSeatRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (s.claimBy !== null) lastClaimSeatRef.current = s.claimBy;
  }, [s.claimBy]);


  // ---- correct-claim settle: the Daily's shared reward layer ------------
  // The grid (and its ancestors) clip, so the reveal + hold + ghost treatment
  // is performed by copies rendered into a fixed layer at the page root, the
  // same DailyMatchGhost the Daily's board uses. Driven from BROADCAST state
  // (phase + settleKind + selectedCards), never from a local claim, so every
  // client — claimant or not — plays the identical timeline.
  const cellRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const gridRef = React.useRef(s.grid);
  gridRef.current = s.grid;
  // Slots face up as of the previous commit. Effects run after layout
  // effects, so the settle layout effect still sees the pre-reveal faces.
  const prevFaceUpRef = React.useRef<Set<number>>(new Set());
  // When each slot last turned from hidden to face up (performance.now()).
  const revealedAtRef = React.useRef<Map<number, number>>(new Map());
  React.useEffect(() => {
    const next = new Set(s.grid.flatMap((g, i) => (g.card ? [i] : [])));
    const now = performance.now();
    next.forEach((i) => { if (!prevFaceUpRef.current.has(i)) revealedAtRef.current.set(i, now); });
    revealedAtRef.current.forEach((_, i) => { if (!next.has(i)) revealedAtRef.current.delete(i); });
    prevFaceUpRef.current = next;
  }, [s.grid]);
  const [ghost, setGhost] = React.useState<GhostCard[]>([]);
  const [ghostElapsed, setGhostElapsed] = React.useState(0);

  // While SETTLING on a MATCH the real cards leave the table entirely — the
  // ghost copies are the only visible cards for the whole SETTLE_MATCH_MS.
  const matchSettling = s.phase === "SETTLING" && s.settleKind === "MATCH";
  const wrongSettling = s.phase === "SETTLING" && s.settleKind === "WRONG";
  // Layout effect: the real cards leave the table in the same commit that
  // matchSettling turns true, so the ghost copies must be measured and
  // mounted before the browser paints — otherwise there is one painted frame
  // of empty slots (the flash). A layout effect re-render lands pre-paint.
  React.useLayoutEffect(() => {
    if (!matchSettling) return;
    // matchedCards is always set while SETTLING on a MATCH; a joiner may never
    // see the two-card selection (throttled broadcasts), so lastPairRef can be
    // empty or stale. It is only a fallback.
    const idxs = matchGhostIndices(s.matchedCards, lastPairRef.current);
    const copies = idxs.flatMap<GhostCard>((i) => {
      const el = cellRefs.current[i];
      const card = gridRef.current[i]?.card;
      if (!el || !card) return [];
      const r = el.getBoundingClientRect();
      // A card still mid-flip continues from its current angle (no snap).
      const at = revealedAtRef.current.get(i);
      const fromRotate = umbrella && prevFaceUpRef.current.has(i) && at != null
        ? flipStartAngle(performance.now() - at)
        : null;
      return [{
        key: `settle-${i}-${r.top}-${r.left}`,
        ...(fromRotate != null ? { flip: true, fromRotate } : {}),
        card,
        rect: { top: r.top, left: r.left, width: r.width, height: r.height },
        // ON: a card revealed by this claim plays its full flip first.
        flip: umbrella && (!prevFaceUpRef.current.has(i) || fromRotate != null),
      }];
    });
    // A client arriving mid-settle starts at the host's point in the timeline.
    const elapsed = presentationElapsed(s.settleEndsAt, SETTLE_MATCH_MS, serverNow());
    // A late arrival skips the flip and joins the timeline face up.
    if (elapsed > 150) copies.forEach((c) => { c.flip = false; c.fromRotate = undefined; });
    // ON: a pair the player already flipped face up has nothing to reveal, so
    // skip the flip beat and start the treatment after the short read hold.
    const skip = umbrella && copies.length > 0 && copies.every((c) => !c.flip) && elapsed < DAILY_MATCH_REVEAL_MS ? DAILY_MATCH_REVEAL_MS - elapsed : 0;
    const elapsedShown = elapsed + skip;
    setGhostElapsed(elapsedShown);
    if (elapsed >= SETTLE_MATCH_MS) return;
    if (copies.length) setGhost(copies);
    // Land the chime with the ghost treatment, not with the reveal.
    const chimeIn = SETTLE_REVEAL_HOLD_MS + GREAT_MATCH_DELAY_MS - elapsedShown;
    if (chimeIn < 0) return;
    const chime = setTimeout(() => { playCorrect(); hapticSuccess(); }, chimeIn);
    soundTimersRef.current.push(chime);
    return () => clearTimeout(chime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchSettling]);

  // ---- wrong-claim settle ----------------------------------------------
  // The pair is exposed (and flipping up) the moment the claim resolves, so
  // the shared `.ww-wrong*` treatment on the real cards must wait out the
  // reveal and the read beat before it starts. Same broadcast trigger, so a
  // non-claiming client runs the same clock.
  const [wrongCards, setWrongCards] = React.useState<number[]>([]);
  // wrongBy as of the previous state. Updated by an effect declared AFTER the
  // wrong-settle effect, so that effect still reads the pre-claim sets.
  const prevWrongByRef = React.useRef<number[][]>(s.wrongBy);
  // Transient PENALTY chip state — held for the treatment window, then falls
  // back to the seat's live state.
  const [penaltySeat, setPenaltySeat] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!wrongSettling) {
      setWrongCards((prev) => (prev.length ? [] : prev));
      setPenaltySeat(null);
      return;
    }
    // The newly locked pair is authoritative; lastPairRef can be empty or
    // stale on a joiner that never saw the selection. It is only a fallback.
    const grown = wrongPairFromGrowth(prevWrongByRef.current, s.wrongBy);
    const idxs = grown ? grown.idxs : [...lastPairRef.current];
    const seat = s.claimBy ?? grown?.seat ?? lastClaimSeatRef.current;
    // Late client: skip what already happened, keep the rest on time.
    const rawElapsed = presentationElapsed(s.settleEndsAt, SETTLE_WRONG_MS, serverNow());
    // ON: both cards already face up — skip the flip beat, keep the read hold.
    const alreadyUp = umbrella && idxs.length === 2 && idxs.every((i) => prevFaceUpRef.current.has(i));
    const elapsed = alreadyUp && rawElapsed < DAILY_MATCH_REVEAL_MS ? DAILY_MATCH_REVEAL_MS : rawElapsed;
    const endIn = SETTLE_REVEAL_HOLD_MS + WRONG_ANIM_MS - elapsed;
    if (endIn <= 0) return;
    const startIn = SETTLE_REVEAL_HOLD_MS - elapsed;
    const start = setTimeout(() => {
      if (startIn >= 0) { playWrong(); hapticError(); }
      // Every player sees the wrong pair animate — no seat filter.
      setWrongCards(idxs);
      if (seat !== null) setPenaltySeat(seat);
    }, Math.max(0, startIn));
    const end = setTimeout(() => {
      setWrongCards([]);
      setPenaltySeat(null);
    }, endIn);
    return () => { clearTimeout(start); clearTimeout(end); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrongSettling]);
  React.useEffect(() => {
    prevWrongByRef.current = s.wrongBy;
  }, [s.wrongBy]);

  // Chips still key off the transient event stream; the card treatments no
  // longer do (they are state-driven above, so no client can miss one).
  const seenEventIdsRef = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    for (const e of events) {
      if (seenEventIdsRef.current.has(e.id)) continue;
      seenEventIdsRef.current.add(e.id);
    }
    // Bound the dedup set so it doesn't grow forever across a long session.
    if (seenEventIdsRef.current.size > 256) {
      const arr = Array.from(seenEventIdsRef.current);
      seenEventIdsRef.current = new Set(arr.slice(-128));
    }
  }, [events]);


  // Deal-in bookkeeping. A slot that newly becomes occupied gets a fresh
  // remount key (so the deal animation replays) and a stagger index: reading
  // order on the initial deal, 0/1 on a refill regardless of grid position.
  const dealRef = React.useRef<{ occ: boolean[]; matched: number[]; keys: number[]; idx: number[]; seq: number; dealt: number }>({
    occ: [], matched: [], keys: [], idx: [], seq: 0, dealt: 0,
  });
  const dealInfo = React.useMemo(() => {
    const st = dealRef.current;
    const occ = s.grid.map((sl) => sl.occupied);
    const newly: number[] = [];
    for (let i = 0; i < occ.length; i++) if (occ[i] && !st.occ[i]) newly.push(i);
    // Match settling deliberately keeps occupied=true while the flying copies
    // leave, so occupancy alone cannot detect the refill. When the matched
    // marks clear, those exact positions received the two replacement cards.
    if (st.matched.length > 0 && s.matchedCards.length === 0) {
      for (const slot of st.matched) {
        if (occ[slot] && !newly.includes(slot)) newly.push(slot);
      }
    }
    const initial = st.occ.length === 0 || st.occ.every((o) => !o) || newly.length > 2;
    newly.forEach((slot, n) => {
      st.seq += 1;
      st.keys[slot] = st.seq;
      st.idx[slot] = initial ? slot : n;
    });
    // Size of the latest batch, kept on the ref so a repeat run of this memo
    // (nothing new) still reports the batch the animation is playing.
    if (newly.length > 0) st.dealt = newly.length;
    st.occ = occ;
    st.matched = [...s.matchedCards];
    return { keys: [...st.keys], idx: [...st.idx], dealt: st.dealt, batch: st.seq };
  }, [s.grid, s.matchedCards]);

  // Deal sound for every batch of cards the deal-in animation plays: the
  // opening deal and each refill after a claim. Driven by the same detection
  // as the animation (dealInfo), not by the occupied count: a match keeps its
  // slots occupied while the flying copies leave, so a refill after a match
  // never raised the count and dealt in silence.
  const dealtCount = dealInfo.dealt;
  const openedRef = React.useRef(false);
  React.useEffect(() => {
    if (dealtCount <= 0) return;
    // Curtain up: on the opening deal, the start note plays now so it
    // (420 ms in) lands with the first card (DEAL_LAND_MS = 400).
    if (!openedRef.current && dealtCount > 2 && !isGameOver) {
      openedRef.current = true;
      playStart();
    }
    // Each new card touches the table DEAL_LAND_MS into its move, one
    // deal-in stagger after the one before (see playDeal).
    const t = setTimeout(() => playDeal(dealtCount, { stepMs: DEAL_STAGGER_MS }), DEAL_LAND_MS);
    soundTimersRef.current.push(t);
    return () => { clearTimeout(t); };
    // A new batch bumps dealInfo.batch; re-renders without one keep it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealInfo.batch]);


  // Wash elements keyed by grid index, so the resolve effect can address the
  // exact card that was selected second (DOM order != selection order).
  const washRefs = React.useRef<Record<number, HTMLDivElement | null>>({});

  // Optimistic selection: highlight the instant a card is touched, so the
  // animation runs for the whole selection hold rather than only
  // after the intent round-trips back as state.

  const [optimisticSel, setOptimisticSel] = React.useState<number[]>([]);
  // True once the authoritative state has echoed back at least one selection
  // for this claim. Until then an empty `s.selectedCards` means "host hasn't
  // caught up yet", not "selection cleared".
  const sawServerSelRef = React.useRef(false);
  React.useEffect(() => {
    if (!claimMode) {
      setOptimisticSel([]);
      sawServerSelRef.current = false;
    }
  }, [claimMode]);
  React.useEffect(() => {
    if (s.selectedCards.length > 0) {
      sawServerSelRef.current = true;
      return;
    }
    // While the claim is still in flight — or granted but not yet echoed by
    // the host — an empty authoritative list must not wipe the buffered pair.
    if (!claimPending && sawServerSelRef.current) setOptimisticSel([]);
  }, [s.selectedCards.length, claimPending]);


  // Pair locked before the host's grant arrived: the wash animation already
  // ran to completion, so the resolve effect must not wait for a second
  // animationend that will never fire.
  const preGrantPairRef = React.useRef<string | null>(null);

  // Grant landed: flush the buffered selections (in touch order) as real
  // intents, or replay a cancel that was pressed while in flight.
  React.useEffect(() => {
    if (!inClaimMode || mySeat === null) return;
    if (pendingClaim === null) return;
    setPendingClaim(null);
    setPendingCancelled(false);
    if (cancelPendingRef.current) {
      cancelPendingRef.current = false;
      onIntentRef.current({ type: "CANCEL_CLAIM", by: mySeat });
      return;
    }
    for (const idx of optimisticSel) {
      onIntentRef.current({ type: "PLAYER_SELECT_CARD", by: mySeat, idx });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inClaimMode, pendingClaim, mySeat]);



  // onIntent is not referentially stable (useCallback deps churn), so hold it
  // in a ref: the resolve effect must not tear down and restart on identity
  // changes, which would reset the fallback timer and re-bind the listener to
  // an animation that already finished.
  const onIntentRef = React.useRef(onIntent);
  onIntentRef.current = onIntent;

  // Auto-resolve match once two cards are selected during a claim.
  //
  // The wash starts animating at click time via optimisticSel, so the effect
  // keys off the *local* pair rather than waiting for the reducer round-trip.
  // Dispatch requires BOTH the animation having ended AND the authoritative
  // state carrying two selections — the reducer drops PLAYER_RESOLVE_MATCH
  // when selectedCards.length !== 2, which with a single-dispatch guard would
  // hang the claim forever.
  const localPair = optimisticSel.length === 2 ? optimisticSel : s.selectedCards;
  const localPairKey = localPair.length === 2 ? localPair.join(",") : "";
  const serverPairReady = s.selectedCards.length === 2;
  const serverReadyRef = React.useRef(serverPairReady);
  serverReadyRef.current = serverPairReady;
  // Set by the resolve effect; called again when the server catches up.
  const maybeResolveRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    if (!inClaimMode || !localPairKey || mySeat === null) {
      maybeResolveRef.current = null;
      return;
    }

    const secondIdx = Number(localPairKey.split(",")[1]);
    let done = false;
    // A pair locked while the arbiter was still deciding has already finished
    // its wash animation, so treat it as ended and resolve as soon as the
    // host's selections land — no extra wait.
    let animEnded = preGrantPairRef.current === localPairKey;

    let via: "animationend" | "timer" = "animationend";
    let target: HTMLDivElement | null = null;
    let raf = 0;

    // ON: the second card must finish its full flip (plus a short read beat)
    // before the match resolves, so the reveal never snaps face up.
    const minAt = Date.now() + (umbrella && !prefersReducedMotion() ? CARD_FLIP_MS + 100 : 0);
    let waitT: ReturnType<typeof setTimeout> | null = null;
    const tryFire = () => {
      if (done || !animEnded || !serverReadyRef.current) return;
      const wait = minAt - Date.now();
      if (wait > 0) {
        if (!waitT) waitT = setTimeout(() => { waitT = null; tryFire(); }, wait);
        return;
      }
      done = true;
      maybeResolveRef.current = null;
      if (import.meta.env.DEV) {
        console.log(`[resolve] PLAYER_RESOLVE_MATCH via ${via} (card ${secondIdx})`);
      }
      onIntentRef.current({ type: "PLAYER_RESOLVE_MATCH", by: mySeat });
    };
    maybeResolveRef.current = tryFire;

    const onEnd = () => {
      animEnded = true;
      tryFire();
    };

    // Fallback: started once per pair, never reset by re-renders (deps are
    // stable for the life of the pair). If the server never registered both
    // selections there is nothing to resolve, so cancel the claim instead of
    // dispatching into a no-op.
    const t = setTimeout(() => {
      if (done) return;
      if (!serverReadyRef.current) {
        done = true;
        maybeResolveRef.current = null;
        if (import.meta.env.DEV) {
          console.log("[resolve] CANCEL_CLAIM — server never reached 2 selections");
        }
        onIntentRef.current({ type: "CANCEL_CLAIM", by: mySeat });
        return;
      }
      animEnded = true;
      via = "timer";
      tryFire();
    }, animEnded ? 2000 : 700);

    // The wash for the second card may not be mounted on this render pass;
    // poll on animation frames until it appears (the timer is the backstop).
    const attach = () => {
      if (done) return;
      const el = washRefs.current[secondIdx];
      if (el) {
        target = el;
        el.addEventListener("animationend", onEnd);
        return;
      }
      raf = requestAnimationFrame(attach);
    };
    attach();

    return () => {
      clearTimeout(t);
      if (waitT) clearTimeout(waitT);
      cancelAnimationFrame(raf);
      target?.removeEventListener("animationend", onEnd);
      maybeResolveRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inClaimMode, localPairKey, mySeat]);

  // Server caught up after the animation already ended.
  React.useEffect(() => {
    if (serverPairReady) maybeResolveRef.current?.();
  }, [serverPairReady]);


  // Only a host-phone game ends when its host leaves.
  const hostEndsGame = isHost && !tableServer;

  // ---- joiner tap acknowledgment ----------------------------------------
  // Pressed/opening treatment the instant a joiner touches a card, before the
  // host's flip arrives. The face is never revealed locally.
  const [tapAck, setTapAck] = React.useState<TapAck | null>(null);
  const noteTapAck = (i: number) => {
    if ((isHost && !tableServer) || soloMode || claimMode || !isMyTurnToFlip) return;
    if (!s.grid[i]?.occupied) return;
    setTapAck({ idx: i, at: Date.now() });
  };
  React.useEffect(() => {
    if (!tapAck) return;
    if (shouldClearTapAck(tapAck, s, mySeat, Date.now(), JOINER_TAP_ACK_TIMEOUT_MS)) {
      setTapAck(null);
      return;
    }
    const t = setTimeout(() => setTapAck(null), Math.max(0, tapAck.at + JOINER_TAP_ACK_TIMEOUT_MS - Date.now()));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tapAck, s.phase, s.flipper, s.peekingCard, mySeat]);

  // ---- timing samples (sampled games only; no personal data) ------------
  React.useEffect(() => { setTimingClock(serverNow); }, []);
  React.useEffect(() => {
    if (soloMode || !s.gameId) return;
    beginTimingGame(s.gameId, isHost ? "host" : "joiner");
  }, [s.gameId, isHost, soloMode]);
  React.useEffect(() => { if (s.phase === "GAME_OVER") flushTiming(); }, [s.phase]);
  // Another player's claim reaching this screen (claim timing, plan step 1).
  React.useEffect(() => {
    if (soloMode || s.claimBy === null || s.claimBy === mySeat) return;
    const seat = s.claimBy;
    const raf = requestAnimationFrame(() => noteClaimSeen(seat, serverNow()));
    return () => cancelAnimationFrame(raf);
  }, [s.claimBy, mySeat, soloMode]);

  const handleCardClick = (i: number) => {
    if (mySeat === null) return;
    if (modalOpen) return;
    if (claimMode) {
      hapticTap();
      setOptimisticSel((prev) => {
        if (prev.includes(i)) playDeselect();
        else if (prev.length < 2) playSelect();
        const next = prev.includes(i)
          ? prev.filter((x) => x !== i)
          : prev.length >= 2 ? prev : [...prev, i];
        // Remember a pair completed before the grant so the resolve effect
        // does not wait on an animation that has already ended.
        if (!inClaimMode) {
          preGrantPairRef.current = next.length === 2 ? next.join(",") : null;
        }
        return next;
      });
      // Before the host's grant there is no claim to select into: buffer and
      // flush on grant, so the host is never asked to apply an unclaimed
      // selection.
      if (inClaimMode) onIntent({ type: "PLAYER_SELECT_CARD", by: mySeat, idx: i });
      return;
    }


    if (isMyTurnToFlip) {
      const slot = s.grid[i];
      if (!slot.occupied) return;
      hapticTap();
      if (isHost) recordHostTap(serverNow());
      onIntent({ type: "FLIP_START", by: mySeat, idx: i, token: Date.now() });
    }
  };

  // -------- Compose self surfaces --------

  // Score row banner selection. Precedence: cancel-during-claim > penalty >
  // too-slow > your-flip > none.
  let banner: BannerKind = null;
  // Count the buffered pair while the arbiter is still deciding: the host has
  // no selections for us yet, but the player has visibly locked cards.
  const mySelCount = Math.max(optimisticSel.length, s.selectedCards.length);
  const canCancelClaim = claimMode && mySelCount < 2;

  if (canCancelClaim) banner = "CANCEL";
  else if (claimErrAt !== null) banner = "CLAIM_ERROR";
  else if (claimLateAt !== null) banner = "CLAIM_LATE";
  else if (claimWaitAt !== null) banner = "CLAIM_WAIT";
  else if (tooSlowAt !== null) banner = "TOO_SLOW";
  else if (isMyTurnToFlip) banner = "YOUR_FLIP";

  // Animate banner enter/exit. Keep the last banner mounted briefly after it
  // disappears so the exit transition can play.
  const [exitingBanner, setExitingBanner] = React.useState<BannerKind>(null);
  React.useEffect(() => {
    if (banner) {
      setExitingBanner(null);
      return;
    }
    if (!exitingBanner) return;
    const t = setTimeout(() => setExitingBanner(null), 200);
    return () => clearTimeout(t);
  }, [banner, exitingBanner]);
  const activeBanner = banner || exitingBanner;
  const bannerExiting = banner === null && exitingBanner !== null;

  // Button state.
  let buttonKind: ButtonKind = "DISABLED";
  let buttonOnClick: (() => void) | undefined;
  let buttonLabel: string | undefined;
  if (claimMode) {
    // Whether the second touch has locked in (button becomes a passive label).
    buttonKind = "SELECT_MATCH";
    if (mySelCount >= 2) {
      buttonOnClick = undefined;
    }
  } else if (isMyTurnToRoll) {
    buttonKind = "YOUR_ROLL";
    buttonOnClick = () => onIntent({ type: "REQUEST_ROLL" });
    buttonLabel = s.roundNum === 1 ? "Play!" : "Your Roll!";
  } else if (canClaim && s.phase !== "GAME_OVER") {
    buttonKind = "WHOOP";
    buttonOnClick = async () => {
      if (mySeat === null || claimBusy || modalOpen) return;
      unlockAudio();
      if (soloMode) {
        // No arbiter in solo — enter claim mode directly. Unchanged: solo has
        // no optimistic layer because it has no round trip to hide.
        onIntent({ type: "PLAYER_ENTER_CLAIM", by: mySeat });
        return;
      }
      const window_ = s.claimWindow;
      setClaimBusy(true);
      // Optimistic entry: claim mode opens now, selections are buffered.
      setPendingClaim(window_);
      setPendingCancelled(false);
      cancelPendingRef.current = false;
      preGrantPairRef.current = null;
      let result: Awaited<ReturnType<typeof callClaimLock>>;
      if (!soloMode) noteClaimTap(mySeat, serverNow());
      try {
        result = claim
          ? await claim(window_)
          : await callClaimLock({
              room_id: roomId,
              game_id: s.gameId,
              claim_window: window_,
              player_seat: mySeat,
              visitor_id: browserId,
              player_key: playerKey,
            });
      } catch (error) {
        result = { outcome: "unknown", won: false, winner_seat: null, claim_window: window_, error };
      } finally {
        // Always released, so a failed or slow call can never lock WHOOP.
        setClaimBusy(false);
        if (!soloMode) noteClaimVerdict(serverNow());
      }
      // Tri-state. ONLY an explicit arbiter verdict naming another seat is a
      // loss. A transport failure is "unknown": we keep our optimistic claim
      // open and let the host's state decide, because the insert may well have
      // landed. If it did not, the host's abandoned-claim expiry reopens
      // claiming for everyone and the round continues untouched.
      const pull = () => {
        setPendingClaim(null);
        setPendingCancelled(false);
        cancelPendingRef.current = false;
        setOptimisticSel([]);
        preGrantPairRef.current = null;
      };
      if (result.outcome === "won") {
        // Claim mode stays open; the host's claim_grant flushes the buffer.
      } else if (result.outcome === "unknown") {
        console.warn("[whoop] claim outcome unknown — waiting on the host", result.error);
        setClaimWaitAt(Date.now());
      } else {
        pull();
        setTooSlowAt(Date.now());
      }


    };
  }


  // Derive a descriptive label for the muted disabled state so players can
  // tell waiting, rolling, and another player's claim apart from a broken UI.
  if (buttonKind === "DISABLED") {
    if (outOfCalls && (s.phase === "FLIPPING" || s.phase === "CLAIM_WINDOW")) {
      buttonLabel = "NO CALLS LEFT";
    } else if (claimBusy) {
      buttonLabel = "LOCKING…";
    } else if (mySeat !== null && s.claimBy !== null && s.claimBy !== mySeat) {
      buttonLabel = "CLAIMING…";
    } else if (s.rolling) {
      buttonLabel = "ROLLING…";
    } else {
      buttonLabel = "WAIT";
    }
  }

  // AWAITING_ROLL / ROLLING presentation gate — the WHOOP button is dimmed
  // and taps are physically blocked from the moment the round enters
  // AWAITING_ROLL through the end of ROLLING, so a player mashing during a
  // roll can never fire a claim or earn a wrong-claim penalty. The roller's
  // YOUR_ROLL button is preserved (they need to tap to roll).
  const isRolling = s.rolling;
  // Solo difficulty picker: only on a fresh board, before the player's first
  // roll, so a level can never change mid-game.
  const showLevelPicker =
    soloMode && !!onSoloLevel && !!soloLevel &&
    isMyTurnToRoll && s.roundNum === 1 && !heroActive &&
    s.scores.every((v) => v === 0);
  const dimForRoll = (s.phase === "AWAITING_ROLL" || isRolling) && !isMyTurnToRoll;
  if (dimForRoll) {
    buttonKind = "WHOOP";
    buttonOnClick = undefined;
    buttonLabel = undefined;
  }


  const chips = deriveChips(s, mySeat, events, penaltySeat);
  const callerName = s.claimBy === null
    ? null
    : (s.claimBy === mySeat
      ? "YOU"
      : (s.seatMap.find((entry) => entry.seat === s.claimBy)?.display_name ?? "PLAYER"));
  // `phase` and `claimBy` are both part of PublicState, so the authoritative
  // interval is identical on claimant, host, and every observing client. The
  // claimant also sees it immediately during the optimistic arbiter wait; all
  // other seats begin together when the host broadcasts the grant. It ends on
  // the resolve/cancel broadcast, or immediately if the pending claim is pulled.
  // Solo WHOOP enters CLAIM_RESOLVING directly with its chosen pair, so that
  // existing active-claim phase belongs to the same presentation interval.
  const activeClaimPulse =
    ((s.phase === "CLAIM_SELECTING" || s.phase === "CLAIM_RESOLVING") &&
      s.claimBy !== null) ||
    claimPending;

  // Dropped-frame sampling during the board pulse and the die roll.
  React.useEffect(() => (activeClaimPulse ? watchFrames("pulse") : undefined), [activeClaimPulse]);
  React.useEffect(() => (heroActive ? watchFrames("roll") : undefined), [heroActive]);

  const myScore = mySeat !== null ? (s.scores[mySeat] ?? 0) : 0;
  const rule = s.rule[0] ?? "SHAPE";




  const header = (
    <Header
      round={s.roundNum}
      deckCount={s.deckCount}
      umbrella={umbrella}
      solo={soloMode}
      onLeave={() => setShowLeave(true)}
      onSettings={() => setShowSettings(true)}
    />
  );
  const opponentRow = <OpponentRow chips={chips} />;

  // Viewport height drives both the desktop card-size estimate and the
  // compact layout for short mobile viewports.
  const readViewportH = () =>
    Math.min(900, typeof window === "undefined" ? 0 : Math.max(0, window.innerHeight));
  const [rootH, setRootH] = React.useState(readViewportH);
  // Compact mode: short mobile viewports get a slimmer bottom bar, tighter
  // gaps and smaller minimum cards so the board fits without scrolling.
  const compact = mobile && rootH > 0 && rootH < 620;
  const bottomBarH = CLASSIC_ACTION_ROW_HEIGHT;

  const bottomRow = (
    <div style={{ display: "flex", flexDirection: "row", gap: 8, height: bottomBarH, flex: "none" }}>
      <DieBox rule={rule} heroActive={heroActive} waiting={s.phase === "AWAITING_ROLL" && !heroActive && !s.rolling} homeRef={homeRef} />
      {/* Wrap the WHOOP button so AWAITING_ROLL/ROLLING dims it to 40% and
          physically blocks taps. pointerEvents:none guarantees no tap ever
          reaches the onClick — belt-and-braces on top of the cleared
          handler above. */}
      <div style={{
        flex: "1 1 0", display: "flex", minWidth: 0, alignSelf: "stretch",
        opacity: dimForRoll ? 0.4 : 1,
        pointerEvents: dimForRoll ? "none" : "auto",
        transition: "opacity 250ms ease",
      }}>
        <ActionButton
          kind={buttonKind}
          disabled={dimForRoll || buttonKind === "DISABLED" || (!buttonOnClick && buttonKind !== "SELECT_MATCH")}
          onClick={dimForRoll ? undefined : buttonOnClick}
          label={buttonLabel}
        />
      </div>
    </div>
  );

  // Measured card sizing: compute per-card dimensions from the card area's
  // content box so 9 cards always fit both axes with padding + gaps.
  const cardAreaRef = React.useRef<HTMLDivElement | null>(null);
  const [box, setBox] = React.useState<{ w: number; h: number }>({ w: 0, h: 0 });
  React.useEffect(() => {
    const el = cardAreaRef.current;
    if (!el) return;
    const applyBox = (w: number, h: number) => {
      setBox((prev) => {
        if (Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5) return prev;
        return { w, h };
      });
    };
    // Initial measure: read layout once for first paint.
    const cs = getComputedStyle(el);
    const pl = parseFloat(cs.paddingLeft) || 0;
    const pr = parseFloat(cs.paddingRight) || 0;
    const pt = parseFloat(cs.paddingTop) || 0;
    const pb = parseFloat(cs.paddingBottom) || 0;
    const rect = el.getBoundingClientRect();
    applyBox(rect.width - pl - pr, rect.height - pt - pb);
    // Subsequent updates come from contentRect (already excludes padding).
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        applyBox(cr.width, cr.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure the player panel and the root so the card area can size cards
  // against the column's genuinely free vertical space.
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const [panelH, setPanelH] = React.useState(0);
  // Available vertical space: on mobile the flexed card area is measured
  // directly (box.h); the viewport-based estimate below is the desktop path
  // and the mobile first-paint fallback.
  React.useEffect(() => {
    const pe = panelRef.current;
    const ro = new ResizeObserver(() => {
      if (pe) setPanelH((prev) => {
        const h = pe.getBoundingClientRect().height;
        return Math.abs(prev - h) < 0.5 ? prev : h;
      });
    });
    if (pe) ro.observe(pe);
    if (pe) setPanelH(pe.getBoundingClientRect().height);
    const onResize = () => setRootH((prev) => {
      const h = readViewportH();
      return Math.abs(prev - h) < 0.5 ? prev : h;
    });
    onResize();
    window.addEventListener("resize", onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);


  // Card sizing from the measured content box. 3 columns always; rows follow
  // the host's chosen grid size (6 → 2 rows, 9 → 3 rows).
  const GAP = compact ? 6 : 8;
  const RATIO = 1.4; // design card ratio 146.07 / 104.33
  const MIN_CARD_W = compact ? 52 : 64;

  const COLS = 3;
  const ROWS = Math.max(1, Math.ceil(s.grid.length / COLS));
  const availW = Math.max(0, box.w);
  // Free vertical space for the card area. On mobile the card area flexes
  // independently of the grid, so its measured content height (box.h) is the
  // truth — use it. Desktop still hugs content, so it keeps the viewport
  // estimate: viewport height minus the wrapper/root/inner top paddings, the
  // 44px top bar, the player panel, the bottom bar, the column gaps, and the
  // card area's own vertical padding.
  // The banner is an overlay on the player panel, so it needs no reserved height.
  const topReserve = mobile ? MOBILE_SHELL_PAD : 8 + 8 + 8; // mobile root top; desktop wrapper top + root top + inner top
  const bottomReserve = mobile ? MOBILE_SHELL_PAD : 8 + 8;   // mobile root bottom matches side/top; desktop wrapper + root bottom
  const columnGaps = 24;              // three 8px inner-column gaps
  const areaVPad = compact ? 20 : 32; // card area vertical padding

  const estimatedH = Math.max(
    0,
    rootH - topReserve - bottomReserve - 44 - panelH - bottomBarH - columnGaps - areaVPad,
  );
  const availH = mobile && box.h > 0 ? box.h : estimatedH;
  const byWidth = (availW - (COLS - 1) * GAP) / COLS;
  const maxCardH = (availH - (ROWS - 1) * GAP) / ROWS;
  const byHeight = maxCardH / RATIO;
  const rawCardW = Math.min(byWidth, byHeight);
  const cardW = Math.floor(Math.max(MIN_CARD_W, isFinite(rawCardW) && rawCardW > 0 ? rawCardW : MIN_CARD_W));

  // Floor (not round) so rounding can never push the grid past availH.
  const cardH = Math.floor(cardW * RATIO);
  const gridHeightNeeded = cardH * ROWS + GAP * (ROWS - 1);
  const needsScroll = gridHeightNeeded > availH + 0.5;

  return (
    <div ref={rootRef} style={{
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      padding: mobile
        ? `${MOBILE_SHELL_PAD}px ${MOBILE_SHELL_PAD}px calc(${MOBILE_SHELL_PAD}px + env(safe-area-inset-bottom)) ${MOBILE_SHELL_PAD}px`
        : 8,
      height: "100%",
      minHeight: mobile ? "var(--ww-vh)" : undefined,
      maxHeight: mobile ? undefined : "100%",
      width: "100%",
      boxSizing: "border-box",
      // ON: the page background is the true background — no solid panel.
      background: umbrella ? "transparent" : PANEL, overflow: "hidden", position: "relative",
    }}>
      {/* Page-level panel wash over the persistent intro still. z-index:-1
          keeps it above the frozen Lottie background and below the game
          column; the wrapper itself stays transparent when ON. */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: -1,
          pointerEvents: "none",
          background: PANEL,
          opacity: bgOverlayVisible ? 1 : 0,
          transition: prefersReducedMotion() ? "none" : "opacity 1200ms cubic-bezier(0.22, 0.61, 0.36, 1)",
        }}
      />
      {idleHint && !showLevelPicker ? (
        <div
          role="status"
          data-testid="idle-hint"
          style={{
            position: "fixed", left: "50%", top: "50%",
            transform: "translate(-50%, -50%)", zIndex: 60, pointerEvents: "none",
            background: COLORS.blue, color: COLORS.onBlue, fontFamily: FONT_FAMILY,
            fontSize: 18, fontWeight: 700, padding: "14px 22px", borderRadius: 999,
            border: `2px solid ${COLORS.ink}`,
            boxShadow: "0 6px 20px rgba(0,0,0,0.3)", whiteSpace: "nowrap",
            animation: prefersReducedMotion() ? undefined : "ww-idle-hint-in 250ms ease-out both, ww-idle-hint-pulse 1600ms ease-in-out 250ms infinite",
          }}
        >
          <style>{"@keyframes ww-idle-hint-in{from{opacity:0;transform:translate(-50%,-50%) scale(.9)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}@keyframes ww-idle-hint-pulse{0%,100%{transform:translate(-50%,-50%) scale(1)}50%{transform:translate(-50%,-50%) scale(1.05)}}"}</style>
          {idleHint === "roll" ? "Your turn to roll!" : "Tap a card to flip!"}
        </div>
      ) : null}
      <style>{HEADER_FOCUS_CSS}</style>

      <RollOverlayPortal
        isRolling={isRolling}
        activeCommit={activeCommit}
        heroRects={heroRects}
        onComplete={() => { setActiveCommit(null); setHeroRects(null); }}
      />
      {presenceStatus !== undefined && presenceStatus !== "connected" && (
        <ReconnectingOverlay />
      )}
      <div style={{
        display: "flex", flexDirection: "column", gap: 8,
        width: "100%", height: mobile ? "100%" : "auto", maxHeight: "100%",
        paddingTop: mobile ? 0 : 8, boxSizing: "border-box",
      }}>
      {header}
      <div ref={panelRef} style={{ position: "relative", flex: "none" }}>
        {opponentRow}
        {callerName && <CallerSignal name={callerName} />}
        {activeBanner && (
          <div className="ww-score-banner-motion" style={{
            position: "absolute", inset: 0, zIndex: 10,
            pointerEvents: "none",
            display: "flex", alignItems: "center", justifyContent: "center",
            opacity: bannerExiting ? 0 : 1,
            transform: bannerExiting ? "translateY(-6px)" : "translateY(0)",
            transition: "opacity 200ms ease, transform 200ms ease",
          }}>
            <ScoreRow
              banner={activeBanner}
              onCancel={
                canCancelClaim && mySeat !== null
                  ? () => {
                      if (claimPending) {
                        // Nothing has been sent to the host yet: drop the
                        // buffered claim locally and replay the cancel if the
                        // grant still lands.
                        cancelPendingRef.current = true;
                        setPendingCancelled(true);

                        setOptimisticSel([]);
                        preGrantPairRef.current = null;
                        return;
                      }
                      onIntent({ type: "CANCEL_CLAIM", by: mySeat });
                    }
                  : undefined
              }

            />
          </div>
        )}
      </div>

      {/* Card area — the only flexing child. Measured card sizing. */}
      <div
        ref={cardAreaRef}
        style={{
          position: "relative", background: PANEL, border: BORDER_HEAVY,
          borderRadius: R_BOX,
          padding: compact ? 10 : 16,
          boxSizing: "border-box", flex: mobile ? "1 1 auto" : "0 0 auto",
          ...(mobile ? { minHeight: 0 } : {}),
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "flex-start", gap: 8,
        overflowY: needsScroll ? "auto" : "hidden",
        overflowX: "hidden",
        opacity: 1,
        pointerEvents: isRolling ? "none" : "auto",
        transition: "opacity 250ms ease",
      }}
    >
      {showLevelPicker && soloLevel && onSoloLevel ? (
        <SoloLevelPicker level={soloLevel} onPick={onSoloLevel} mobile={mobile} />
      ) : null}
      <div style={{
          display: "grid",
          gridTemplateColumns: `repeat(${COLS}, ${cardW}px)`,
          gridTemplateRows: `repeat(${ROWS}, ${cardH}px)`,
          gap: GAP,
          margin: "auto",
          position: "relative",
        }}>
          {s.grid.map((slot, i) => {
            // During a MATCH settle the matched pair has left the table: no
            // card, no green treatment — the panel shows through and the
            // flying copy carries the whole animation.
            const leaving = matchSettling && s.matchedCards.includes(i);
            if (!slot.occupied || leaving) {
              return (
                <div key={`empty-${i}`}
                  ref={(el) => { cellRefs.current[i] = el; }}
                  style={{
                    width: cardW, height: cardH,
                    border: leaving ? "none" : `2px dashed rgba(35,31,32,0.13)`,
                    borderRadius: R_CARD, boxSizing: "border-box",
                  }} />
              );
            }
            const faceUp = slot.card !== null;
            const cardForRender: Card =
              slot.card ??
              ({ id: `hidden-${i}`, shape: "circle", number: 1, color: "red", svgPath: "" } as Card);
            const selected =
              s.selectedCards.includes(i) || optimisticSel.includes(i);
            // Every occupied card shares the same class and animation-start
            // commit: no delay, stagger, or per-card phase offset. Lock and
            // unavailable treatments remain layered above this shared pulse.
            // The pulse ends the moment the second card is picked.
            const pickedCount = new Set([...s.selectedCards, ...optimisticSel]).size;
            const pulsing = activeClaimPulse && pickedCount < 2;
            return (
              <div key={i}
                ref={(el) => { cellRefs.current[i] = el; }}
                style={{
                  width: cardW, height: cardH,
                  borderRadius: R_CARD,
                }}>

                <GameCard
                  card={cardForRender}
                  slot={i}
                  faceUp={faceUp}
                  interactive={cardsInteractive}
                  onClick={cardsInteractive ? () => handleCardClick(i) : undefined}
                  onPressStart={cardsInteractive ? () => noteTapAck(i) : undefined}
                  opening={tapAck?.idx === i}
                  highlighted={selected && pickedCount < 2}
                  pulsing={pulsing}
                  shadow
                  wrong={wrongCards.includes(i)}
                  // Locked to me only: face up and live for everyone else.
                  // The pending-board and claimant-specific dimming remains
                  // above the shared pulse, which continues underneath it.
                  unavailable={
                    (boardLocked || lockedForMe.has(i)) && !wrongCards.includes(i)
                  }

                  shaking={false}
                  fill
                  dealKey={dealInfo.keys[i]}
                  dealIndex={dealInfo.idx[i]}
                  washRef={(el) => { washRefs.current[i] = el; }}

                />
              </div>
            );
          })}
        </div>


        {s.phase === "GAME_OVER" && (
          <ClassicResultScreen
            entries={chips
              .map((c, seat) => ({ seat, name: c.name, score: s.scores[seat] ?? 0 }))
              .filter((e) => chips[e.seat].kind !== "EMPTY")}
            target={TARGET_SCORE}
            canRematch={canRematchProp ?? (soloMode === true || isHost)}
            onPlayAgain={() => onIntent({ type: "NEW_GAME" })}
            onInvite={soloMode ? undefined : onInvite}
            onDone={onLeave}
            mobile={mobile}
            mySeat={mySeat}
            askToSave={soloMode === true}
          />
        )}

        {import.meta.env.DEV && (
          <div
            style={{
              position: "absolute",
              top: 4,
              left: 4,
              zIndex: 1000,
              background: "rgba(35,31,32,0.88)",
              color: "#F8F2E9",
              fontFamily: FONT_FAMILY,
              fontSize: 11,
              lineHeight: "14px",
              padding: "6px 8px",
              borderRadius: 4,
              maxWidth: 280,
              pointerEvents: "none",
              whiteSpace: "pre-wrap",
            }}
            aria-hidden="true"
          >
            {`contentRect: ${Math.round(box.w)}×${Math.round(box.h)}\ncard: ${cardW}×${cardH.toFixed(1)}\nbyWidth: ${byWidth.toFixed(1)}\nbyHeight: ${byHeight.toFixed(1)}\nminW: ${MIN_CARD_W} | scroll: ${needsScroll}\nseatCount: ${s.seatCount} | connected: ${s.seatMap.length - s.disconnectedSeats.length}/${s.seatMap.length}\nflipper: ${s.flipper ?? "-"} | roller: ${s.roller ?? "-"}\nlens scores:${s.scores.length} wrongBy:${s.wrongBy.length} disc:${s.disconnectedSeats.length}\nscores:[${s.scores.join(",")}]`}
          </div>
        )}

        <DebugControls deckCount={s.deckCount} isHost={isHost && !tableServer} onIntent={onIntent} />

        <PresenceDebugOverlay
          mySeat={mySeat}
          visitorId={visitorId}
          seatMap={s.seatMap}
          reducerDisconnectedSeats={s.disconnectedSeats}
          presenceVisitorIds={presenceVisitorIds}
          heartbeatStale={heartbeatStale}
          awaySkip={awaySkip}
          hostDisconnectedSeats={hostDisconnectedSeats}
        />
      </div>
      {bottomRow}
      </div>

      {/* Correct-claim reward. The Daily's own layer: fixed, direct child of
          the play root, above the grid but below modals. It owns the whole
          reveal → hold → ghost timeline. */}
      {ghost.length > 0 && (
        // Multiplayer cards are already face up. Keep the 500ms reveal beat as
        // a hold instead of flipping the visible pair down and back up.
        <DailyMatchGhost
          pair={ghost}
          startFaceUp
          shadow
          elapsedMs={ghostElapsed}
          onDone={() => setGhost([])}
        />
      )}



      {showSettings && (
        <SettingsSheet
          product="classic"
          onClose={() => setShowSettings(false)}
          // In-game How to Play MUST stay in the game: this hands the sheet an
          // in-app handler so it never falls back to the /about link, which
          // would walk a seated player off their table to the Daily.
          onHowTo={() => {
            setShowSettings(false);
            setShowHowTo(true);
          }}
        />
      )}
      {/* Seated player: this is the ONLY caller that passes mode="in-game", so
          the demo knows by construction that the player has a table to go back
          to. Every exit closes the overlay; the seat is never touched. */}
      {showHowTo && (
        <React.Suspense fallback={null}>
          <ClassicDemo
            mode="in-game"
            onStart={() => setShowHowTo(false)}
            onClose={() => setShowHowTo(false)}
          />
        </React.Suspense>
      )}

      {showLeave && (
        <ModalShell titleId="mp-leave-title" unified={umbrella} onCancel={() => setShowLeave(false)}>
          <h2 id="mp-leave-title" style={{ margin: 0, color: INK, ...textStyle("title") }}>
            {hostEndsGame ? "End the game?" : "Leave the table?"}
          </h2>
          <p style={{ margin: 0, fontFamily: FONT_FAMILY, fontSize: 15, lineHeight: 1.4, color: INK }}>
            {hostEndsGame
              ? "Leaving now ends the game for everyone. All players will be returned to the lobby and the game cannot be resumed."
              : "Your seat and score stay visible to the table with your turns auto-skipped — you won't be removed."}
          </p>
          {umbrella ? (
            <div style={{ display: "flex", gap: SPACE[5] }}>
              <button
                type="button"
                onClick={() => setShowLeave(false)}
                autoFocus
                style={{ ...buttonStyle("secondary", "lg"), flexGrow: 1, flexBasis: 0, height: CONTROL_H.lg + SPACE[2], padding: 0 }}
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={() => { setShowLeave(false); onLeave(); }}
                style={{ ...buttonStyle("dangerConfirm", "lg"), fontStyle: "italic", flexGrow: 1, flexBasis: 0, height: CONTROL_H.lg + SPACE[2], padding: 0 }}
              >
                {hostEndsGame && !soloMode ? "End Game" : "Leave"}
              </button>
            </div>
          ) : (
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
            <button
              type="button"
              onClick={() => setShowLeave(false)}
              autoFocus
              style={{
                all: "unset", cursor: "pointer",
                ...buttonStyle(umbrella ? "secondary" : "quiet", "md"),
                padding: "8px 16px", borderRadius: R_BOX,
              }}
            >
              {umbrella ? "Keep Playing" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => { setShowLeave(false); onLeave(); }}
              style={{
                all: "unset", cursor: "pointer",
                ...buttonStyle("dangerConfirm", "md"),
                padding: "8px 16px", borderRadius: R_BOX,
                ...textStyle("control"),
              }}
            >
              {hostEndsGame ? "End Game" : "Leave"}
            </button>
          </div>
          )}
        </ModalShell>
      )}
    </div>
  );
};


export default MultiplayerGameView;
