import React, { useEffect, useState } from "react";
import { DEFAULT_STUDY_LEVEL, type StudyLevel } from "@/lib/studyLevels";
import { DAILY_100_NUMBER, dailyTitle, hasDaily100Keepsake } from "@/lib/daily100";
import { useLocation, useNavigate } from "react-router-dom";
import HomeControl from "@/components/HomeControl";
import DailyStatusBar, { peekButtonStyle } from "@/components/DailyStatusBar";
import DailyLeaveDialog from "@/components/DailyLeaveDialog";
import DailyStartDialog from "@/components/DailyStartDialog";
import LevelsAnnouncement, { shouldShowLevelsNote } from "@/components/LevelsAnnouncement";
import { runInProgress } from "@/lib/dailyForfeit";
import { Helmet } from "react-helmet-async";
import GameCard from "@/components/GameCard";
import DailyMissTracker from "@/components/DailyMissTracker";
import DailyFrame from "@/components/DailyFrame";
import DailyHowToSteps, { hasSeenHowTo } from "@/components/DailyHowToSteps";
import DailyRoundIntro, { DAILY_FADE_IN_MS } from "@/components/DailyRoundIntro";
import DailyMatchGhost, { type GhostCard } from "@/components/DailyMatchGhost";
import DailyScreenFade from "@/components/DailyScreenFade";
import CardFlipLoader from "@/components/CardFlipLoader";
import DailyPreLaunchSignup from "@/components/DailyPreLaunchSignup";
import { useSubscriberStatus } from "@/hooks/useSubscriberStatus";
import { useDailyGame, DEAL_MS } from "@/hooks/useDailyGame";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useIsMobile } from "@/hooks/use-mobile";
import { DAILY_ROUNDS, MISSES_PER_ROUND } from "@/lib/dailyEngine";
import { formatDailyShare } from "@/lib/daily";
import { preloadDailyBoardArt, preloadEssentialGameArt, preloadGameArt } from "@/lib/preloadArt";
import { afterPaintIdleOrInteraction } from "@/lib/deferredWork";
import { flushDailyEvents, noteInviteLanding, setDailyTrackingEnabled, trackDaily } from "@/lib/dailyEvents";
import { useDailyStreakState } from "@/hooks/useDailyStreak";
import { useDailyProfile } from "@/hooks/useDailyProfile";
import { useWhoopPointsState } from "@/hooks/useWhoopPoints";
import { badgeArt, formatPointsChange } from "@/lib/whoopTiers";
import { runDailyEndSequence } from "@/lib/dailyEndSequence";
import { DEAL_LAND_MS, DEAL_MOVE_MS, DEAL_STAGGER_MS, DAILY_MATCH_HOLD_MS, DAILY_MATCH_REVEAL_MS, GREAT_MATCH_DELAY_MS, PLAY_ART_WAIT_CEILING_MS, UI_REVISIT_MS } from "@/lib/animationTiming";
import { hapticError, hapticSuccess, hapticTap } from "@/lib/haptics";
import { playCorrect, playDeal, playDeselect, playDiceRoll, playFlip, playPeek, playReveal, playRoundAdvance, playSelect, playStart, playTick, playWhoopCall, playWrong, startTheme, stopTheme, leaveThemeZone, prewarmTheme, unlockAudio } from "@/lib/sounds";
import { screenMusic } from "@/lib/screenMusic";
import { COLORS, RADIUS, SPACE, FONT_WEIGHT_UI } from "@/lib/tokens";
import { useUmbrella } from "@/lib/launch";
import { BURST_LIFETIME_MS } from "@/components/DailyMilestoneConfetti";
import WhoopScoreAnnouncement, { isReturningScorePlayer, hasEarlierDailyResult, hasSeenScoreAnnouncement, SCORE_ANNOUNCEMENT } from "@/components/WhoopScoreAnnouncement";
import { fetchDailyResults } from "@/lib/dailyResults";
import { setSpookGhostPaused } from "@/components/SpookGhost";
import { getSubscribedEmail } from "@/lib/dailySubscribe";
import { isMilestonePreview, isMilestoneStreak } from "@/lib/dailyMilestone";
import { COUNTDOWN_RED_FROM, ATTR_LABEL, BLOCK_STAGGER_MS, BLOCK_IN_MS, RESULT_BLOCK } from "@/lib/dailyPageConstants";
import { DailyResultCard } from "@/components/daily/DailyResultCard";
import BadgeUnlockMoment from "@/components/BadgeUnlockMoment";
import { useNewBadges } from "@/hooks/useNewBadges";
import { hasShownUnlock, markUnlockShown, unlockPreview } from "@/lib/newBadges";
import { badgeName } from "@/lib/badgeCatalog";
import { DailyReadyScreen } from "@/components/daily/DailyReadyScreen";
import { DailyBoard, BOARD_COLS } from "@/components/daily/DailyBoard";
import { tr } from "@/lib/i18n";
import { ARCHIVE_BG, ARCHIVE_PATH, archiveDayLabel, useArchiveTone } from "@/lib/dailyArchive";
import ArchiveTag from "@/components/daily/ArchiveTag";

const MissTracker = DailyMissTracker;

