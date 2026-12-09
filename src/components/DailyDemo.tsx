import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import AutoFitText from "@/components/AutoFitText";
import { tieLastWords } from "@/lib/typography";
import { useMedia, LANDSCAPE_SHORT_QUERY, SHORT_QUERY, ROOMY_QUERY } from "@/hooks/useMedia";
import CloseButton from "@/components/CloseButton";
import DemoSpotlight from "@/components/DemoSpotlight";
import GameCard from "@/components/GameCard";
import { MatchGhostCard, useMatchGhostStage } from "@/components/matchGhostParts";
import { ALL_CARDS, type Card } from "@/cardData";
import DailyMissTracker from "@/components/DailyMissTracker";
import DailyStatusBar, { peekButtonStyle } from "@/components/DailyStatusBar";
import DailyRoundIntro, { DAILY_FADE_IN_MS, DAILY_ROLL_HERO_MS } from "@/components/DailyRoundIntro";
import { getDailyNumber } from "@/lib/daily";
import { DAILY_ROUNDS, MISSES_PER_ROUND, PEEK_MS, STUDY_MS } from "@/lib/dailyEngine";
import { markHowToSeen } from "@/lib/dailyHowTo";
import { trackDaily } from "@/lib/dailyEvents";
import { useDismiss } from "@/hooks/useDismiss";
import { DAILY_MATCH_HOLD_MS, DAILY_MATCH_REVEAL_MS, DAILY_MATCH_SETTLE_MS, DEAL_LAND_MS, DEAL_MOVE_MS, DEAL_STAGGER_MS, DEMO_BEAT_MS, DEMO_COPY_SETTLE_MS, GREAT_MATCH_DELAY_MS, WRONG_ANIM_MS, UI_ENTER_MS } from "@/lib/animationTiming";
import { COLORS, BORDER, SPACE, FONT_SIZE, MOTION, RADIUS, buttonStyle, textStyle, panelStyle } from "@/lib/tokens";
import { playDeal, playFlip, playDiceRoll, playCorrect, playWrong, playSelect, playDeselect, playWhoopCall, playPeek, playTick, startTheme, leaveThemeZone, prewarmTheme, HOW_TO_PLAY_THEME_FILE } from "@/lib/sounds";
import { tr } from "@/lib/i18n";

export interface DailyDemoProps {
  mode: "gate" | "reference";
  mobile?: boolean;
  onStart: () => void;
  onClose: () => void;
}

// Fixed teaching board, never an actual puzzle or persisted attempt.
const IDS = ["1-circle-red", "2-star-blue", "3-square-yellow", "4-tri-blue", "2-circle-yellow", "1-square-red", "3-tri-yellow", "4-star-red", "1-tri-red"];
export const DAILY_DEMO_CARDS: Card[] = IDS.map((id) => {
  const [number, shape, color] = id.split("-");
  const card = ALL_CARDS.find((item) => item.number === Number(number) && item.shape === shape && item.color === color);
  if (!card) throw new Error(`Missing tutorial card ${id}`);
  return card;
});

export const DAILY_DEMO_STEPS = [
  { title: tr("9 Cards on Deck"), body: tr("Nine cards, face down. One board to remember. Let's take a look."), region: "board" },
  { title: tr("Study, Study, Study"), body: tr("Pick your time: Relaxed 15s, Focused 10s, or Intense 5s (+0.5 per round solved). Remember each card's shape, number, and color. The die hasn't rolled yet."), region: "board" },
  { title: tr("The Die Decides"), body: tr("Match the shape, number, or color on the die. {n} rounds. Same board, a new roll each round.", { n: DAILY_ROUNDS }), region: "readout" },
  { title: tr("Find Your Match"), body: tr("Tap a card to pick it. Tap it again to change your mind. Your second selection locks the pair. These two stars match the SHAPE rule."), region: "board" },
  { title: tr("Match or Miss"), body: tr("A match removes the pair. A miss keeps the cards and fills a dot. {n} misses ends that round, not the whole game. Here, a circle and a square don't match.", { n: MISSES_PER_ROUND }), region: "misses" },
  { title: tr("One PEEK"), body: tr("One PEEK per game reveals the remaining cards for {n} seconds. Use it before selecting a card. It shows in your results.", { n: PEEK_MS / 1000 }), region: "peek" },
  { title: tr("You're Ready!"), body: tr("Three rounds. Trust your memory. Have fun, and try not to blink."), region: "board" },
] as const;

