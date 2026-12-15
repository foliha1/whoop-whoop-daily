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
import { animate, motion } from "motion/react";
import SettingsSheet from "@/components/SettingsSheet";
// Lazy: ClassicDemo shows this file's real board pieces, so a static import
// here would be a cycle.
const ClassicDemo = React.lazy(() => import("@/components/ClassicDemo"));

import { MOBILE_SHELL_PAD } from "@/lib/layout";
import GameCard from "@/components/GameCard";
import ClassicResultScreen from "@/components/ClassicResultScreen";
import { COLORS, CONTROL_H, FONT_FAMILY, SPACE, textStyle, buttonStyle, applySelectionPulseVars } from "@/lib/tokens";
import type { PublicState } from "@/lib/publicState";
import type { IntentAction, RollCommitPayload, TransientEvent } from "@/lib/multiplayer";
import { ROLL_HERO_MS } from "@/lib/multiplayer";
import { CARD_FLIP_MS, SOLO_DEAL_OVERLAP_MS, UI_EXIT_MS, DEAL_LAND_MS, DEAL_MOVE_MS, DEAL_STAGGER_MS, DIE_SETTLE_MS, MUSIC_LOBBY_OUT_MS, MUSIC_PLAY_IN_MS, MUSIC_PLAY_FADE_MS, MUSIC_PLAY_OUT_MS, MUSIC_RESULTS_IN_MS, MUSIC_RESULTS_FADE_MS } from "@/lib/animationTiming";
import { flipStartAngle } from "@/lib/flipStartAngle";
import { GREAT_MATCH_DELAY_MS, WRONG_ANIM_MS, SETTLE_REVEAL_HOLD_MS, DAILY_MATCH_REVEAL_MS, applyAnimationTimingVars, CLAIM_ABANDON_MS, JOINER_TAP_ACK_TIMEOUT_MS } from "@/lib/animationTiming";
import { claimWindowLive, presentationElapsed, shouldClearTapAck, type TapAck } from "@/lib/classicResponsiveness";
import { beginTimingGame, flushTiming, noteClaimSeen, noteClaimTap, noteClaimVerdict, recordHostTap, setTimingClock, watchFrames } from "@/lib/classicTiming";
import { SETTLE_MATCH_MS, SETTLE_WRONG_MS } from "@/hooks/useGameState";
import DailyMatchGhost, { type GhostCard, MATCH_FLY_LAND_MS, MATCH_FLY_STAGGER_MS } from "@/components/DailyMatchGhost";
import { expectScoreLanding, landScore, scoreChipSelector } from "@/lib/scoreFlight";
import { serverNow } from "@/hooks/useServerClock";
import { TARGET_SCORE, MAX_WRONG_CLAIMS_PER_ROUND } from "@/hooks/useGameState";

