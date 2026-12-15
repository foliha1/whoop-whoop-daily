// ============================================================================
// useDailyGame — drives the daily puzzle's phase sequence and clock.
//
// The daily runs on its own tiny machine (src/lib/dailyEngine.ts), NOT on the
// full game engine: no draw pile, no refills, no re-rolls, no bot. This hook
// owns timing (start gate, study countdown, three rolls, peek window, clock
// ticks) and the one-attempt-per-day persistence.
// ============================================================================

import { saveArchiveRecord } from "@/lib/dailyArchive";
import { pushArchiveReplay } from "@/lib/archiveSync";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  canPeek as canPeekNow,
  currentRoll,
  dailyReducer,
  initDailyState,
  liveElapsedMs,
  PEEK_MS,
  STUDY_MS,
  type DailyPhase,
  type DailyRoll,
  type DailyState,
} from "@/lib/dailyEngine";
import { DAILY_ROLL_HERO_MS } from "@/components/DailyRoundIntro";
import { DEFAULT_STUDY_LEVEL, normalizeStudyLevel, studyMsFor, type StudyLevel } from "@/lib/studyLevels";
import { pickTumbleSeed } from "@/lib/rolls";
import {
  resolveDailyContext,
  loadDailyResult,
  saveDailyResult,
  type DailyResult,
  type DailyOverride,
} from "@/lib/daily";
import {
  fetchFirstAttempt,
  saveDailyResultOutcome,
  markDailyOutbox,
  clearDailyOutbox,
  hasDailyOutbox,
  startDailyRunTicket,
  type FirstAttempt,
} from "@/lib/dailyResults";
import { buildForfeitResult, runInProgress } from "@/lib/dailyForfeit";
import { umbrellaOn } from "@/lib/launch";
import { currentRecordOwner, getSessionEmail, getSessionUserId, isDeviceLinkedHint, onAccountChange, whenAccountReady } from "@/lib/account";
import {
  DAILY_MATCH_SETTLE_MS,
  WRONG_ANIM_MS as WRONG_TREATMENT_MS,
} from "@/lib/animationTiming";


export const DEAL_MS = 700;      // deal-in settles before the reveal
const FLIP_MS = 500;      // card flip duration (matches GameCard)
// The Daily's wrong pair is already on screen when it shakes, so its window is
// the treatment alone — not multiplayer's reveal + hold + treatment total.
const WRONG_ANIM_MS = WRONG_TREATMENT_MS;
const MATCH_ANIM_MS = DAILY_MATCH_SETTLE_MS;
const WHOOPED_PAUSE_MS = 1200; // beat after a Whooped round before the next roll


export interface UseDailyGameResult {
  state: DailyState;
  phase: DailyPhase;
  /** Seconds remaining in the study window, rounded up (10 → 1). */
  studyRemaining: number;
  /** Seconds remaining in the Peek window, rounded up (5 → 1); 0 when closed. */
  peekRemaining: number;
  /** Live run time in ms. Tracked silently, never scored. */
  elapsedMs: number;
  roll: DailyRoll;
  tumbleSeed: number;
  seed: string;
  puzzleNumber: number;
  result: DailyResult | null;
  /** True once the finished run has been persisted. Gates the streak read. */
  resultSaved: boolean;
  /** True while the mount-time cross-device first-attempt check is unresolved. */
  checkingResult: boolean;
  /** Today's game is kept on this device until the player signs in to save it. */
  needsSignInToSave: boolean;
  alreadyPlayed: boolean;
  /** True when ?debug=1 disables the one-attempt-per-day lock. */
  debugBypass: boolean;
  /** True on /daily/archive/N: a past puzzle replayed, never saved or scored. */
  archive: boolean;
  /** True before launch day: the daily is gated, unplayable and never persisted. */
  preLaunch: boolean;
  /** Which debug override (if any) produced the seed/date in play. */
  debugOverride: DailyOverride;
  /** `YYYY-MM-DD` of the effective (possibly shifted) date. */
  dateKey: string;
  /** True when the single peek can be taken right now. */
  canPeek: boolean;

  start: (level?: StudyLevel) => void;
  /** Study level locked in at Start (Look until then). */
  studyLevel: StudyLevel;
  select: (idx: number) => void;
  peek: () => void;
  /**
   * An email was just entered or restored. If it already has today's result
   * from another browser, that first attempt replaces this run and nothing
   * from here is submitted.
   */
  recheckEmail: (email: string) => Promise<void>;
  /**
   * Umbrella ON: end a started run now. Saves today's first attempt with the
   * unfinished rounds unsolved and returns true; false when nothing to save.
   */
  forfeit: () => boolean;
}

