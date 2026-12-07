// ============================================================================
// useSoloGame — drives a local 2-seat game against WHOOP
//
// Wraps useGameState, then drives seat 1 (WHOOP) externally via the pure
// whoopBrain module. Exposes the same shape MultiplayerGameView needs: a PublicState,
// an onIntent handler, and a transient event stream.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useGameState,
  SETTLE_MATCH_MS,
  SETTLE_WRONG_MS,
  MAX_WRONG_CLAIMS_PER_ROUND,
} from "@/hooks/useGameState";

import { pickRoll, pickTumbleSeed, rngOf } from "@/lib/rolls";
import { toPublicState, type PublicState } from "@/lib/publicState";
import type {
  IntentAction,
  TransientEvent,
  TransientEventKind,
  RollCommitPayload,
  RollAttribute,
} from "@/lib/multiplayer";
import { getDisplayName } from "@/lib/visitor";
import { ROLL_HERO_MS } from "@/lib/multiplayer";
import { umbrellaOn } from "@/lib/launch";
import {
  createBrain,
  observe,
  forget,
  decay,
  findClaim,
  pickFlipTarget,
  pickReactionDelay,
  pickSnapDelay,
  hasSnap,
  observeFaceUp,
  settleFaceDown,
  POST_ROLL_BUFFER_MS,
  type Brain,
  BOT_LEVELS,
  type BotLevel,
} from "@/lib/whoopBrain";
import { getSoloLevel, setSoloLevel } from "@/lib/soloLevel";

const WHOOP_SEAT = 1;
const HUMAN_SEAT = 0;
const REVEAL_MS = 2000;
const EVENT_LIFETIME_MS = 1400;
const WHOOP_ROLL_DELAY_MS = 1200;
const WHOOP_FLIP_DELAY_MS = 1400;
const ROLL_ATTRS: readonly RollAttribute[] = ["SHAPE", "NUMBER", "COLOR"] as const;

export interface UseSoloGameResult {
  publicState: PublicState;
  onIntent: (a: IntentAction) => void;
  events: TransientEvent[];
  mySeat: 0;
  roomId: string;
  visitorId: string;
  gameId: string;
  rollCommit: RollCommitPayload | null;
  statsSettleBy: number | null;
  statsSettleToken: number;
  /** FELIX's difficulty. Changeable only before the first roll of a game. */
  level: BotLevel;
  setLevel: (level: BotLevel) => void;
}