type Rule = "SHAPE" | "NUMBER" | "COLOR";
type Scene = { face: number[]; selected: number[]; removed: number[]; wrong: number[]; ghost: boolean; seconds: number | null; rule: Rule | null; peekSpent: boolean; peeking: boolean; dealing: boolean; misses: number; roll: number; rolling: boolean; settled: boolean };
const blank = (): Scene => ({ face: [], selected: [], removed: [], wrong: [], ghost: false, seconds: null, rule: null, peekSpent: false, peeking: false, dealing: false, misses: 0, roll: 0, rolling: false, settled: false });
// Same labels as the live board's readout.
const RULE_LABEL: Record<Rule, string> = { SHAPE: tr("Match the Shape"), NUMBER: tr("Match the Number"), COLOR: tr("Match the Color") };
/** Gap between cards on the live board. */
const BOARD_GAP = 8;
/** The live board's claim-resolution beat between the second tap and the reveal. */
const CLAIM_MS = 450;
const EVERY = DAILY_DEMO_CARDS.map((_, index) => index);
const PAIR = [1, 7];
const MISS = [0, 2];
const REVEAL_HOLD = DAILY_MATCH_REVEAL_MS + DAILY_MATCH_HOLD_MS;
const ROLL_ORDER: Rule[] = ["NUMBER", "COLOR", "SHAPE"];
const ROLL_EVERY_MS = DAILY_ROLL_HERO_MS + DEMO_BEAT_MS * 2;

// Starts face down and flips itself, exactly like the live board's ghost layer.
function Reward({ card, k }: { card: Card; k: number }) {
  const { stage, faceUp } = useMatchGhostStage(undefined, false);
  return <MatchGhostCard card={card} stage={stage} faceUp={faceUp} k={k} shadow style={{ position: "absolute", inset: 0 }} />;
}

let lastOpen = { mode: "", at: 0 };

/** Narrowest the status bar may get: two 44px slots, padding and room for "Match the Number". */
const BAR_MIN_W = 260;


function Spot({ on, style, children }: { on: boolean; style?: React.CSSProperties; children: React.ReactNode }) {
  return <DemoSpotlight active={on} style={style}>{children}</DemoSpotlight>;
}