const DailyPage: React.FC = () => {
  useBodyScrollLock();
  const mobile = useIsMobile();
  const umbrella = useUmbrella();

  const daily = useDailyGame();
  const { state, phase } = daily;
  const navigate = useNavigate();
  const location = useLocation();
  const openResultRequested =
    (location.state as { wwOpenResult?: boolean } | null)?.wwOpenResult === true;
  const [leaveOpen, setLeaveOpen] = useState(false);
  const todayArtReady = React.useRef<Promise<void>>(Promise.resolve());
  const todayArtSources = React.useMemo(
    () => state.grid.flatMap((card) => card ? [card.svgPath] : []),
    // The seeded opening grid is immutable until play starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [daily.seed],
  );
  useEffect(() => {
    void preloadEssentialGameArt();
    let resolveReady = () => undefined;
    todayArtReady.current = new Promise<void>((resolve) => { resolveReady = resolve; });
    const cancel = afterPaintIdleOrInteraction(() => {
      void preloadDailyBoardArt(todayArtSources).then(resolveReady);
    });
    return () => { cancel(); resolveReady(); };
  }, [todayArtSources]);
  useEffect(() => {
    if (phase === "READY") return;
    preloadGameArt();
  }, [phase]);
  // Which How to Play mode is open: the first-run gate, or the reference chip.
  const [howTo, setHowTo] = useState<"gate" | "reference" | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState(() => hasSeenHowTo());
  const [showResult, setShowResult] = useState(false);
  // Pre-launch only: the signup overlay, opened from the ready-screen CTA.
  const [preLaunchSignup, setPreLaunchSignup] = useState(false);
  const notifyRef = React.useRef<HTMLButtonElement>(null);
  // Nothing is recorded under ?debug=1, same rule as daily_results.
  setDailyTrackingEnabled(!daily.debugBypass && !daily.archive);
  // The archive wears its own cooler background (Felix, 12 Dec 2026).
  useArchiveTone(daily.archive);
  // Single entry point for beginning a run: the play CTA and the stepper's
  // Start / Skip / Play controls all route through here.
  // True while a Play tap is waiting on board art: the CTA shows its
  // loading label so the tap never looks ignored.
  const [playWaiting, setPlayWaiting] = useState(false);
  const startingRef = React.useRef(false);
  const startRun = React.useCallback((level: StudyLevel = DEFAULT_STUDY_LEVEL) => {
    if (startingRef.current || daily.phase !== "READY") return;
    startingRef.current = true;
    setPlayWaiting(true);
    // Wait for today's art, but never longer than the ceiling — the images
    // are already requested, so a late decode beats a stalled button.
    void Promise.race([
      todayArtReady.current,
      new Promise<void>((resolve) => setTimeout(resolve, PLAY_ART_WAIT_CEILING_MS)),
    ]).then(() => {
      setPlayWaiting(false);
      // No start cue here: the start note and the deal play when the board
      // deals in (see the deal-cue effect). Start only turns the cards up.
      trackDaily("run_started", { puzzleNumber: daily.puzzleNumber, props: { study_level: level } });
      daily.start(level);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily.start, daily.phase, daily.puzzleNumber]);

  // The Spook ghost never floats over a run in progress: it ducks out the
  // moment Start is pressed (playWaiting) and stays away through the deal
  // until the results screen. The unpause lives in an unmount-only cleanup
  // so the phase transitions inside a run never briefly wake it.
  useEffect(() => {
    const runActive =
      playWaiting ||
      phase === "DEAL" || phase === "STUDY" || phase === "HIDE" ||
      phase === "ROLL" || phase === "PLAY" || phase === "WHOOPED";
    setSpookGhostPaused(runActive);
  }, [phase, playWaiting]);
  useEffect(() => () => setSpookGhostPaused(false), []);

  // True while the round intro overlay is up: taps stay locked.
  const [introUp, setIntroUp] = useState(false);
  // Bumped after an email signup: the server can now fold in rows linked to
  // that address, so the streak and stats are re-read.
  const [profileKey, setProfileKey] = useState(0);
  const bumpProfile = React.useCallback(() => setProfileKey((k) => k + 1), []);
  // Local flag first, then a server check by visitor id: a cleared browser is
  // still recognised, and the local flag/email are repopulated for next time.
  const { subscribed, email: knownEmail, markLocal, forgetLocal } =
    useSubscriberStatus(() => {
      bumpProfile();
      const found = getSubscribedEmail();
      if (found) void daily.recheckEmail(found);
    });
  // Streak appears on the ready screen; result-only reads wait until today's
  // result has saved, then re-read so today's play is included.
  const { streak, loading: streakLoading } = useDailyStreakState(
    daily.puzzleNumber,
    // Archive replays have no streak to show.
    !daily.archive,
    profileKey * 2 + Number(daily.resultSaved),
  );
  // Archive replays are never saved, so there is no score, rank or badge to read.
  const resultsDataReady = daily.result !== null && daily.resultSaved && !daily.archive;
  const { percentile } = useDailyProfile(
    daily.puzzleNumber,
    resultsDataReady,
    profileKey
  );
  // Same gate as the streak: the total is read only after the run is written,
  // so "+4 today" is the effect of today's game, not yesterday's standing.
  // "Today" is the puzzle just played, not the server's UTC day.
  const { points: whoop, loading: pointsLoading } = useWhoopPointsState(resultsDataReady, profileKey, daily.dateKey);

  // New badges (Felix, 11 Dec 2026: a 30-day streak badge went unnoticed).
  // Read after the run is saved and scored; the unlock moment plays before
  // the results the first time, and the results + share image show them too.
  const newBadges = useNewBadges({
    ready: resultsDataReady && !pointsLoading,
    puzzleDate: daily.dateKey,
    whoop,
    refreshKey: profileKey,
  });
  const newBadgeKeys = newBadges.status === "done" ? newBadges.keys : [];

  // -------------------------------------------------------------------------
  // Instrumentation. Read-only observers of the engine: nothing here changes
  // a phase, a timer or a render, and every write is queued and swallowed.
  // -------------------------------------------------------------------------
  const puzzleNumber = daily.puzzleNumber;
  const readyLoggedRef = React.useRef(false);
  useEffect(() => {
    if (readyLoggedRef.current) return;
    readyLoggedRef.current = true;
    trackDaily("ready_viewed", { puzzleNumber });
  }, [puzzleNumber]);

  // Arrived from an invite link? Recorded once per browser, props only.
  useEffect(() => {
    noteInviteLanding();
  }, []);


  // Per-round outcome, derived from the round's mark list.
  const roundsLoggedRef = React.useRef<Set<number>>(new Set());
  useEffect(() => {
    state.roundEvents.forEach((events, i) => {
      const round = i + 1;
      if (roundsLoggedRef.current.has(round)) return;
      const misses = events.filter((m) => m === "MISS").length;
      if (events.includes("SOLVE")) {
        roundsLoggedRef.current.add(round);
        trackDaily("round_solved", { puzzleNumber, props: { round, misses } });
      } else if (misses >= MISSES_PER_ROUND) {
        roundsLoggedRef.current.add(round);
        trackDaily("round_failed", { puzzleNumber, props: { round, misses } });
      }
    });
  }, [state.roundEvents, puzzleNumber]);

  const peekLoggedRef = React.useRef(false);
  useEffect(() => {
    if (!state.peekUsed || peekLoggedRef.current) return;
    peekLoggedRef.current = true;
    trackDaily("peek_used", { puzzleNumber, props: { round: state.peekRound } });
  }, [state.peekUsed, state.peekRound, puzzleNumber]);

  // A run is "in progress" from the first deal until the engine reaches DONE.
  const runOpenRef = React.useRef(false);
  const runClosedRef = React.useRef(false);
  useEffect(() => {
    if (phase !== "READY" && phase !== "DONE") runOpenRef.current = true;
  }, [phase]);

  useEffect(() => {
    if (phase !== "DONE" || runClosedRef.current) return;
    if (!runOpenRef.current) return;
    runClosedRef.current = true;
    runOpenRef.current = false;
    trackDaily("run_finished", {
      puzzleNumber,
      props: {
        roundsSolved: state.roundsSolved,
        totalMisses: state.totalMisses,
        study_level: daily.studyLevel,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state.roundsSolved, state.totalMisses, puzzleNumber]);

  // Left mid-run: the number that says whether the game is too hard.
  useEffect(() => {
    const abandon = () => {
      if (!runOpenRef.current || runClosedRef.current) return;
      runClosedRef.current = true;
      trackDaily("run_abandoned", {
        puzzleNumber,
        props: {
          round: state.roundIndex,
          roundsSolved: state.roundsSolved,
          totalMisses: state.totalMisses,
          study_level: daily.studyLevel,
        },
      });
      void flushDailyEvents();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") abandon();
    };
    window.addEventListener("pagehide", abandon);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", abandon);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [puzzleNumber, state.roundIndex, state.roundsSolved, state.totalMisses]);

  // Reloading or closing mid-run ends today's one attempt (see dailyForfeit.ts).
  // Browsers that honour it ask first, so an accidental swipe or refresh on
  // desktop does not cost the day. Phones mostly ignore it; the Leave dialog covers them.
  const runLive = umbrella && !daily.archive && daily.result === null && runInProgress(state);
  useEffect(() => {
    if (!runLive) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [runLive]);

  // --- correct-match ghost layer ---------------------------------------
  // The engine empties the solved slots the instant the claim resolves, so the
  // reward is played by copies pinned over the slots the pair just left. The
  // capture effect is declared BEFORE the board bookkeeping effect below so it
  // still sees the pre-removal board and the slots' live rects.
  const [ghost, setGhost] = useState<GhostCard[]>([]);
  // The end-of-run chain awaits the ghost layer instead of guessing at timers:
  // `awaitSettle` resolves the moment the success sequence has finished, so the
  // final reveal can never start while the pair is still celebrating.
  const settleResolveRef = React.useRef<(() => void) | null>(null);
  const settleDoneRef = React.useRef(false);
  const awaitSettle = React.useCallback(
    () =>
      settleDoneRef.current
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            settleResolveRef.current = resolve;
          }),
    []
  );

  const [finalReveal, setFinalReveal] = useState(false);
  const slotRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const boardRef = React.useRef(state.grid);

  useEffect(() => {
    if (state.matchedPair.length !== 2) return;
    const copies = state.matchedPair.flatMap<GhostCard>((i) => {
      const el = slotRefs.current[i];
      const card = boardRef.current[i];
      if (!el || !card) return [];
      const r = el.getBoundingClientRect();
      return [{
        key: `${state.roundIndex}-${i}`,
        card,
        rect: { top: r.top, left: r.left, width: r.width, height: r.height },
      }];
    });
    if (copies.length) {
      settleDoneRef.current = false;
      setGhost(copies);
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.matchedPair.length, state.roundIndex]);

  useEffect(() => {
    boardRef.current = state.grid;
  }, [state.grid]);

  // --- sound + haptic cues, driven off phase / counters ---
  // Safety net: any first gesture anywhere on the page unlocks audio, in case
  // the run was started from something other than the Play button.
  const [audioReady, setAudioReady] = useState(false);
  useEffect(() => {
    const on = () => { unlockAudio(); setAudioReady(true); };
    window.addEventListener("pointerdown", on, { once: true });
    window.addEventListener("keydown", on, { once: true });
    return () => {
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", on);
    };
  }, []);

  useEffect(() => {
    let diceTimer: ReturnType<typeof setTimeout> | undefined;
    // The deal itself is cued where the board deals in (see the deal-cue
    // effect below). STUDY is the whole board turning face up.
    if (phase === "STUDY") playReveal();
    if (phase === "ROLL") {
      // The intro fades up first and only then starts the tumble, so the dice
      // cue waits for the tumble's first frame instead of the phase edge.
      diceTimer = setTimeout(() => playDiceRoll(), DAILY_FADE_IN_MS);
    }
    // HIDE is the end of a round (roundIndex has already advanced) except the
    // first time, where it is the cards going face down after the study window.
    if (phase === "HIDE") {
      if (state.roundIndex === 1) playFlip();
      // Round-end marker. It lives here, not on ROLL, so it never collides
      // with the dice roll of the next intro.
      else playRoundAdvance();
    }
    return () => { if (diceTimer) clearTimeout(diceTimer); };
  }, [phase, state.roundIndex, state.grid.length]);

  // Soft tick on each of the last three seconds of the study countdown.
  useEffect(() => {
    if (phase !== "STUDY") return;
    const left = daily.studyRemaining;
    if (left > 0 && left <= 3) playTick();
  }, [phase, daily.studyRemaining]);

  useEffect(() => {
    if (state.wrongToken === 0) return;
    hapticError();
    // The wrong-match animation starts on this same commit (no CSS delay), so
    // the cue fires with its first frame. The whoop landed on the second tap,
    // 450ms of claim resolution earlier, so the two never overlap.
    playWrong();
  }, [state.wrongToken]);

  useEffect(() => {
    if (state.matchedPair.length === 0) return;
    // Land the chime with the ghost treatment, not with the reveal.
    const t = setTimeout(() => {
      playCorrect();
      hapticSuccess();
    }, DAILY_MATCH_REVEAL_MS + DAILY_MATCH_HOLD_MS + GREAT_MATCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [state.matchedPair.length, state.roundIndex]);

  // Peek reveals the whole board for 5s — cue it as it opens.
  useEffect(() => {
    if (!state.peeking) return;
    playPeek();
  }, [state.peeking]);

  // End of run: one ordered chain, one cancel token (src/lib/dailyEndSequence).
  // A solved round 3 settles first (flip → hold → success → exit); only then do
  // the remaining cards flip up, hold, and hand over to the result screen.
  // `runSettled` keeps the board on screen for the whole chain.
  const [runSettled, setRunSettled] = useState(false);
  useEffect(() => {
    if (phase !== "DONE") return;
    // Round 3's own last event, not `matchedPair` — that still holds an earlier
    // round's solved pair when round 3 ends on two misses.
    const lastRound = state.roundEvents[state.roundEvents.length - 1] ?? [];
    const solved = lastRound[lastRound.length - 1] === "SOLVE";
    return runDailyEndSequence({
      solved,
      awaitSettle,
      onReveal: () => {
        setGhost([]);
        setFinalReveal(true);
        playReveal();
      },
      onResults: () => {
        hapticSuccess();
        setRunSettled(true);
        setShowResult(true);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const directStart = umbrella && !daily.preLaunch;
  const playedToday =
    daily.result !== null && (daily.alreadyPlayed || (phase === "DONE" && runSettled));
  const finished = playedToday && (showResult || directStart);
  const ready = !finished && (!directStart && phase === "READY" || playedToday);
  // "wait": hold the results (max 2s, usually 0: the reads run during the end reveal) while today's badges are read;
  // "play": the unlock moment is up; "done": show the results.
  const [unlock, setUnlock] = useState<"wait" | "play" | "done">("wait");
  const [badgeWaitOver, setBadgeWaitOver] = useState(false);
  useEffect(() => {
    if (!finished || unlock !== "wait") return;
    const t = window.setTimeout(() => setBadgeWaitOver(true), 2000);
    return () => window.clearTimeout(t);
  }, [finished, unlock]);
  useEffect(() => {
    if (!finished || unlock !== "wait") return;
    const preview = unlockPreview() !== null;
    // Revisits and games kept on this device (not saved yet) never wait.
    if ((daily.alreadyPlayed || daily.needsSignInToSave || daily.archive) && !preview) { setUnlock("done"); return; }
    if (newBadges.status === "pending") {
      if (badgeWaitOver) setUnlock("done");
      return;
    }
    const play = newBadges.keys.length > 0 && (preview || !hasShownUnlock(daily.puzzleNumber));
    if (play && !preview) markUnlockShown(daily.puzzleNumber);
    setUnlock(play ? "play" : "done");
  }, [finished, unlock, newBadges, badgeWaitOver, daily.alreadyPlayed, daily.needsSignInToSave, daily.archive, daily.puzzleNumber]);
  const badgeHold = finished && unlock !== "done";
  const unlockCelebrated = React.useRef(false);
  // Home can know about a server-saved result before this browser has restored
  // it. Hold that requested-results entry on a loader instead of flashing the
  // READY board, start dialog, or first-time tutorial while the check resolves.
  const awaitingRequestedResult = directStart && openResultRequested && daily.checkingResult && daily.result === null;
  const startDialogOpen = directStart && phase === "READY" && !playedToday && !awaitingRequestedResult && onboardingComplete && howTo === null;
  // Like Solo (Felix, 7 Dec 2026): the start card fills the empty card area
  // and the nine cards only deal in once Start is tapped. The run starts as
  // the deal lands, so the cards flip up right after the last one arrives.
  const [cardsDealt, setCardsDealt] = useState(false);
  // The levels "what's new" note, once per player, over the start card
  // (or on Home, whichever comes first: they share one seen key).
  const [levelsNoteOpen, setLevelsNoteOpen] = useState(() => shouldShowLevelsNote());
  const holdCards = directStart && phase === "READY" && !cardsDealt;
  const dealTimerRef = React.useRef<number | null>(null);
  useEffect(() => () => {
    if (dealTimerRef.current !== null) window.clearTimeout(dealTimerRef.current);
  }, []);
  const dealThenStart = React.useCallback((level: StudyLevel) => {
    setCardsDealt(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const dealMs = DEAL_STAGGER_MS * Math.max(0, state.grid.length - 1) + DEAL_MOVE_MS;
    const wait = reduced ? 0 : Math.max(0, dealMs - DEAL_MS);
    dealTimerRef.current = window.setTimeout(() => startRun(level), wait);
  }, [startRun, state.grid.length]);

  // Deal cue (Felix, 3 Dec 2026): the start note and the deal's taps play
  // when the cards actually deal in, which is when the board first shows.
  // With direct start that is the Daily button press (the board deals in
  // behind the start dialog); with a ready screen it is Start. Once per
  // puzzle, and never for a board restored mid-run.
  const boardShown = !finished && !ready && !awaitingRequestedResult;
  const dealCuedRef = React.useRef<string | number | null>(null);
  useEffect(() => {
    if (!boardShown || holdCards || (phase !== "READY" && phase !== "DEAL")) return;
    if (dealCuedRef.current === daily.seed || state.grid.length === 0) return;
    dealCuedRef.current = daily.seed;
    // playStart's low note lands ~420 ms in, with the first card.
    playStart();
    playDeal(state.grid.length, { startMs: DEAL_LAND_MS, stepMs: DEAL_STAGGER_MS });
  }, [boardShown, holdCards, phase, daily.seed, state.grid.length]);

  // ON-only Daily entry has no ready screen. First-time players see the
  // existing onboarding first; everyone else lands on the untouched READY
  // board and explicitly starts the existing deal/study sequence.
  useEffect(() => {
    if (!directStart || phase !== "READY" || playedToday || awaitingRequestedResult || onboardingComplete || howTo !== null) return;
    setHowTo("gate");
  }, [directStart, phase, playedToday, awaitingRequestedResult, onboardingComplete, howTo]);

  // Results-only release note; caller-validated point history proves return.
  const [announcementReady, setAnnouncementReady] = useState(false);
  const [announcementClosed, setAnnouncementClosed] = useState(false);
  const [earlierResult, setEarlierResult] = useState(false);
  useEffect(() => {
    if (!finished || !daily.resultSaved || pointsLoading || whoop === null || hasSeenScoreAnnouncement() || announcementClosed) return;
    let live = true;
    setEarlierResult(false);
    void fetchDailyResults(undefined, getSubscribedEmail()).then((rows) => {
      if (live) setEarlierResult(hasEarlierDailyResult(rows, daily.dateKey));
    });
    return () => { live = false; };
  }, [finished, daily.resultSaved, pointsLoading, whoop, daily.dateKey, profileKey, announcementClosed]);

  // Use the same milestones, delays, and confetti lifetime as DailyResultCard.
  // Wait for the latest possible burst, then for the final result block entry.
  const reducedResultMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // Conservatively wait even if this streak already celebrated; the child may
  // have set its once-per-day guard during the same results entry.
  const streakBurst = (isMilestoneStreak(streak?.current ?? null) || isMilestonePreview()) &&
    !daily.alreadyPlayed && !reducedResultMotion;
  const scoreMilestone = whoop !== null && (
    formatPointsChange(whoop.todayPoints, whoop.totalBeforeToday, whoop.total).tierUp ||
    whoop.badges.some((badge) => badge.earnedOn === new Date().toISOString().slice(0, 10) && badgeArt(badge.key) !== null) ||
    (daily.puzzleNumber === DAILY_100_NUMBER && hasDaily100Keepsake())
  );
  const scoreBurst = scoreMilestone && !daily.alreadyPlayed && !reducedResultMotion;
  useEffect(() => {
    if (!finished || pointsLoading || streakLoading || !isReturningScorePlayer(whoop, daily.resultSaved, earlierResult) ||
        hasSeenScoreAnnouncement() || announcementClosed) return;
    setAnnouncementReady(false);
    const entryEnd = daily.alreadyPlayed ? UI_REVISIT_MS :
      reducedResultMotion ? BLOCK_IN_MS : RESULT_BLOCK.email * BLOCK_STAGGER_MS + BLOCK_IN_MS;
    const confettiEnd = Math.max(
      streakBurst ? RESULT_BLOCK.stats * BLOCK_STAGGER_MS + BLOCK_IN_MS + BURST_LIFETIME_MS : 0,
      scoreBurst ? RESULT_BLOCK.score * BLOCK_STAGGER_MS + BLOCK_IN_MS + BURST_LIFETIME_MS : 0,
    );
    const timer = window.setTimeout(() => setAnnouncementReady(true), Math.max(entryEnd, confettiEnd));
    return () => window.clearTimeout(timer);
  }, [finished, daily.resultSaved, pointsLoading, streakLoading, whoop, earlierResult, streakBurst, scoreBurst, daily.alreadyPlayed, reducedResultMotion, announcementClosed]);
  const showScoreAnnouncement = finished && announcementReady &&
    !announcementClosed && !pointsLoading && isReturningScorePlayer(whoop, daily.resultSaved, earlierResult);
  const announcementShownRef = React.useRef(false);
  useEffect(() => {
    if (!showScoreAnnouncement || announcementShownRef.current) return;
    announcementShownRef.current = true;
    trackDaily("announcement_shown", { puzzleNumber: daily.puzzleNumber, props: { version: SCORE_ANNOUNCEMENT.version } });
  }, [showScoreAnnouncement, daily.puzzleNumber]);

  // Back from Your Stats / Groups with today's result already saved: land
  // straight on the results screen instead of asking for the ready screen's
  // "See Today's Result" tap again.
  useEffect(() => {
    const fromResults =
      (location.state as { wwOpenResult?: boolean } | null)?.wwOpenResult === true;
    if (fromResults && daily.alreadyPlayed && daily.result !== null) {
      setShowResult(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, daily.alreadyPlayed, daily.result]);

  // Background theme: ready (intro) and results screens only. It fades out the
  // moment the run starts and fades back in when the result screen opens. The
  // loop keeps running underneath so it never restarts from the top.
  // `startTheme()` is safe to call before a gesture — it records the intent and
  // the theme fades in as soon as `unlockAudio()` runs.
  useEffect(() => {
    const screen = umbrella && howTo ? "howTo" : finished || awaitingRequestedResult ? "results" : ready || umbrella && phase === "READY" ? "entry" : "gameplay";
    const track = screenMusic(screen, umbrella);
    if (track) startTheme(track);
    else stopTheme();
  }, [audioReady, ready, finished, awaitingRequestedResult, umbrella, phase, howTo]);

  useEffect(() => {
    const cancel = afterPaintIdleOrInteraction(() => prewarmTheme(screenMusic("entry", umbrella) ?? undefined));
    return () => { cancel(); leaveThemeZone(); };
  }, [umbrella]);

  // Exit control on the board: Home before Start, the X from Start until the
  // board gives way to results. It stays through the final reveal so it never
  // vanishes mid-screen; once the run is complete a tap has nothing to leave.
  const canLeaveRun = daily.result === null && runInProgress(state);
  const boardControl: React.ReactNode =
    // Archive: nothing is at stake, so the arrow goes straight back.
    daily.archive && !finished ? (
      <HomeControl placement="inline" kind="back" to={ARCHIVE_PATH} label={tr("Back to the Archive")} />
    ) :
    finished ? null : phase === "READY" ? (
      <HomeControl placement="inline" />
    ) : (
      <HomeControl
        placement="inline"
        kind="leave"
        tone="dark"
        onLeave={() => {
          if (!canLeaveRun) return;
          hapticTap();
          setLeaveOpen(true);
        }}
      />
    );

  // Countdowns show just the number; the last three seconds turn red.
  const countdown = (n: number): React.ReactNode => (
    <span style={{ color: n <= COUNTDOWN_RED_FROM ? COLORS.red : undefined }}>{n}</span>
  );
  // A solved round (including the last one) celebrates while its pair leaves.
  const justMatched = state.matchedPair.length > 0;
  const readout: React.ReactNode = (() => {
    switch (phase) {
      case "READY":
        // The board sits behind the start card: nothing may be revealed yet,
        // not even which rule the first round will ask for. While the start
        // card is up the slot names the puzzle instead (Felix, 7 Dec 2026).
        return startDialogOpen && !cardsDealt ? dailyTitle(daily.puzzleNumber) : "\u00A0";
      case "DEAL":
        return tr("Dealing");
      case "STUDY":
        return countdown(daily.studyRemaining);
      case "HIDE":
        // After the study window and after a missed-out round the cards just
        // turn down: say nothing. After a solve, celebrate.
        return justMatched ? tr("Great Match!") : "\u00A0";
      case "ROLL":
        return tr("Rolling");
      case "WHOOPED":
        // Second miss: the round is over.
        return tr("Nope");
      case "DONE":
        if (justMatched) return tr("Great Match!");
        return ATTR_LABEL[daily.roll.attribute] ?? "\u00A0";
      default:
        // No resting die any more: the readout is the only rule reminder.
        if (state.peeking && daily.peekRemaining > 0) return countdown(daily.peekRemaining);
        // First miss, while the wrong pair shakes: a try is still left.
        if (state.wrongPair.length > 0) return tr("Not Quite");
        return ATTR_LABEL[daily.roll.attribute] ?? "\u00A0";
    }
  })();

  // During PLAY a card tap *is* the claim: no button, no intermediate states.
  // Both settle sequences (wrong shake, match ghost) lock the board.
  const cardsTappable =
    phase === "PLAY" &&
    !introUp &&
    !state.peeking &&
    state.selected.length < 2 &&
    state.wrongPair.length === 0 &&
    ghost.length === 0;

  // Arrow keys walk focus across the 3-column board; Enter/Space on a card
  // selects and then claims (handled by GameCard's own key handler).
  const boardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -BOARD_COLS,
      ArrowDown: BOARD_COLS,
    };
    const delta = step[e.key];
    if (delta === undefined) return;
    const total = state.grid.length;
    if (total === 0) return;

    const focusable = (i: number) =>
      slotRefs.current[i]?.querySelector<HTMLElement>('[role="button"]') ?? null;

    const active = document.activeElement as HTMLElement | null;
    const slot = active?.closest?.("[data-slot]") as HTMLElement | null;
    const from = slot ? Number(slot.dataset.slot) : -1;

    e.preventDefault();

    if (from < 0) {
      for (let i = 0; i < total; i++) {
        const el = focusable(i);
        if (el) { el.focus(); return; }
      }
      return;
    }

    // Walk in the requested direction, skipping empty slots, and stop at the edges.
    for (let i = from + delta; i >= 0 && i < total; i += delta) {
      // Horizontal moves must not jump rows.
      if (Math.abs(delta) === 1 && Math.floor(i / BOARD_COLS) !== Math.floor(from / BOARD_COLS)) break;
      const el = focusable(i);
      if (el) { el.focus(); return; }
    }
  };

  const [ty, tm, td] = daily.dateKey.split("-").map(Number);
  const today = new Date(ty, tm - 1, td).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  // The archive names the puzzle's own day, in the player's language.
  const archiveDay = archiveDayLabel(new Date(ty, tm - 1, td));

  return (
    <>
      <Helmet>
        <title>{daily.archive ? `Daily Game #${daily.puzzleNumber} (Archive) | Whoop! Whoop!` : daily.preLaunch ? `Whoop! Whoop! — Daily Memory Game` : `Daily Game #${daily.puzzleNumber} | Whoop! Whoop! — Daily Memory Game`}</title>
        <meta
          name="description"
          content="Play the free Whoop! Whoop! daily memory game. Nine cards, ten seconds, three rounds, two misses a round. A new memory challenge every day—no signup needed."
        />
        <meta property="og:title" content={daily.preLaunch ? "Whoop! Whoop! — Daily Memory Game" : `Whoop! Whoop! — Daily Memory Game | Daily Game #${daily.puzzleNumber}`} />
        <meta
          property="og:description"
          content="Play the free Whoop! Whoop! daily memory game. Nine cards, ten seconds, three rounds, two misses a round. A new memory challenge every day—no signup needed."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={umbrella ? "https://whoop-whoop.com/daily" : "https://whoop-whoop.com/"} />
        {umbrella ? <link rel="canonical" href="https://whoop-whoop.com/daily" /> : null}
        <meta property="og:image" content="https://whoop-whoop.com/og-daily.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta
          property="og:image:alt"
          content="Whoop! Whoop! — Nine cards. Ten seconds. Then the rules change."
        />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://whoop-whoop.com/og-daily.png" />
      </Helmet>

      {/* Corner control only when the board is not on screen; on the board it
          sits inline above the header (see boardControl). */}
      {umbrella && !finished && ready ? <HomeControl /> : null}
      {umbrella && leaveOpen ? (
        <DailyLeaveDialog
          mobile={mobile}
          onKeepPlaying={() => setLeaveOpen(false)}
          onLeave={() => {
            setLeaveOpen(false);
            if (runOpenRef.current && !runClosedRef.current) {
              runClosedRef.current = true;
              trackDaily("run_abandoned", {
                puzzleNumber,
                props: { round: state.roundIndex, roundsSolved: state.roundsSolved, totalMisses: state.totalMisses },
              });
              void flushDailyEvents();
            }
            daily.forfeit();
            navigate("/");
          }}
        />
      ) : null}
      {startDialogOpen && !cardsDealt && levelsNoteOpen ? (
        <LevelsAnnouncement onClose={() => setLevelsNoteOpen(false)} />
      ) : null}
      {directStart && howTo && !awaitingRequestedResult ? (
        <DailyHowToSteps
          mode={howTo}
          mobile={mobile}
          onStart={() => {
            setHowTo(null);
            setOnboardingComplete(true);
          }}
          onClose={() => setHowTo(null)}
        />
      ) : null}
      <DailyScreenFade
        screenKey={finished || awaitingRequestedResult ? "result" : ready ? "ready" : "play"}
        background={daily.archive ? ARCHIVE_BG : finished || awaitingRequestedResult || ready ? COLORS.surface : COLORS.panel}
        fadeInOnMount={umbrella && (finished || awaitingRequestedResult)}
      >
        {daily.debugBypass && (
          <div
            role="status"
            style={{
              position: "fixed",
              top: 4,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 9999,
              padding: "2px 8px",
              borderRadius: 999,
              background: COLORS.red,
              color: COLORS.onRed,
              fontSize: 10,
              fontWeight: FONT_WEIGHT_UI,
              letterSpacing: "0.08em",
              pointerEvents: "none",
            }}
          >
            {`DEBUG — ${
              daily.debugOverride === "seed"
                ? "SEED OVERRIDE"
                : daily.debugOverride === "day"
                  ? `DAY OFFSET → ${daily.dateKey}`
                  : "LOCK BYPASSED"
            } · SEED ${daily.seed} · #${daily.puzzleNumber} · NOT A REAL RUN`}
          </div>
        )}
        {ready && (
          <>
            <DailyReadyScreen
              mobile={mobile}
              today={today}
              streak={streak?.current ?? null}
              played={playedToday}
              umbrella={umbrella}
              onboardingComplete={onboardingComplete}
              showLogo={!umbrella}
              playLoading={playWaiting}
              gated={daily.preLaunch}
              subscribed={subscribed}
              notifyRef={notifyRef}
              knownEmail={umbrella ? null : knownEmail}
              onForgetEmail={() => {
                forgetLocal();
                // The streak/stats reads must drop the email union too.
                bumpProfile();
              }}
              onRestored={(email) => {
                markLocal(email);
                void daily.recheckEmail(email);
                bumpProfile();
              }}
              onNotify={() => {
                unlockAudio();
                setAudioReady(true);
                hapticTap();
                setPreLaunchSignup(true);
              }}
              onPlay={() => {
                // First user gesture on the page: resume the AudioContext and
                // kick off the clip decode, or nothing ever plays.
                unlockAudio();
                setAudioReady(true);
                hapticTap();
                if (playedToday) setShowResult(true);
                // First ever run: the stepper gates the start. Skip / Start
                // both begin the run, so nobody is trapped.
                else if (umbrella && !onboardingComplete) setHowTo("gate");
                else if (umbrella) startRun();
                else if (!hasSeenHowTo()) setHowTo("gate");
                else startRun();
              }}

              onHowToPlay={() => {
                // Any tap on the ready screen also opens the audio path, so the
                // theme has a window in which to start.
                unlockAudio();
                setAudioReady(true);
                startTheme(screenMusic(umbrella ? "howTo" : "entry", umbrella) ?? undefined);
                hapticTap();
                setHowTo("reference");
              }}

            />
            {howTo && !directStart && (
              <DailyHowToSteps
                mode={howTo}
                mobile={mobile}
                onStart={() => {
                  setHowTo(null);
                  if (umbrella) setOnboardingComplete(true);
                  else startRun();
                }}
                onClose={() => setHowTo(null)}
              />
            )}
            {preLaunchSignup && (
              <DailyPreLaunchSignup
                onClose={() => {
                  setPreLaunchSignup(false);
                  notifyRef.current?.focus();
                }}
                onSubscribed={(email) => {
                  markLocal(email);
                void daily.recheckEmail(email);
                  bumpProfile();
                }}
              />
            )}
          </>
        )}
        {!ready && (
        <DailyFrame gap={SPACE[4]} pad={finished || awaitingRequestedResult ? 24 : mobile ? 12 : 8} railGap={0} fill={!finished && !awaitingRequestedResult} tone={finished || awaitingRequestedResult ? "surface" : "panel"} background={daily.archive ? ARCHIVE_BG : undefined} topControl={umbrella && ready} noRails contentMaxWidth={420}>

          {badgeHold ? (
            unlock === "wait" ? <CardFlipLoader label={tr("Loading today's results")} layout="page" /> : null
          ) : finished ? (
            <DailyResultCard
              archive={daily.archive ? { date: archiveDay } : undefined}
              newBadges={newBadgeKeys}
              celebrated={unlockCelebrated.current}
              puzzleNumber={daily.result!.puzzleNumber}
              attributes={daily.result!.attributes}
              roundsSolved={daily.result!.roundsSolved}
              totalMisses={daily.result!.totalMisses}
              roundEvents={daily.result!.roundEvents}
              peekUsed={daily.result!.peekUsed}
              peekRound={daily.result!.peekRound}
              failed={daily.result!.failed}
              shareText={daily.archive ? formatDailyShare(daily.result!, null, null, [], true) : formatDailyShare(
                daily.result!,
                streak?.current ?? null,
                percentile,
                newBadgeKeys.map(badgeName)
              )}
              result={daily.result!}
              streak={streak?.current ?? null}
              whoop={whoop}
              subscribed={subscribed}
              needsSignInToSave={daily.needsSignInToSave}
              onSubscribed={(email) => {
                // Restore or fresh signup, either way: the address is now on
                // file, so the lifetime block and streak re-read immediately.
                markLocal(email);
                void daily.recheckEmail(email);
                bumpProfile();
              }}

              mobile={mobile}
              revisit={daily.alreadyPlayed}
              onLeave={() => {
                hapticTap();
                // Umbrella ON has no ready screen to return to (directStart
                // keeps `finished` true), so Done goes Home like the leave
                // dialog. OFF still toggles back to the ready screen.
                if (daily.archive) navigate(ARCHIVE_PATH);
                else if (umbrella) navigate("/");
                else setShowResult(false);
              }}
            />
          ) : awaitingRequestedResult ? (
            <CardFlipLoader label={tr("Loading today's results")} layout="page" />
          ) : ready ? null : (
            <div
              onKeyDown={boardKeyDown}
              style={{
                width: "100%",
                alignSelf: "stretch",
                flex: "1 1 auto",
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                gap: SPACE[4],
              }}
            >

              {/* Archive replays carry a centred chip above the board. */}
              {daily.archive ? (
                <div data-testid="archive-gameplay-tag" style={{ display: "flex", justifyContent: "center", flex: "0 0 auto" }}>
                  <ArchiveTag mobile={mobile} />
                </div>
              ) : null}
              <DailyBoard
                rows={Math.max(1, Math.ceil(state.grid.length / 3))}
                overlay={
                  startDialogOpen && !cardsDealt
                    ? ({ h }) => (
                        <DailyStartDialog
                          puzzleNumber={daily.puzzleNumber}
                          archiveDate={daily.archive ? archiveDay : undefined}
                          mobile={mobile}
                          busy={playWaiting}
                          areaHeight={h}
                          onStart={dealThenStart}
                          onHowTo={() => setHowTo("reference")}
                        />
                      )
                    : undefined
                }
                header={
                  <DailyStatusBar
                    testId="daily-gameplay-status"
                    control={umbrella ? boardControl : null}
                    caption={<>{tr("Round {n} of {total}", { n: state.roundIndex, total: DAILY_ROUNDS })}</>}
                    title={readout}
                    misses={<MissTracker used={state.roundMisses} />}
                    peek={
                      <button
                        type="button"
                        className="ww-press"
                        disabled={!daily.canPeek}
                        aria-label={state.peekUsed ? tr("Peek used") : tr("Peek for 5 seconds")}
                        onClick={() => {
                          hapticTap();
                          daily.peek();
                        }}
                        style={peekButtonStyle(!daily.canPeek)}
                      >
                        {tr("Peek")}
                      </button>
                    }
                  />
                }
              >
                {state.grid.map((card, idx) => (
                  // Persistent slot wrapper: it outlives the card, so the
                  // ghost layer can still measure the slot a solved pair left.
                  <div
                    key={`slot-${idx}`}
                    data-slot={idx}
                    ref={(el) => { slotRefs.current[idx] = el; }}
                    style={{ position: "relative", width: "100%", height: "100%" }}
                  >
                    {holdCards ? null : card === null ? (
                      <div
                        aria-hidden="true"
                        style={{
                          height: "100%",
                          borderRadius: RADIUS.sm,
                          border: `2px dashed ${COLORS.inkMuted}`,
                          opacity: 0.25,
                        }}
                      />
                    ) : (
                      <GameCard
                        card={card}
                        fill
                        shadow
                        faceUp={state.faceUp || finalReveal}
                        highlighted={state.selected.includes(idx)}
                        matched={state.matchedPair.includes(idx)}
                        wrong={state.wrongPair.includes(idx)}
                        interactive={cardsTappable}
                        dealIndex={idx}
                        plainBack
                        dealKey={daily.seed}
                        onClick={() => {
                          // Paint the selection first; haptics and sound are
                          // best-effort and can block, so they follow.
                          const calls = state.selected.length === 1 && !state.selected.includes(idx);
                          const selects = state.selected.length === 0;
                          const deselects = state.selected.includes(idx);
                          daily.select(idx);
                          hapticTap();
                          if (calls) playWhoopCall();
                          else if (deselects) playDeselect();
                          else if (selects) playSelect();
                        }}

                      />
                    )}
                  </div>
                ))}
              </DailyBoard>

              {ghost.length > 0 && (
                <DailyMatchGhost
                  pair={ghost}
                  shadow
                  onDone={() => {
                    settleDoneRef.current = true;
                    settleResolveRef.current?.();
                    settleResolveRef.current = null;
                    setGhost([]);
                  }}

                />
              )}

              {/* Fixed overlay: never affects the board's measured size. */}
              <DailyRoundIntro
                active={phase === "ROLL"}
                roundIndex={state.roundIndex}
                attribute={daily.roll.attribute}
                faceIndex={daily.roll.faceIndex}
                tumbleSeed={daily.tumbleSeed}
                onVisibleChange={setIntroUp}
              />
            </div>
          )}

        </DailyFrame>
        )}
      </DailyScreenFade>
      {unlock === "play" && (
        <BadgeUnlockMoment
          badges={newBadgeKeys}
          mobile={mobile}
          onDone={() => {
            unlockCelebrated.current = true;
            setUnlock("done");
          }}
        />
      )}
      {showScoreAnnouncement && whoop && (
        <WhoopScoreAnnouncement
          points={whoop}
          puzzleNumber={daily.puzzleNumber}
          onClose={() => setAnnouncementClosed(true)}
        />
      )}
    </>
  );
};

export default DailyPage;