/** How long Play waits on the already-played check before dealing anyway. */
const FIRST_ATTEMPT_WAIT_MS = 3000;

/** A stored first attempt, in the shape the result screen reads. */
export function firstAttemptToResult(
  row: FirstAttempt,
  seed: string,
  attributes: DailyResult["attributes"]
): DailyResult {
  return {
    seed,
    puzzleNumber: row.puzzle_number,
    attributes,
    elapsedMs: row.elapsed_ms,
    roundsSolved: row.rounds_solved,
    totalMisses: row.total_misses,
    roundEvents: (row.round_events ?? []) as DailyResult["roundEvents"],
    peekUsed: row.peek_used,
    // The server knows the round from the player's peek_used event (0072);
    // older servers send none, and the results then show no round marker.
    peekRound:
      row.peek_used && typeof row.peek_round === "number" && row.peek_round >= 1 && row.peek_round <= 3
        ? row.peek_round
        : null,
    failed: row.rounds_solved === 0,
    completedAt: row.created_at,
    studyLevel: normalizeStudyLevel(row.study_level),
  };
}

export function useDailyGame(): UseDailyGameResult {
  // Single source of truth for the date, seed and puzzle number in play.
  // Testing-only: ?debug=1 ignores (and never writes) the daily lock.
  const ctx = useMemo(() => resolveDailyContext(), []);
  const { seed, puzzleNumber, dateKey } = ctx;
  // Archive replays follow the debug path: no lock, nothing saved or sent.
  const debugBypass = ctx.debug || ctx.archive;
  const stored = useMemo(
    () => (debugBypass ? null : loadDailyResult(seed)),
    [seed, debugBypass]
  );

  const [state, dispatch] = useReducer(
    dailyReducer,
    seed,
    (s: string) => initDailyState(s)
  );
  const [tumbleSeed] = useState(() => pickTumbleSeed());
  const [result, setResult] = useState<DailyResult | null>(stored);
  // True once the finished run has been persisted (locally + remotely, or
  // skipped in debug). Gates the streak read so today counts.
  const [resultSaved, setResultSaved] = useState(stored !== null);
  const [needsSignInToSave, setNeedsSignInToSave] = useState(() => hasPendingSave(puzzleNumber));
  // Retry a kept game once the player is signed in again.
  useEffect(() => {
    if (!needsSignInToSave) return;
    const retry = () => {
      const r = resultRef.current;
      if (!r || !getSessionUserId()) return;
      void saveDailyResultOutcome(r).then((outcome) => {
        // No server answer: keep the prompt and try again on the next change.
        if (outcome === "retryable") return;
        // Refused again as a repeat means the account already has today's
        // first attempt; either way the prompt is done.
        clearPendingSave(puzzleNumber);
        clearDailyOutbox(puzzleNumber);
        setNeedsSignInToSave(false);
        if (outcome === "stored") saveDailyResult(r, currentRecordOwner());
      });
    };
    retry();
    return onAccountChange(() => retry());
  }, [needsSignInToSave, puzzleNumber]);
  const [alreadyPlayed, setAlreadyPlayed] = useState(stored !== null);
  // Set once a first attempt from another browser has been adopted: from then
  // on this browser never submits a result for today.
  const adoptedRef = useRef(false);
  const checkRef = useRef<Promise<void> | null>(null);
  const resultRef = useRef<DailyResult | null>(stored);
  resultRef.current = result;

  const adopt = useCallback(
    (row: FirstAttempt) => {
      const r = firstAttemptToResult(
        row,
        seed,
        initDailyState(seed).rolls.map((x) => x.attribute)
      );
      adoptedRef.current = true;
      // Fetched for the signed-in account, so it leaves with the account.
      saveDailyResult(r, currentRecordOwner());
      setResult(r);
      setAlreadyPlayed(true);
      setResultSaved(true);
    },
    [seed]
  );

  // A browser that knows the player's email asks the server before dealing.
  const checkEmail = useCallback(
    async (email: string | null, onlyOthers: boolean) => {
      if (!email || debugBypass || ctx.preLaunch) return;
      const row = await fetchFirstAttempt(puzzleNumber, email);
      if (!row) return;
      if (onlyOthers && row.is_mine) {
        // This browser's own run now belongs to the signed-in account, so
        // re-stamp it; it must leave the device with the account on sign-out.
        if (resultRef.current) saveDailyResult(resultRef.current, currentRecordOwner());
        return;
      }
      adopt(row);
    },
    [adopt, debugBypass, ctx.preLaunch, puzzleNumber]
  );

  const [checkingResult, setCheckingResult] = useState(
    stored === null && !debugBypass && !ctx.preLaunch,
  );
  useEffect(() => {
    if (stored !== null || debugBypass || ctx.preLaunch) return;
    let live = true;
    const pending = whenAccountReady().then((e) => checkEmail(e, false));
    checkRef.current = pending;
    void pending.finally(() => {
      if (live) setCheckingResult(false);
    });
    return () => { live = false; };
    // Mount-time restoration only; later email checks use recheckEmail.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [studyLevel, setStudyLevel] = useState<StudyLevel>(DEFAULT_STUDY_LEVEL);

  // ---- phase sequence: (start gate) deal → study → hide → roll → play ----
  useEffect(() => {
    if (state.phase !== "DEAL") return;
    const t = setTimeout(() => dispatch({ type: "REVEAL" }), DEAL_MS);
    return () => clearTimeout(t);
  }, [state.phase]);

  useEffect(() => {
    if (state.phase !== "STUDY") return;
    const t = setTimeout(() => dispatch({ type: "HIDE" }), studyMsFor(studyLevel));
    return () => clearTimeout(t);
    // studyLevel is locked before DEAL, so it never changes during STUDY.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  // HIDE is entered both after the study window and after each round ends.
  // A solved round holds for the whole match sequence (reveal → hold → ghost)
  // so the next round intro only opens once the pair has left the board.
  useEffect(() => {
    if (state.phase !== "HIDE") return;
    const delay =
      state.roundIndex === 1
        ? FLIP_MS
        : state.matchedPair.length > 0
        ? MATCH_ANIM_MS
        : WHOOPED_PAUSE_MS / 2;
    const t = setTimeout(() => dispatch({ type: "ROLL_START" }), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.roundIndex]);


  useEffect(() => {
    if (state.phase !== "ROLL") return;
    const t = setTimeout(
      () => dispatch({ type: "PLAY_START", at: Date.now() }),
      DAILY_ROLL_HERO_MS
    );
    return () => clearTimeout(t);
  }, [state.phase]);

  // ---- Whooped round: show the answer, then advance ----
  useEffect(() => {
    if (state.phase !== "WHOOPED") return;
    const t = setTimeout(
      () => dispatch({ type: "ROUND_END", at: Date.now() }),
      WHOOPED_PAUSE_MS
    );
    return () => clearTimeout(t);
  }, [state.phase, state.roundIndex]);

  // ---- peek window ----
  useEffect(() => {
    if (!state.peeking) return;
    const t = setTimeout(() => dispatch({ type: "PEEK_END" }), PEEK_MS);
    return () => clearTimeout(t);
  }, [state.peeking]);

  // ---- peek countdown ----
  const [peekRemaining, setPeekRemaining] = useState(0);
  useEffect(() => {
    if (!state.peeking) {
      setPeekRemaining(0);
      return;
    }
    const start = Date.now();
    setPeekRemaining(Math.ceil(PEEK_MS / 1000));
    const id = setInterval(() => {
      const left = Math.max(0, PEEK_MS - (Date.now() - start));
      setPeekRemaining(Math.ceil(left / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [state.peeking]);

  // ---- study countdown ----
  const [studyRemaining, setStudyRemaining] = useState(
    Math.ceil(STUDY_MS / 1000)
  );
  useEffect(() => {
    if (state.phase !== "STUDY") return;
    const start = Date.now();
    const ms = studyMsFor(studyLevel);
    setStudyRemaining(Math.ceil(ms / 1000));
    const id = setInterval(() => {
      const left = Math.max(0, ms - (Date.now() - start));
      setStudyRemaining(Math.ceil(left / 1000));
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  // ---- running clock (paused whenever startedAt is null, e.g. during rolls) ----
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.phase !== "PLAY") return;
    let raf = 0;
    const tick = () => {
      setNow(Date.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.phase]);

  const elapsedMs = liveElapsedMs(state, now);

  // ---- animation cleanup ----
  useEffect(() => {
    if (state.wrongPair.length === 0) return;
    const t = setTimeout(() => dispatch({ type: "CLEAR_WRONG" }), WRONG_ANIM_MS);
    return () => clearTimeout(t);
  }, [state.wrongToken, state.wrongPair.length]);

  useEffect(() => {
    if (state.matchedPair.length === 0) return;
    // Cleared just after the round advances so the HIDE timer above never
    // re-reads an emptied pair mid-sequence.
    const t = setTimeout(() => dispatch({ type: "CLEAR_MATCH" }), MATCH_ANIM_MS + 50);
    return () => clearTimeout(t);
  }, [state.matchedPair.length, state.roundIndex]);


  // ---- auto-resolve once two cards are picked ----
  const resolveRef = useRef(0);
  useEffect(() => {
    if (state.phase !== "PLAY" || state.selected.length !== 2) return;
    const token = ++resolveRef.current;
    const t = setTimeout(() => {
      if (resolveRef.current === token) {
        dispatch({ type: "RESOLVE", at: Date.now() });
      }
    }, 450);
    return () => clearTimeout(t);
  }, [state.phase, state.selected.length]);

  // ---- persist the run, once ----
  useEffect(() => {
    if (result !== null || adoptedRef.current) return;
    if (state.phase !== "DONE" || state.elapsedMs === null) return;
    const finished: DailyResult = {
      seed,
      puzzleNumber,
      attributes: state.rolls.map((r) => r.attribute),
      elapsedMs: state.elapsedMs,
      roundsSolved: state.roundsSolved,
      totalMisses: state.totalMisses,
      roundEvents: state.roundEvents,
      peekUsed: state.peekUsed,
      studyLevel,
      peekRound: state.peekRound,
      failed: state.failed,
      completedAt: new Date().toISOString(),
      ...(ctx.archive ? { archive: true } : null),
    };
    if (ctx.preLaunch) {
      // Gated: nothing is written locally or remotely before launch day.
      setResult(finished);
      return;
    }
    if (!debugBypass) {
      saveDailyResult(finished, currentRecordOwner());
      markDailyOutbox(puzzleNumber);
      // Fire-and-forget: the result screen never waits on the network. The
      // streak read is gated on this settling so it counts today's run.
      void saveDailyResultOutcome(finished).then((outcome) => {
        // No server answer: keep the run queued; the outbox resends it.
        if (outcome !== "retryable") clearDailyOutbox(puzzleNumber);
        // A signed-out save into a browser still linked to an account (an
        // expired session) is refused by the server. Keep the game on this
        // device and ask the player to sign in; it is retried after sign-in.
        if (outcome === "refused" && !getSessionUserId() && isDeviceLinkedHint()) {
          markPendingSave(puzzleNumber);
          setNeedsSignInToSave(true);
        }
        setResultSaved(true);
      });
    } else {
      // Archive: only a device-side mark for the archive calendar.
      if (ctx.archive) {
        const record = {
          roundsSolved: finished.roundsSolved,
          totalMisses: finished.totalMisses,
          roundEvents: finished.roundEvents,
          peekRound: finished.peekUsed ? finished.peekRound : null,
          at: finished.completedAt,
        };
        saveArchiveRecord(puzzleNumber, record);
        // Also on the account, so every device's calendar shows it (Felix, 14 Dec 2026).
        void pushArchiveReplay(puzzleNumber, record);
      }
      setResultSaved(true);
    }
    setResult(finished);

  }, [
    state.phase,
    state.elapsedMs,
    state.rolls,
    state.roundsSolved,
    state.totalMisses,
    state.roundEvents,
    state.peekUsed,
    state.peekRound,
    state.failed,
    result,
    seed,
    puzzleNumber,
    debugBypass,
    ctx.preLaunch,
  ]);

  // ---- leaving mid-run (umbrella ON) ----
  const stateRef = useRef(state);
  stateRef.current = state;
  const forfeit = useCallback((): boolean => {
    const s = stateRef.current;
    if (resultRef.current !== null || adoptedRef.current || !runInProgress(s)) return false;
    const left = buildForfeitResult(s, seed, puzzleNumber);
    resultRef.current = left;
    if (ctx.preLaunch) return false;
    if (debugBypass) {
      setResult(left);
      setResultSaved(true);
      return true;
    }
    // Local first: synchronous, so it survives the page going away.
    saveDailyResult(left, currentRecordOwner());
    markForfeitPending(puzzleNumber);
    markDailyOutbox(puzzleNumber);
    void saveDailyResultOutcome(left).then((outcome) => {
      if (outcome === "retryable") return; // stays queued for the next visit
      clearForfeitPending(puzzleNumber);
      clearDailyOutbox(puzzleNumber);
      if (outcome === "refused" && !getSessionUserId() && isDeviceLinkedHint()) markPendingSave(puzzleNumber);
    });
    setResult(left);
    setAlreadyPlayed(true);
    setResultSaved(true);
    return true;
  }, [seed, puzzleNumber, ctx.preLaunch, debugBypass]);

  // Closing the tab or app mid-run follows the same rule where the browser
  // delivers pagehide. The local save is synchronous; the remote write is
  // best effort and retried on the next visit (below).
  useEffect(() => {
    const onHide = () => {
      if (umbrellaOn()) forfeit();
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [forfeit]);

  // Outbox: a run whose save never got a server answer is resent on the next
  // visit and whenever the connection comes back, until the server answers.
  useEffect(() => {
    if (debugBypass) return;
    let sending = false;
    const flush = () => {
      const r = resultRef.current;
      if (sending || !r || r.puzzleNumber !== puzzleNumber) return;
      if (!hasDailyOutbox(puzzleNumber) && !hasForfeitPending(puzzleNumber)) return;
      if (hasPendingSave(puzzleNumber)) return; // waits for sign-in instead
      sending = true;
      void saveDailyResultOutcome(r).then((outcome) => {
        sending = false;
        if (outcome === "retryable") return;
        clearDailyOutbox(puzzleNumber);
        clearForfeitPending(puzzleNumber);
        if (outcome === "refused" && !getSessionUserId() && isDeviceLinkedHint()) {
          markPendingSave(puzzleNumber);
          setNeedsSignInToSave(true);
        }
      });
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [puzzleNumber, debugBypass]);

  // The gate is enforced here too, so no path can start a pre-launch run.
  // A pending already-played check is awaited (briefly) so a known player's
  // board is never dealt when their first attempt already exists.
  const start = useCallback((level?: StudyLevel) => {
    if (ctx.preLaunch) return;
    // The server's run ticket (never under debug, which saves nothing).
    if (!debugBypass && state.phase === "READY") void startDailyRunTicket(puzzleNumber);
    // Locked here: the level cannot change once the run is dealt.
    if (state.phase === "READY") setStudyLevel(normalizeStudyLevel(level ?? DEFAULT_STUDY_LEVEL));
    const pending = checkRef.current;
    if (!pending) {
      dispatch({ type: "START" });
      return;
    }
    const timeout = new Promise<void>((r) => setTimeout(r, FIRST_ATTEMPT_WAIT_MS));
    void Promise.race([pending, timeout]).then(() => {
      if (!adoptedRef.current) dispatch({ type: "START" });
    });
  }, [ctx.preLaunch, state.phase, debugBypass, puzzleNumber]);
  const recheckEmail = useCallback(
    (email: string) => {
      // This browser's own saved run is fine to keep; anything else wins.
      const p = checkEmail(email, resultRef.current !== null);
      checkRef.current = p;
      return p;
    },
    [checkEmail]
  );
  const select = useCallback((idx: number) => dispatch({ type: "SELECT", idx }), []);
  const peek = useCallback(() => dispatch({ type: "PEEK" }), []);

  return {
    state,
    phase: state.phase,
    studyRemaining,
    peekRemaining,
    elapsedMs,
    roll: currentRoll(state),
    tumbleSeed,
    seed,
    puzzleNumber,
    result,
    resultSaved,
    checkingResult,
    needsSignInToSave,
    alreadyPlayed,
    debugBypass: ctx.debug,
    archive: ctx.archive,
    preLaunch: ctx.preLaunch,
    debugOverride: ctx.override,
    dateKey,
    canPeek: canPeekNow(state),

    start,
    studyLevel,
    select,
    peek,
    recheckEmail,
    forfeit,
  };
}

const forfeitKey = (n: number) => `ww_daily_forfeit_pending_${n}`;
function markForfeitPending(n: number): void {
  try { localStorage.setItem(forfeitKey(n), "1"); } catch { /* ignore */ }
}
function hasForfeitPending(n: number): boolean {
  try { return localStorage.getItem(forfeitKey(n)) === "1"; } catch { return false; }
}
function clearForfeitPending(n: number): void {
  try { localStorage.removeItem(forfeitKey(n)); } catch { /* ignore */ }
}

const pendingKey = (n: number) => `ww_daily_pending_save_${n}`;
function markPendingSave(n: number): void {
  try { localStorage.setItem(pendingKey(n), "1"); } catch { /* ignore */ }
}
function hasPendingSave(n: number): boolean {
  try { return localStorage.getItem(pendingKey(n)) === "1"; } catch { return false; }
}
function clearPendingSave(n: number): void {
  try { localStorage.removeItem(pendingKey(n)); } catch { /* ignore */ }
}