export function useSoloGame(gridSize: "3x2" | "3x3" = "3x3"): UseSoloGameResult {
  // Umbrella Part 1: the global name labels the solo seat only after launch;
  // until then solo shows "You", exactly as the published site does today.
  const playerName = umbrellaOn() ? getDisplayName() || "You" : "You";
  const opponentName = umbrellaOn() ? "FELIX" : "WHOOP";
  const seatMap = useMemo(() => [
    { seat: 0, pid: "solo-you", display_name: playerName },
    { seat: 1, pid: "solo-whoop", display_name: opponentName },
  ], [playerName, opponentName]);
  const g = useGameState(gridSize, {
    seatCount: 2,
    names: [playerName, opponentName],
  });
  const { state, dispatch, doRollDice } = g;

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // ---- settle scheduler (mirrors the host) ----
  useEffect(() => {
    if (state.phase !== "SETTLING" || state.settleKind === null) return;
    const ms = state.settleKind === "MATCH" ? SETTLE_MATCH_MS : SETTLE_WRONG_MS;
    const token = state.settleToken;
    const t = setTimeout(() => dispatch({ type: "SETTLE_COMPLETE", token }), ms);
    return () => clearTimeout(t);
  }, [state.phase, state.settleKind, state.settleToken, dispatch]);


  const brainRef = useRef<Brain>(createBrain());
  // Difficulty: read through a ref so the 200ms claim scheduler and the
  // observation effects always use the current level without re-arming.
  const [level, setLevelState] = useState<BotLevel>(getSoloLevel);
  const tuningRef = useRef(BOT_LEVELS[level]);
  tuningRef.current = BOT_LEVELS[level];
  const setLevel = useCallback((next: BotLevel) => {
    setSoloLevel(next);
    setLevelState(next);
  }, []);
  const tokenRef = useRef(1);
  const nextToken = () => ++tokenRef.current;

  // Solo mirrors the host's roll-commit protocol so MultiplayerGameView's
  // hero-roll overlay and MatchDie render the same way they do in
  // multiplayer. `startAt` is a local wall-clock timestamp; useServerClock's
  // offset is zero in solo, so serverNow() matches Date.now().
  const [rollCommit, setRollCommit] = useState<RollCommitPayload | null>(null);
  const postRollClaimAtRef = useRef(Number.POSITIVE_INFINITY);
  const commitAndRoll = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== "AWAITING_ROLL" || s.rolling) return;
    const { attribute, faceIndex } = pickRoll(ROLL_ATTRS, rngOf(s));
    const tumbleSeed = pickTumbleSeed();
    const startAt = Date.now() + 150;
    // The grace starts AFTER the entire visible roll, not when the round
    // begins (which can be arbitrarily long before anyone rolls).
    postRollClaimAtRef.current = startAt + ROLL_HERO_MS + POST_ROLL_BUFFER_MS;
    setRollCommit({
      roundId: `solo:${s.roundNum}`,
      attribute,
      faceIndex,
      tumbleSeed,
      startAt,
    });
    const delay = Math.max(0, startAt - Date.now());
    setTimeout(() => {
      void doRollDice([attribute]).then(() => {
        // A delayed/resumed roll must still leave the player the full grace.
        postRollClaimAtRef.current = Math.max(
          postRollClaimAtRef.current,
          Date.now() + POST_ROLL_BUFFER_MS,
        );
      });
    }, delay);
  }, [doRollDice]);

  // ---- observation: peek → cleared transitions on any seat's flip ----
  // Decay fires per flip observed (not per round), so forgetting scales with
  // information flow rather than table size.
  const prevPeekRef = useRef<number | null>(state.peekingCard);
  useEffect(() => {
    const prev = prevPeekRef.current;
    prevPeekRef.current = state.peekingCard;
    const live = hasSnap(tuningRef.current);
    // Levels with the snap reflex read the card the moment it turns face up.
    if (live && state.peekingCard !== null && state.peekingCard !== prev) {
      const card = state.grid[state.peekingCard];
      if (card) {
        brainRef.current = decay(brainRef.current, tuningRef.current);
        brainRef.current = observeFaceUp(brainRef.current, state.peekingCard, card);
      }
    }
    if (live && prev !== null && state.peekingCard !== prev) {
      brainRef.current = settleFaceDown(brainRef.current, prev, Math.random, tuningRef.current);
    }
    if (!live && prev !== null && state.peekingCard === null) {
      const card = state.grid[prev];
      if (card) {
        brainRef.current = decay(brainRef.current, tuningRef.current);
        brainRef.current = observe(brainRef.current, prev, card, Math.random, tuningRef.current);
      }
    }
  }, [state.peekingCard, state.grid]);

  // Forget positions whose card changed (round refill / removal).
  const prevGridRef = useRef(state.grid);
  useEffect(() => {
    const prev = prevGridRef.current;
    for (let i = 0; i < state.grid.length; i++) {
      const p = prev[i]?.id ?? null;
      const c = state.grid[i]?.id ?? null;
      if (p !== c) brainRef.current = forget(brainRef.current, i);
    }
    prevGridRef.current = state.grid;
  }, [state.grid]);

  // ---- transient events + quips ----
  const [events, setEvents] = useState<TransientEvent[]>([]);
  const eventSeqRef = useRef(0);
  const emit = useCallback((kind: TransientEventKind, seat: number) => {
    eventSeqRef.current += 1;
    const ev: TransientEvent = {
      id: `solo:${eventSeqRef.current}:${kind}:${seat}`,
      kind,
      seat,
      at: Date.now(),
    };
    setEvents((prev) => [...prev, ev]);
    setTimeout(
      () => setEvents((prev) => prev.filter((e) => e.id !== ev.id)),
      EVENT_LIFETIME_MS,
    );
  }, []);

  const prevScoresRef = useRef(state.scores);
  const prevWrongRef = useRef(state.wrongBy.map((s) => s.size));
  useEffect(() => {
    const ps = prevScoresRef.current;
    const pw = prevWrongRef.current;
    const nw = state.wrongBy.map((s) => s.size);
    for (let i = 0; i < state.scores.length; i++) {
      if ((ps[i] ?? 0) < (state.scores[i] ?? 0)) {
        emit("GREAT_MATCH", i);
      }
      if ((pw[i] ?? 0) < (nw[i] ?? 0)) {
        emit("NOPE", i);
      }
    }
    prevScoresRef.current = state.scores.slice();
    prevWrongRef.current = nw;
  }, [state.scores, state.wrongBy, emit]);

  // ---- WHOOP's auto-roll ----
  useEffect(() => {
    if (state.phase !== "AWAITING_ROLL") return;
    if (state.roller !== WHOOP_SEAT) return;
    if (state.rolling) return;
    const t = setTimeout(() => {
      commitAndRoll();
    }, WHOOP_ROLL_DELAY_MS);
    return () => clearTimeout(t);
  }, [state.phase, state.roller, state.rolling, commitAndRoll]);

  // ---- WHOOP's auto-flip ----
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (state.phase !== "FLIPPING") return;
    if (state.flipper !== WHOOP_SEAT) return;
    if (state.inFlight) return;
    if (state.disconnected[WHOOP_SEAT]) return;
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    flipTimerRef.current = setTimeout(() => {
      flipTimerRef.current = null;
      const s = stateRef.current;
      if (s.phase !== "FLIPPING" || s.flipper !== WHOOP_SEAT || s.inFlight) return;
      const candidates = s.grid
        .map((c, i) => (c !== null && !s.wrongBy[WHOOP_SEAT].has(i) ? i : -1))
        .filter((i) => i !== -1);
      const pick = pickFlipTarget(brainRef.current, candidates);
      if (pick === null) {
        dispatch({ type: "SKIP_TICK" });
        return;
      }
      const token = nextToken();
      dispatch({ type: "FLIP_START", by: WHOOP_SEAT, idx: pick, token });
      setTimeout(() => dispatch({ type: "FLIP_COMPLETE", token }), REVEAL_MS);
    }, WHOOP_FLIP_DELAY_MS);
    return () => {
      if (flipTimerRef.current) {
        clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
      }
    };
  }, [
    state.phase,
    state.flipper,
    state.inFlight,
    state.disconnected,
    dispatch,
  ]);

  // ---- WHOOP's claim attempts -------------------------------------------
  // A persistent 200ms scheduler, deliberately NOT a dependency-driven effect.
  // The previous implementation armed the reaction timer inside an effect whose
  // deps included peekingCard/inFlight/grid, so React's cleanup cancelled the
  // pending reaction on the very next flip — measured at 100% of scheduled
  // claims being destroyed before they could fire. WHOOP now behaves like a
  // person at the table: once it believes it can see a pair it starts reacting,
  // and the reaction survives cards turning, animations and settle holds. The
  // intent is re-validated against live state at fire time, and reset when the
  // round (and therefore the rule) changes.
  const fireAtRef = useRef<number | null>(null);
  const armedRoundRef = useRef<number>(-1);
  const snapPeekRef = useRef<number | null>(null);
  useEffect(() => {
    const claimable = (p: string) => p === "FLIPPING" || p === "CLAIM_WINDOW";
    const tick = () => {
      const s = stateRef.current;
      if (s.phase === "GAME_OVER") return;
      if (armedRoundRef.current !== s.roundNum) {
        armedRoundRef.current = s.roundNum;
        fireAtRef.current = null;
        snapPeekRef.current = null;
      }
      if (s.disconnected[WHOOP_SEAT]) return;
      if (!Number.isFinite(postRollClaimAtRef.current)) return;
      // v7.2 cap: WHOOP obeys the same two-calls-per-round limit the human does.
      if ((s.missesThisRound[WHOOP_SEAT] ?? 0) >= MAX_WRONG_CLAIMS_PER_ROUND) {
        fireAtRef.current = null;
        return;
      }
      const excluded = new Set<number>(s.wrongBy[WHOOP_SEAT]);
      s.grid.forEach((c, i) => {
        if (c === null) excluded.add(i);
      });
      const best = findClaim(brainRef.current, s.rule, excluded, tuningRef.current.threshold);
      if (!best) {
        fireAtRef.current = null;
        return;
      }
      // A pair that includes the card face up right now is "obvious": levels
      // with the snap reflex react faster to it, and may call it while the
      // card is still showing (a person can hit WHOOP! mid-flip too).
      const obvious =
        hasSnap(tuningRef.current) &&
        s.peekingCard !== null &&
        (best.a === s.peekingCard || best.b === s.peekingCard);
      if (obvious && snapPeekRef.current !== s.peekingCard) {
        snapPeekRef.current = s.peekingCard;
        const snapAt = Math.max(
          Date.now() + pickSnapDelay(Math.random, tuningRef.current),
          postRollClaimAtRef.current,
        );
        fireAtRef.current = fireAtRef.current === null ? snapAt : Math.min(fireAtRef.current, snapAt);
        return;
      }
      if (s.peekingCard === null) snapPeekRef.current = null;
      // Start reacting as soon as the pair is believed, even mid-animation.
      if (fireAtRef.current === null) {
        fireAtRef.current = Math.max(
          Date.now() + pickReactionDelay(Math.random, tuningRef.current),
          postRollClaimAtRef.current,
        );
        return;
      }
      if (Date.now() < fireAtRef.current) return;
      if (Date.now() < postRollClaimAtRef.current) return;
      // Reaction elapsed — only the board's own legality gates it now.
      const flipShowing = s.inFlight?.kind === "flip";
      if (!claimable(s.phase) || (s.inFlight && !(obvious && flipShowing)) || s.claimBy !== null) return;
      fireAtRef.current = null;
      snapPeekRef.current = null;
      const token = nextToken();
      dispatch({ type: "CLAIM_START", by: WHOOP_SEAT, a: best.a, b: best.b, token });
      setTimeout(() => dispatch({ type: "CLAIM_RESOLVE", token }), 1600);
    };
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [dispatch]);


  // A wrong claim turns both cards face up for the rest of the round — public
  // information at a real table, so WHOOP reads them the same way it reads a
  // flip. Only fires once per settle, guarded by settleToken.
  const seenSettleRef = useRef(-1);
  useEffect(() => {
    if (state.phase !== "SETTLING" || state.settleKind !== "WRONG") return;
    if (seenSettleRef.current === state.settleToken) return;
    seenSettleRef.current = state.settleToken;
    for (const idx of state.selectedCards) {
      const card = state.grid[idx];
      if (card) brainRef.current = observe(brainRef.current, idx, card, Math.random, tuningRef.current);
    }
  }, [state.phase, state.settleKind, state.settleToken, state.selectedCards, state.grid]);



  // ---- intent handler for the player (seat 0) ----
  const onIntent = useCallback(
    (action: IntentAction) => {
      switch (action.type) {
        case "REQUEST_ROLL":
          commitAndRoll();
          return;
        case "CANCEL_CLAIM":
          dispatch({ type: "CANCEL_CLAIM", by: HUMAN_SEAT });
          return;
        case "PLAYER_ENTER_CLAIM":
          dispatch({ type: "PLAYER_ENTER_CLAIM", by: HUMAN_SEAT });
          return;
        case "PLAYER_SELECT_CARD":
          dispatch({ type: "PLAYER_SELECT_CARD", by: HUMAN_SEAT, idx: action.idx });
          return;
        case "PLAYER_RESOLVE_MATCH":
          dispatch({ type: "PLAYER_RESOLVE_MATCH", by: HUMAN_SEAT });
          return;
        case "FLIP_START":
          dispatch({
            type: "FLIP_START",
            by: HUMAN_SEAT,
            idx: action.idx,
            token: action.token,
          });
          setTimeout(
            () => dispatch({ type: "FLIP_COMPLETE", token: action.token }),
            REVEAL_MS,
          );
          return;
        case "NEW_GAME": {
          // Rematch: same seats, same grid size, scores back to zero.
          const cur = stateRef.current;
          brainRef.current = createBrain();
          fireAtRef.current = null;
          armedRoundRef.current = -1;
          postRollClaimAtRef.current = Number.POSITIVE_INFINITY;
          dispatch({
            type: "INIT",
            slotCount: cur.slotCount,
            seatCount: cur.seatCount,
            names: cur.names,
          });
          return;
        }
        case "DEBUG_DRAIN_DECK":
          dispatch({ type: "DEBUG_DRAIN_DECK" });
          return;
        case "DEBUG_FORCE_END_GAME":
          dispatch({ type: "DEBUG_FORCE_END_GAME" });
          return;
      }
    },
    [dispatch, doRollDice, commitAndRoll],
  );

  const publicState = useMemo<PublicState>(
    () => toPublicState(state, seatMap, 0, "solo-game", [], []),
    [state, seatMap],
  );

  return {
    publicState,
    onIntent,
    events,
    mySeat: 0,
    roomId: "solo",
    visitorId: "solo-you",
    gameId: "solo-game",
    rollCommit,
    statsSettleBy: state.settleBy,
    statsSettleToken: state.settleToken,
    level,
    setLevel,
  };
}