import { TUMBLE_MS } from "@/components/RollHeroOverlay";
import { CLASSIC_ACTION_ROW_HEIGHT } from "@/lib/layout";
import type { Card } from "@/cardData";
import { callClaimLock, type ClaimLockResult } from "@/lib/claimLock";
import { playConfirm, playFlip, playDiceRoll, playWhoopCall, playCorrect, playWrong, playDeal, playSelect, playDeselect, playDieLand, playFinale, playStart, playWin, playLose, unlockAudio, startTheme, stopTheme, CLASSIC_THEME_FILE, GAMEPLAY_THEME_FILE } from "@/lib/sounds";
import { hapticTap, hapticImpact, hapticSuccess, hapticError } from "@/lib/haptics";
import { useUmbrella } from "@/lib/launch";
import { screenMusic } from "@/lib/screenMusic";
import { setSpookGhostPaused } from "@/components/SpookGhost";
import { useTogetherStatsRecorder } from "@/hooks/useTogetherStatsRecorder";
import type { BotLevel } from "@/lib/whoopBrain";
import SoloStartCard from "@/components/SoloStartCard";
import RollFlick from "@/components/RollFlick";
import { prefersReducedMotion, INK, PANEL, CARD_SHADOW, IDLE_HINT_MS, R_CARD, R_BOX, BORDER_HEAVY, SEAT_COLORS } from "@/lib/togetherViewConstants";
import { wrongPairFromGrowth, gameOutcome, matchGhostIndices } from "@/lib/togetherView";
import { deriveChips, type DerivedChip } from "@/lib/togetherChips";
import { ChipCell, OpponentRow, CallerSignal } from "@/components/together/TogetherChips";
import { Header, HEADER_FOCUS_CSS, ModalShell } from "@/components/together/TogetherHeader";
import { ReconnectingOverlay, RollOverlayPortal } from "@/components/together/TogetherOverlays";
import { ScoreRow, type BannerKind } from "@/components/together/TogetherScoreRow";
import { DieBox, ActionButton, type ButtonKind } from "@/components/together/TogetherControls";
import { PresenceDebugOverlay, DebugControls } from "@/components/together/TogetherDebug";
import { tr } from "@/lib/i18n";
import { flySeatsToChips } from "@/lib/seatHandoff";
import { GHOST_HINT_MS, MATCH_HINT_MS, MATCH_SHIMMER_EVERY_MS, ghostRetired, hintProfile, knownMatch, noteDidOnOwn, type GhostKind } from "@/lib/newPlayerHints";
import { GhostTap, useGhostLift } from "@/components/together/GhostHint";
import { cardsMatchRule } from "@/lib/gameEngine";
import Shine from "@/components/Shine";