export default function DailyDemo({ mode, onStart, onClose }: DailyDemoProps) {
  const [step, setStep] = useState(0);
  const [scene, setScene] = useState<Scene>(blank);
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [boardWidth, setBoardWidth] = useState(240);
  const finished = useRef(false);
  // Sideways phones get two columns (board left, words right); short phones get a tighter stack.
  const landscape = useMedia(LANDSCAPE_SHORT_QUERY);
  const short = useMedia(SHORT_QUERY);
  const roomy = useMedia(ROOMY_QUERY);
  const current = DAILY_DEMO_STEPS[step];
  const changeStep = (next: number) => setStep(Math.max(0, Math.min(DAILY_DEMO_STEPS.length - 1, next)));
  const dismiss = () => {
    if (finished.current) return;
    finished.current = true;
    trackDaily("howto_skipped", { props: { slide: step + 1 } });
    if (mode === "gate") onStart(); else onClose();
  };
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    markHowToSeen();
    trackDaily("howto_finished");
    onStart();
  };
  useDismiss(dismiss, { escape: true, returnFocus: true });

  useEffect(() => {
    const element = board.current;
    if (!element) return;
    const resize = () => {
      const rect = element.getBoundingClientRect();
      setBoardWidth(Math.max(0, Math.min(roomy ? 360 : 300, rect.width, (rect.height - SPACE[4] * 2) / 1.4 + SPACE[4] * 2)));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, [landscape, short, roomy]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    markHowToSeen();
    if (lastOpen.mode !== mode || Date.now() - lastOpen.at >= 2000) {
      lastOpen = { mode, at: Date.now() };
      trackDaily("howto_opened", { props: { mode } });
    }
    prewarmTheme(HOW_TO_PLAY_THEME_FILE);
    startTheme(HOW_TO_PLAY_THEME_FILE);
    root.current?.querySelector<HTMLButtonElement>("[data-demo-next]")?.focus();
    return () => leaveThemeZone();
  }, []);

  // Each step owns one finite script. Navigation cancels all pending beats;
  // no intervals, no changing countdown dependencies, no game-engine actions.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let last = 0;
    const at = (ms: number, update: Partial<Scene>, sound?: () => void) => {
      last = Math.max(last, ms);
      timers.push(setTimeout(() => {
        setScene((previous) => ({ ...previous, ...update }));
        sound?.();
      }, ms));
    };
    const base = blank();
    if (step >= 2) base.rule = "SHAPE";
    if (step >= 4) base.removed = PAIR;
    if (step === 6) base.removed = [];
    if (reduced) {
      setScene({ ...base, settled: true, face: step === 1 ? EVERY : step === 3 ? PAIR : step === 4 ? MISS : step === 5 ? EVERY.filter((i) => !PAIR.includes(i)) : [], seconds: step === 1 ? 10 : step === 5 ? 5 : null, peekSpent: step === 5, peeking: step === 5, misses: step === 4 ? 1 : 0 });
      return;
    }
    if (step === 0) {
      setScene({ ...base, dealing: true });
      timers.push(setTimeout(() => playDeal(DAILY_DEMO_CARDS.length, { startMs: DEAL_LAND_MS, stepMs: DEAL_STAGGER_MS }), 0));
      at(DEAL_MOVE_MS + DEAL_STAGGER_MS * DAILY_DEMO_CARDS.length, { dealing: false });
    } else setScene(step === 2 ? { ...base, rule: null } : base);
    if (step === 1) {
      at(DEMO_BEAT_MS, { face: EVERY, seconds: STUDY_MS / 1000 }, playFlip);
      for (let second = 1; second <= STUDY_MS / 1000; second++) {
        const left = STUDY_MS / 1000 - second;
        at(DEMO_BEAT_MS + second * 1000, { seconds: left }, left > 0 && left <= 3 ? playTick : undefined);
      }
      at(DEMO_BEAT_MS + STUDY_MS, { face: [], seconds: null }, playFlip);
    }
    if (step === 2) {
      // The live round intro: full-screen die, a new roll each round.
      ROLL_ORDER.forEach((rule, i) => {
        const start = DEMO_BEAT_MS + i * ROLL_EVERY_MS;
        at(start, { rolling: true, roll: i + 1, rule }, undefined);
        timers.push(setTimeout(playDiceRoll, start + DAILY_FADE_IN_MS));
        at(start + DAILY_ROLL_HERO_MS, { rolling: false });
      });
    }
    if (step === 3) {
      // Pick one star, change your mind, pick the other; tapping the first
      // star again is the second selection that locks the pair.
      at(DEMO_BEAT_MS, { selected: [1] }, playSelect);
      at(DEMO_BEAT_MS * 2, { selected: [] }, playDeselect);
      at(DEMO_BEAT_MS * 3, { selected: [7] }, playSelect);
      // Second tap: outline clears at once, the claim resolves, then the ghost
      // pair flips up, holds and lifts away — the live sequence and cues.
      const claim = DEMO_BEAT_MS * 4;
      at(claim, { selected: [] }, playWhoopCall);
      at(claim + CLAIM_MS, { ghost: true });
      timers.push(setTimeout(playCorrect, claim + CLAIM_MS + REVEAL_HOLD + GREAT_MATCH_DELAY_MS));
      at(claim + CLAIM_MS + DAILY_MATCH_SETTLE_MS, { ghost: false, removed: PAIR });
    }
    if (step === 4) {
      at(DEMO_BEAT_MS, { selected: [0] }, playSelect);
      const claim = DEMO_BEAT_MS * 2;
      at(claim, { selected: [] }, playWhoopCall);
      at(claim + CLAIM_MS, { face: MISS }, playFlip);
      at(claim + CLAIM_MS + REVEAL_HOLD, { wrong: MISS, misses: 1 }, playWrong);
      at(claim + CLAIM_MS + REVEAL_HOLD + WRONG_ANIM_MS, { wrong: [], face: [] }, playFlip);
    }
    if (step === 5) {
      at(DEMO_BEAT_MS, { face: EVERY.filter((i) => !PAIR.includes(i)), seconds: PEEK_MS / 1000, peekSpent: true, peeking: true }, playPeek);
      for (let second = 1; second <= PEEK_MS / 1000; second++) at(DEMO_BEAT_MS + second * 1000, { seconds: PEEK_MS / 1000 - second });
      at(DEMO_BEAT_MS + PEEK_MS, { face: [], seconds: null, peeking: false }, playFlip);
    }
    // Focus dimming only arrives once the step's animation has fully played.
    at(last + (last > 0 ? DEMO_COPY_SETTLE_MS : 0), { settled: true });
    return () => timers.forEach(clearTimeout);
  }, [step, reduced]);

  // Before the step's animation finishes, nothing is dimmed: it reads like a live game.
  const lit = (region: string) => !scene.settled || current.region === region;
  // Same wording as the live board: bare countdowns (red for the last three
  // seconds), nothing as cards turn down, and a cheer while a pair leaves.
  const countdown = (n: number) => <span style={{ color: n <= 3 ? COLORS.red : undefined }}>{n}</span>;
  const readout: React.ReactNode = step === 0 ? (scene.dealing ? "Dealing" : "\u00A0")
    : step === 1 ? (scene.seconds !== null ? countdown(scene.seconds) : "\u00A0")
    : scene.peeking ? (scene.seconds ? countdown(scene.seconds) : "\u00A0")
    : scene.ghost ? tr("Great Match!")
    : scene.wrong.length > 0 ? tr("Not Quite")
    : scene.rule ? RULE_LABEL[scene.rule] : "Rolling";

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowRight") { event.preventDefault(); changeStep(step + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); changeStep(step - 1); }
    if (event.key !== "Tab") return;
    const buttons = root.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    if (!buttons?.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  return <div ref={root} role="dialog" aria-modal="true" aria-label={tr("How to Play Whoop! Whoop! Daily")} data-testid="daily-demo" onKeyDown={onKeyDown}
    style={{ position: "fixed", inset: 0, height: "var(--ww-vh)", zIndex: 1000, background: COLORS.panel, color: COLORS.ink, padding: SPACE[6], paddingBottom: `calc(${SPACE[6]}px + env(safe-area-inset-bottom))`, boxSizing: "border-box", overflowY: "auto", display: "flex", justifyContent: "center" }}>
    <div style={{ width: "100%", maxWidth: landscape ? 760 : roomy ? 460 : 420, minHeight: 0, display: "flex", flexDirection: "column", gap: short ? SPACE[3] : SPACE[4] }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flex: "none", gap: SPACE[8] }}>
        <div aria-label={tr("Step {n} of {total}", { n: step + 1, total: DAILY_DEMO_STEPS.length })} style={{ display: "flex", gap: SPACE[4] }}>
          {DAILY_DEMO_STEPS.map((_, i) => <span key={i} aria-hidden="true" style={{ width: SPACE[3] * 1.5, height: SPACE[3] * 1.5, borderRadius: "50%", border: BORDER.standard, background: i <= step ? COLORS.ink : "transparent" }} />)}
        </div>
        <CloseButton label={tr("Skip")} ariaLabel={mode === "gate" ? tr("Skip how to play and continue") : tr("Close how to play")} onClick={dismiss} />
      </div>
      <div style={landscape ? { flex: "1 1 auto", minHeight: 0, display: "flex", gap: SPACE[8] } : { display: "contents" }}>
      <div style={landscape ? { flex: "1 1 0", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: SPACE[3] } : { display: "contents" }}>
      {/* The live board's status bar: round caption, readout, miss dots, Peek. */}
      <div style={{ flex: "none", width: roomy ? "100%" : Math.max(boardWidth, BAR_MIN_W), maxWidth: "100%", alignSelf: "center" }}>
        <DailyStatusBar
          control={null}
          fitTitle={false}
          caption={<>{tr("Round {n} of {total}", { n: step === 2 && scene.roll ? scene.roll : 1, total: DAILY_ROUNDS })}</>}
          title={
            <Spot on={lit("readout") || lit("board") && step === 1} style={{ width: "100%" }}>
              <div data-testid="daily-demo-readout" style={{ ...textStyle("title", false), lineHeight: 1.1, color: COLORS.ink, fontVariantNumeric: "tabular-nums", minHeight: "1.1em", whiteSpace: "nowrap", textAlign: "center" }}>
                {/* Shrinks to fit so a long rule never runs under the Peek square. */}
                <AutoFitText minScale={0.5}>{readout}</AutoFitText>
              </div>
            </Spot>
          }
          misses={
            <Spot on={lit("misses")} style={{ display: "inline-block" }}>
              <DailyMissTracker used={scene.misses} />
            </Spot>
          }
          peek={
            <Spot on={lit("peek")} style={{ flex: "0 0 auto" }}>
              <button type="button" tabIndex={-1} aria-hidden="true" disabled style={{ ...peekButtonStyle(scene.peekSpent), pointerEvents: "none" }}>{tr("Peek")}</button>
            </Spot>
          }
        />
      </div>
      <DemoSpotlight active={lit("board") || lit("misses")} instant={reduced} style={{ flex: "1 1 auto", minHeight: landscape ? 0 : short ? 130 : 190, position: "relative", marginBottom: landscape ? 0 : short ? SPACE[2] : SPACE[4] }}>
        <div ref={board} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "start center" }}>
        <div data-testid="daily-demo-board" aria-hidden="true" style={{ width: boardWidth, maxWidth: "100%", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: BOARD_GAP }}>
          {DAILY_DEMO_CARDS.map((card, i) => <div key={card.id} style={{ aspectRatio: "5 / 7", position: "relative" }}>
            {scene.removed.includes(i) ? <div style={{ height: "100%", borderRadius: RADIUS.sm, border: `2px dashed ${COLORS.inkMuted}`, opacity: 0.25 }} /> : <>
            <div style={{ height: "100%", visibility: scene.ghost && PAIR.includes(i) ? "hidden" : "visible" }}>
              <GameCard card={card} slot={i} faceUp={scene.face.includes(i)} highlighted={scene.selected.includes(i)} wrong={!reduced && scene.wrong.includes(i)} interactive={false} fill shadow dealKey={!reduced && step === 0 ? step : undefined} dealIndex={step === 0 ? i : undefined} />
            </div>
            {scene.ghost && PAIR.includes(i) && <Reward card={card} k={(boardWidth - BOARD_GAP * 2) / 3 / 104.333} />}
            </>}
          </div>)}
        </div>
        </div>
      </DemoSpotlight>
      </div>
      <div style={landscape ? { flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: SPACE[4] } : { display: "contents" }}>
      {!reduced && <DailyRoundIntro active={scene.rolling} roundIndex={scene.roll || 1} attribute={scene.rule ?? "SHAPE"} faceIndex={0} tumbleSeed={scene.roll} />}
      <div key={step} className={reduced ? undefined : "ww-ui-enter"} role="status" aria-live="polite" aria-atomic="true" style={{ ...panelStyle("surface", 10), flex: landscape ? "0 0 auto" : short ? "0 0 auto" : roomy ? "0 0 196px" : "0 0 164px", minHeight: landscape ? 0 : short ? 120 : roomy ? 196 : 164, ...(short ? { padding: `${SPACE[4]}px ${SPACE[6]}px` } : roomy ? { padding: `${SPACE[12]}px ${SPACE[16]}px` } : {}), display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center", animationDuration: `${UI_ENTER_MS}ms` }}>
        <h2 style={{ ...textStyle("subhead", true), fontSize: roomy ? FONT_SIZE["2xl"] : FONT_SIZE.xl, letterSpacing: 0, textWrap: "balance", margin: `0 0 ${roomy ? SPACE[4] : SPACE[2]}px` }}>{current.title}</h2>
        <p style={{ ...textStyle("body", true), fontSize: roomy ? FONT_SIZE.lg : undefined, textWrap: "balance", margin: 0 }}>{tieLastWords(current.body)}</p>
      </div>
      <div style={{ display: "flex", gap: SPACE[4], flex: "none", paddingBottom: SPACE[2] }}>
        {step > 0 && <Button className="ww-press" onClick={() => changeStep(step - 1)} style={{ ...buttonStyle("neutral", "md", { mobile: true }), flex: 1 }}><ChevronLeft aria-hidden="true" />{tr("Back")}</Button>}
        <Button data-demo-next className="ww-press" onClick={step === DAILY_DEMO_STEPS.length - 1 ? finish : () => changeStep(step + 1)} style={{ ...buttonStyle("primary", "md", { mobile: true }), flex: step === DAILY_DEMO_STEPS.length - 1 ? 2 : 1 }}>
          {step === DAILY_DEMO_STEPS.length - 1 ? tr("Start Daily #{n}", { n: getDailyNumber() }) : tr("Next")}<ChevronRight aria-hidden="true" />
        </Button>
      </div>
      </div>
      </div>
    </div>
  </div>;
}