// Re-exported so existing importers (ClassicDemo, tests) keep their paths.
export { SEAT_COLORS, wrongPairFromGrowth, gameOutcome, matchGhostIndices, ChipCell, DieBox, ActionButton };
export type { DerivedChip, ButtonKind };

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

  // Lobby to game: each Together seat that just left the room flies into
  // its player's score chip (src/lib/seatHandoff.ts). Solo has no seats, so
  // nothing is waiting and this does nothing.
  React.useLayoutEffect(() => flySeatsToChips(s.seatMap), []); // eslint-disable-line react-hooks/exhaustive-deps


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
    launch?: DOMRect | null; launchSize?: number; launchRotate?: number; launchLabel?: [string, string];
  } | null>(null);
  // The centre "Your Roll!" die (roller only). Once pushed it stays where it
  // was let go until the roll hero takes over from that exact spot.
  const rollDieRef = React.useRef<HTMLElement | null>(null);
  const [rollLaunched, setRollLaunched] = React.useState(false);
  const [rollRetry, setRollRetry] = React.useState(0);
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
    const dieEl = rollDieRef.current;
    const launch = dieEl ? dieEl.getBoundingClientRect() : null;
    // Current tilt of the pushed die (motion writes it into the transform).
    const tilt = dieEl ? Number(/rotate\((-?[\d.]+)deg\)/.exec(dieEl.style.transform)?.[1] ?? 0) : 0;
    setHeroRects({ home, target, parent, launch, launchSize: dieEl?.offsetWidth, launchRotate: tilt });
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
  React.useEffect(() => {
    if (heroActive) { setRollLaunched(false); return; }
    if (!rollLaunched) return;
    // Safety: never leave a pushed die on the table if no roll arrives. A
    // fresh instance also clears RollFlick's fired latch and drag position,
    // so tap, flick and keyboard all work again after a lost request.
    const t = setTimeout(() => {
      setRollLaunched(false);
      setRollRetry((n) => n + 1);
    }, 3000);
    return () => clearTimeout(t);
  }, [heroActive, rollLaunched]);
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
  // Solo start card: sits in the empty card area before the first roll of a
  // fresh board (rematches too, so a level never changes mid-game). The cards
  // stay off the table until the player taps Play!: the card fades, the cards
  // deal in, then the first roll starts.
  const [soloPicked, setSoloPicked] = React.useState(false);
  const [soloExiting, setSoloExiting] = React.useState(false);
  const [soloDealing, setSoloDealing] = React.useState(false);
  const soloRollTimerRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (s.phase === "GAME_OVER") setSoloPicked(false);
  }, [s.phase]);
  React.useEffect(() => () => {
    if (soloRollTimerRef.current !== null) window.clearTimeout(soloRollTimerRef.current);
  }, []);
  const awaitingSoloPick =
    !soloPicked && soloMode && !!onSoloLevel && !!soloLevel &&
    isMyTurnToRoll && s.roundNum === 1 && !heroActive &&
    s.scores.every((v) => v === 0);
  // From round 2 on, the roller's "Your Roll!" sits in the middle of the card
  // area, where the eyes already are; the bottom button stays Whoop! Whoop!,
  // dimmed like everyone else's while the roll is pending. Round 1's Play!
  // keeps the bottom button (Solo starts the game from there).
  // Round 1 in Solo keeps its Play! start (the FELIX start card); every other
  // roll, Together's first included, happens on the centre die.
  const rollRoundOnDie = s.roundNum > 1 || !soloMode;
  const rollAtCenter = isMyTurnToRoll && rollRoundOnDie;
  const rollInCardArea = rollAtCenter && !heroActive;
  // Everyone else just sees the cards fade back while someone else rolls
  // (Felix, 8 Dec 2026: a die with the roller's name read as confusing).
  const watchRoll =
    !rollAtCenter && !heroActive && rollRoundOnDie &&
    s.phase === "AWAITING_ROLL" && s.roller !== null && s.roller !== mySeat;
  // Between Play! and the first roll the bottom button is held.
  const holdForSolo = soloExiting || soloDealing;
  const occupiedCount = s.grid.filter((g) => g.occupied).length;
  const startSolo = React.useCallback(() => {
    if (soloRollTimerRef.current !== null) return;
    const reduced = prefersReducedMotion();
    unlockAudio();
    playConfirm();
    setSoloExiting(true);
    // The card leaves, and the cards start dealing in underneath it while it
    // is still on its way out, so there is never an empty board between the
    // two (Felix, 15 Dec 2026, from the xando.space study: steps overlap,
    // never a still frame). The roll fires once the last card has landed.
    const dealIn = reduced ? 0 : SOLO_DEAL_OVERLAP_MS;
    soloRollTimerRef.current = window.setTimeout(() => {
      setSoloPicked(true);
      setSoloDealing(true);
      const dealMs = reduced ? 0 : DEAL_MOVE_MS + Math.max(0, occupiedCount - 1) * DEAL_STAGGER_MS;
      soloRollTimerRef.current = window.setTimeout(() => {
        soloRollTimerRef.current = null;
        setSoloDealing(false);
        onIntent({ type: "REQUEST_ROLL" });
      }, dealMs);
    }, dealIn);
    // The card itself stays mounted until its own exit has played.
    window.setTimeout(() => setSoloExiting(false), reduced ? 0 : UI_EXIT_MS);
  }, [occupiedCount, onIntent]);
  const isMyTurnToFlip = mySeat !== null && s.flipper === mySeat && s.phase === "FLIPPING" && s.peekingCard === null;
  // ON-only idle nudge: after IDLE_HINT_MS of waiting on my roll/flip, show a
  // hint. The key changes on every new turn (face-up count moves on a flip), so
  // the timer restarts per turn and clears the instant the player acts.
  const idleKind: "roll" | "flip" | null = !umbrella ? null : isMyTurnToRoll ? "roll" : isMyTurnToFlip ? "flip" : null;
  const idleKey = idleKind ? `${idleKind}:${s.grid.filter((g) => g.card !== null).length}` : "";
  const [idleHint, setIdleHint] = React.useState<"roll" | "flip" | null>(null);
  // New players get a ghost instead of the pill, sooner (src/lib/newPlayerHints.ts).
  // Worked out again whenever a game starts or ends, so a rematch after the
  // first finished game already counts it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hints = React.useMemo(() => hintProfile(soloMode), [soloMode, isGameOver]);
  const ghostFor = (kind: GhostKind) => hints.newPlayer && !ghostRetired(kind);
  const idleShownRef = React.useRef<{ key: string; shown: boolean }>({ key: "", shown: false });
  React.useEffect(() => {
    // The last turn ended before any hint showed: the player did it on their own.
    const prev = idleShownRef.current;
    if (prev.key && !prev.shown && prev.key !== idleKey) noteDidOnOwn(prev.key.split(":")[0] as GhostKind);
    idleShownRef.current = { key: idleKey, shown: false };
    setIdleHint(null);
    if (!idleKey) return;
    const kind = idleKey.split(":")[0] as "roll" | "flip";
    const t = setTimeout(() => {
      idleShownRef.current = { key: idleKey, shown: true };
      setIdleHint(kind);
    }, ghostFor(kind) ? GHOST_HINT_MS : IDLE_HINT_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idleKey]);
  const ghostKind: GhostKind | null = idleHint && ghostFor(idleHint) ? idleHint : null;
  const [ghostTarget, setGhostTarget] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    if (!ghostKind || holdForSolo || awaitingSoloPick) { setGhostTarget(null); return; }
    if (ghostKind === "roll") {
      setGhostTarget(rollInCardArea ? document.querySelector<HTMLElement>('[data-testid="roll-flick"]') : null);
      return;
    }
    // A face-down card I can turn: the middle one if it is free, else the first.
    const order = [4, 0, 1, 2, 3, 5, 6, 7, 8, ...s.grid.map((_, i) => i).slice(9)];
    const idx = order.find((i) => s.grid[i]?.occupied && !s.grid[i]?.card && !(s.wrongBy[mySeat ?? -1] ?? []).includes(i));
    setGhostTarget(idx === undefined ? null : cellRefs.current[idx] ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ghostKind, rollInCardArea, holdForSolo, awaitingSoloPick]);
  useGhostLift(ghostKind === "flip" ? ghostTarget : null, ghostKind === "flip");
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

  // ---- Ghost hints (src/lib/newPlayerHints.ts) ----------------------------
  // First Solo game only: remember every face the player has seen, by slot,
  // so a pair they could call can shimmer after a short stall. Matched slots
  // are forgotten (they refill face down with a new card).
  const knownRef = React.useRef(new Map<number, Card>());
  const [knownTick, setKnownTick] = React.useState(0);
  React.useEffect(() => { knownRef.current.clear(); setKnownTick((n) => n + 1); }, [s.gameId]);
  React.useEffect(() => {
    if (!hints.firstSolo) return;
    const known = knownRef.current;
    let changed = false;
    s.grid.forEach((g, i) => {
      if (!g.occupied || s.matchedCards.includes(i)) { if (known.delete(i)) changed = true; return; }
      if (g.card && known.get(i)?.id !== g.card.id) { known.set(i, g.card); changed = true; }
    });
    if (changed) setKnownTick((n) => n + 1);
  }, [s.grid, s.matchedCards, hints.firstSolo]);
  const matchPair = React.useMemo(() => {
    if (!soloMode || !hints.firstSolo || !s.rule.length || !(canClaim || inClaimMode)) return null;
    return knownMatch(
      knownRef.current,
      (a, b) => cardsMatchRule(a, b, s.rule),
      (i) => lockedForMe.has(i) || !s.grid[i]?.occupied,
    );
    // knownTick stands in for the ref's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knownTick, s.rule, s.grid, canClaim, inClaimMode, lockedForMe, soloMode, hints.firstSolo]);
  const matchKey = matchPair ? `${matchPair.join("-")}:${s.rule.join(",")}` : "";
  const [matchHintOn, setMatchHintOn] = React.useState(false);
  React.useEffect(() => {
    setMatchHintOn(false);
    if (!matchKey) return;
    const t = setTimeout(() => setMatchHintOn(true), MATCH_HINT_MS);
    return () => clearTimeout(t);
  }, [matchKey]);
  const [shimmerTick, setShimmerTick] = React.useState(0);
  React.useEffect(() => {
    if (!matchHintOn) return;
    const t = setInterval(() => setShimmerTick((n) => n + 1), MATCH_SHIMMER_EVERY_MS);
    return () => clearInterval(t);
  }, [matchHintOn]);
  const matchHint = matchHintOn && matchPair && s.selectedCards.length < 2 ? matchPair : null;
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
  // Scores as of the previous commit (updated by a passive effect below), so
  // the settle layout effect can tell whose score just rose: that player's
  // chip is where the matched pair flies.
  const prevScoresRef = React.useRef<number[]>(s.scores);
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
    // Nothing teleports: the pair travels to the scorer's chip, and the chip's
    // number goes up as it lands (src/lib/scoreFlight.ts). Only when the chip
    // is on screen and the flight has not already started.
    let landTimer: ReturnType<typeof setTimeout> | null = null;
    const scorer = s.scores.findIndex((v, i) => v > (prevScoresRef.current[i] ?? 0));
    const seat = scorer >= 0 ? scorer : lastClaimSeatRef.current;
    const chipEl = seat != null && !prefersReducedMotion()
      ? document.querySelector<HTMLElement>(scoreChipSelector(seat))
      : null;
    const greatAt = SETTLE_REVEAL_HOLD_MS + GREAT_MATCH_DELAY_MS;
    if (chipEl && seat != null && copies.length && elapsedShown < greatAt) {
      const chip = chipEl.getBoundingClientRect();
      const cx = chip.left + chip.width / 2;
      const cy = chip.top + chip.height / 2;
      copies.forEach((c, n) => {
        const { top, left, width, height } = c.rect;
        c.fly = {
          dx: cx - (left + width / 2),
          dy: cy - (top + height / 2),
          endScale: Math.min(0.4, Math.max(0.16, (chip.height * 1.6) / height)),
          staggerMs: n * MATCH_FLY_STAGGER_MS,
        };
      });
      const landIn = greatAt + MATCH_FLY_LAND_MS - elapsedShown;
      expectScoreLanding(seat, landIn);
      landTimer = setTimeout(() => landScore(seat), landIn);
    }
    if (copies.length) setGhost(copies);
    // Land the chime with the ghost treatment, not with the reveal.
    const chimeIn = greatAt - elapsedShown;
    if (chimeIn < 0) return () => { if (landTimer) clearTimeout(landTimer); };
    const chime = setTimeout(() => { playCorrect(); hapticSuccess(); }, chimeIn);
    soundTimersRef.current.push(chime);
    return () => { clearTimeout(chime); if (landTimer) clearTimeout(landTimer); };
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
  React.useEffect(() => {
    prevScoresRef.current = s.scores;
  }, [s.scores]);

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
    // Cards held back by the Solo start card count as not yet dealt.
    const occ = s.grid.map((sl) => sl.occupied && !awaitingSoloPick);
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
  }, [s.grid, s.matchedCards, awaitingSoloPick]);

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
  } else if (isMyTurnToRoll && !rollAtCenter) {
    buttonKind = "YOUR_ROLL";
    // Solo's first Play! starts the game from the FELIX start card.
    buttonOnClick = awaitingSoloPick ? startSolo : () => onIntent({ type: "REQUEST_ROLL" });
    buttonLabel = s.roundNum === 1 ? tr("Play!") : tr("Your Roll!");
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
      buttonLabel = tr("NO CALLS LEFT");
    } else if (claimBusy) {
      buttonLabel = tr("LOCKING…");
    } else if (mySeat !== null && s.claimBy !== null && s.claimBy !== mySeat) {
      buttonLabel = tr("CLAIMING…");
    } else if (s.rolling) {
      buttonLabel = tr("ROLLING…");
    } else {
      buttonLabel = tr("WAIT");
    }
  }

  // AWAITING_ROLL / ROLLING presentation gate — the WHOOP button is dimmed
  // and taps are physically blocked from the moment the round enters
  // AWAITING_ROLL through the end of ROLLING, so a player mashing during a
  // roll can never fire a claim or earn a wrong-claim penalty. The roller's
  // YOUR_ROLL button is preserved (they need to tap to roll).
  const isRolling = s.rolling;
  const dimForRoll = (s.phase === "AWAITING_ROLL" || isRolling) && (!isMyTurnToRoll || rollAtCenter);
  if (dimForRoll) {
    buttonKind = "WHOOP";
    buttonOnClick = undefined;
    buttonLabel = undefined;
  }


  const chips = deriveChips(s, mySeat, events, penaltySeat);
  const callerName = s.claimBy === null
    ? null
    : (s.claimBy === mySeat
      ? tr("YOU")
      : (s.seatMap.find((entry) => entry.seat === s.claimBy)?.display_name ?? tr("PLAYER")));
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




  // Results leave over the new board when the game moves on (Rematch, from
  // any seat): the last results stay mounted for UI_EXIT_MS, fading out, so
  // the old finished board never shows and nothing cuts in one frame
  // (Felix, 15 Dec 2026, from the xando.space study: leave, then arrive).
  const resultsEl = s.phase === "GAME_OVER" ? (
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
      soloLevel={soloMode ? soloLevel ?? null : null}
    />
  ) : null;
  const lastResultsRef = React.useRef<React.ReactElement<{ leaving?: boolean }> | null>(null);
  if (resultsEl) lastResultsRef.current = resultsEl;
  const [resultsLeaving, setResultsLeaving] = React.useState(false);
  const [wasOver, setWasOver] = React.useState(isGameOver);
  if (wasOver !== isGameOver) {
    setWasOver(isGameOver);
    if (!isGameOver && lastResultsRef.current && !prefersReducedMotion()) setResultsLeaving(true);
  }
  React.useEffect(() => {
    if (!resultsLeaving) return;
    const t = window.setTimeout(() => setResultsLeaving(false), UI_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [resultsLeaving]);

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
        opacity: dimForRoll || holdForSolo ? 0.4 : 1,
        pointerEvents: dimForRoll || holdForSolo ? "none" : "auto",
        transition: "opacity 250ms ease",
      }}>
        <ActionButton
          kind={buttonKind}
          disabled={dimForRoll || holdForSolo || buttonKind === "DISABLED" || (!buttonOnClick && buttonKind !== "SELECT_MATCH")}
          onClick={dimForRoll || holdForSolo ? undefined : buttonOnClick}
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
  // Centre roll die: the hero die's size (80 × 2.5), smaller only if the card area is.
  const rollDieSize = Math.max(110, Math.min(200, box.w * 0.62, box.h * 0.6));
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
      {/* Idle tip sits in the middle of the card area, not the window
          (Felix, 15 Dec 2026). */}
      {ghostKind && ghostTarget ? <GhostTap target={ghostTarget} /> : null}
      {idleHint && !(ghostKind && ghostTarget) && !holdForSolo && !awaitingSoloPick && !(idleHint === "roll" && rollInCardArea) ? (
        <div
          role="status"
          data-testid="idle-hint"
          style={{
            position: "absolute", left: "50%", top: "50%",
            transform: "translate(-50%, -50%)", zIndex: 60, pointerEvents: "none",
            background: COLORS.blue, color: COLORS.onBlue, fontFamily: FONT_FAMILY,
            fontSize: 18, fontWeight: 700, padding: "14px 22px", borderRadius: 999,
            border: `2px solid ${COLORS.ink}`,
            boxShadow: "0 6px 20px rgba(0,0,0,0.3)", whiteSpace: "nowrap",
            animation: prefersReducedMotion() ? undefined : "ww-idle-hint-in 250ms ease-out both, ww-idle-hint-pulse 1600ms ease-in-out 250ms infinite",
          }}
        >
          <style>{"@keyframes ww-idle-hint-in{from{opacity:0;transform:translate(-50%,-50%) scale(.9)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}@keyframes ww-idle-hint-pulse{0%,100%{transform:translate(-50%,-50%) scale(1)}50%{transform:translate(-50%,-50%) scale(1.05)}}"}</style>
          {idleHint === "roll" ? tr("Your turn to roll!") : tr("Tap a card to flip!")}
        </div>
      ) : null}
      {(awaitingSoloPick || soloExiting) && soloLevel && onSoloLevel ? (
        <SoloStartCard
          compact={compact}
          level={soloLevel}
          onPick={onSoloLevel}
          exiting={soloExiting}
          mobile={mobile}
          onHowTo={() => setShowHowTo(true)}
        />
      ) : null}
      {rollInCardArea || (rollLaunched && !heroActive) || watchRoll ? (
        <div
          data-testid="your-roll-center"
          className="ww-ui-modal-backdrop"
          style={{
            position: "absolute", inset: 0, zIndex: 5,
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: compact ? 10 : 16,
            // A light wash keeps the face-down cards readable behind it.
            background: `color-mix(in srgb, ${PANEL} 55%, transparent)`,
            borderRadius: "inherit",
          }}
        >
          {/* Someone else's roll: only the wash, the cards fade back. */}
          {rollAtCenter || rollLaunched ? (
          <div className="ww-ui-modal-panel" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div
              className={rollLaunched ? undefined : "ww-roll-nudge"}
              style={{ display: "flex", filter: `drop-shadow(${CARD_SHADOW})` }}
            >
              <RollFlick
                key={rollRetry}
                size={rollDieSize}
                dieRef={(el) => { rollDieRef.current = el; }}
                onRoll={() => { setRollLaunched(true); onIntent({ type: "REQUEST_ROLL" }); }}
              />
            </div>
            <div aria-hidden="true" style={{
              marginTop: SPACE[3], textAlign: "center",
              fontFamily: FONT_FAMILY, fontStyle: "italic", fontSize: 18, lineHeight: "20px",
              // A small khaki pill so the hint stays readable over the cards.
              background: PANEL, borderRadius: 999, padding: "4px 12px",
              color: COLORS.inkMuted, userSelect: "none", pointerEvents: "none",
            }}>
              {tr("tap or flick it")}
            </div>
          </div>
          ) : null}
        </div>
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
            if (!slot.occupied || leaving || awaitingSoloPick) {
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
                  position: "relative",
                }}>

                <GameCard
                  card={cardForRender}
                  plainBack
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
                {matchHint?.includes(i) ? (
                  <div
                    className="ww-match-hint"
                    data-testid="match-hint"
                    style={{ "--ww-hint-ring": COLORS.blue } as React.CSSProperties}
                  >
                    <Shine key={shimmerTick} once />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>


        {resultsEl ?? (resultsLeaving && lastResultsRef.current
          ? React.cloneElement(lastResultsRef.current, { leaving: true })
          : null)}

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
            {hostEndsGame ? tr("End the game?") : tr("Leave the table?")}
          </h2>
          <p style={{ margin: 0, fontFamily: FONT_FAMILY, fontSize: 15, lineHeight: 1.4, color: INK }}>
            {hostEndsGame
              ? tr("Leaving now ends the game for everyone. All players will be returned to the lobby and the game cannot be resumed.")
              : tr("Your seat and score stay visible to the table with your turns auto-skipped — you won't be removed.")}
          </p>
          {umbrella ? (
            <div style={{ display: "flex", gap: SPACE[5] }}>
              <button
                type="button"
                onClick={() => setShowLeave(false)}
                autoFocus
                style={{ ...buttonStyle("secondary", "lg"), flexGrow: 1, flexBasis: 0, height: CONTROL_H.lg + SPACE[2], padding: 0 }}
              >
                {tr("Keep Playing")}
              </button>
              <button
                type="button"
                onClick={() => { setShowLeave(false); onLeave(); }}
                style={{ ...buttonStyle("dangerConfirm", "lg"), fontStyle: "italic", flexGrow: 1, flexBasis: 0, height: CONTROL_H.lg + SPACE[2], padding: 0 }}
              >
                {hostEndsGame && !soloMode ? tr("End Game") : tr("Leave")}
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
              {umbrella ? tr("Keep Playing") : tr("Cancel")}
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
              {hostEndsGame ? tr("End Game") : tr("Leave")}
            </button>
          </div>
          )}
        </ModalShell>
      )}
    </div>
  );
};


export default MultiplayerGameView;
