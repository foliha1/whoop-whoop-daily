import React from "react";
import { CARD_BACK_URL, DIE_ART, cardArt } from "@/lib/assetUrls";
import { BORDER, COLORS, RADIUS, RAW, SHADOW, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { useThemeMode } from "@/lib/nightMode";
import { GAME_COLORS } from "@/components/rulesLayout";

/*
 * Interactive "learn by doing" tutorial for the physical game on /rules.
 * One scripted round: deal, roll, flip two, watch a friend flip two, call
 * Whoop! Whoop!, and see what happens when you are right or wrong.
 *
 * Faces are handed out when a card is first turned over, so whichever cards
 * the reader taps, the round always contains exactly one red pair they have
 * both seen. Presentation only: never touches the game engine.
 */

type Phase = "deal" | "roll" | "flip" | "friend" | "spot" | "claim" | "right" | "wrong";

const SLOTS = 9;
const SHOW_MS = 1500; // how long a flipped card stays up (the rulebook says 2-3s; shortened for the demo)
const FLIP_MS = 380;

const YOUR_FACES = [
  { id: "3-circle-red", label: "Red Circle 3" },
  { id: "1-square-blue", label: "Blue Square 1" },
];
const FRIEND_FACES = [
  { id: "4-star-yellow", label: "Orange Star 4" },
  { id: "2-tri-red", label: "Red Triangle 2" },
];
const FILLER_FACES = [
  { id: "2-circle-blue", label: "Blue Circle 2" },
  { id: "4-square-yellow", label: "Orange Square 4" },
  { id: "1-star-blue", label: "Blue Star 1" },
  { id: "3-tri-yellow", label: "Orange Triangle 3" },
  { id: "4-tri-blue", label: "Blue Triangle 4" },
];
const REFILL_FACES = [
  { id: "2-star-yellow", label: "Orange Star 2" },
  { id: "3-square-blue", label: "Blue Square 3" },
];
// The friend picks from these, in order, skipping anything you touched.
const FRIEND_ORDER = [8, 4, 0, 2, 6, 5, 3, 1, 7];

type Face = { id: string; label: string };

const STEPS: { phase: Phase[]; title: string }[] = [
  { phase: ["deal"], title: "Deal" },
  { phase: ["roll"], title: "Roll" },
  { phase: ["flip"], title: "Flip" },
  { phase: ["friend"], title: "Watch" },
  { phase: ["spot", "claim", "wrong", "right"], title: "Whoop!" },
];

export default function RulesTutorial({ mobile }: { mobile: boolean }) {
  const { theme } = useThemeMode();
  const [phase, setPhase] = React.useState<Phase>("deal");
  const [faces, setFaces] = React.useState<(Face | null)[]>(() => Array(SLOTS).fill(null));
  const [up, setUp] = React.useState<boolean[]>(() => Array(SLOTS).fill(false));
  const [touched, setTouched] = React.useState<number[]>([]);
  const [picked, setPicked] = React.useState<number[]>([]);
  const [gone, setGone] = React.useState<number[]>([]);
  const [rolled, setRolled] = React.useState(false);
  const [rolling, setRolling] = React.useState(false);
  const [dealt, setDealt] = React.useState(false);
  const [pile, setPile] = React.useState(0);
  const [round, setRound] = React.useState(0);
  const timers = React.useRef<number[]>([]);
  const reduced = React.useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  const later = React.useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, reduced ? Math.min(ms, 400) : ms));
  }, [reduced]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Deal on mount and on every restart.
  React.useEffect(() => {
    setDealt(false);
    const t = window.setTimeout(() => setDealt(true), 60);
    return () => clearTimeout(t);
  }, [round]);

  const reveal = (slot: number, face: Face, hideAfter?: number) => {
    setFaces((f) => f.map((x, i) => (i === slot ? x ?? face : x)));
    setUp((u) => u.map((x, i) => (i === slot ? true : x)));
    if (hideAfter) later(() => setUp((u) => u.map((x, i) => (i === slot ? false : x))), hideAfter);
  };

  const restart = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPhase("deal");
    setFaces(Array(SLOTS).fill(null));
    setUp(Array(SLOTS).fill(false));
    setTouched([]);
    setPicked([]);
    setGone([]);
    setRolled(false);
    setRolling(false);
    setPile(0);
    setRound((r) => r + 1);
  };

  const roll = () => {
    if (rolled || rolling) return;
    setRolling(true);
    later(() => {
      setRolling(false);
      setRolled(true);
    }, 900);
  };

  const runFriend = (mine: number[]) => {
    const theirs = FRIEND_ORDER.filter((s) => !mine.includes(s)).slice(0, 2);
    later(() => reveal(theirs[0], FRIEND_FACES[0], SHOW_MS), 700);
    later(() => reveal(theirs[1], FRIEND_FACES[1], SHOW_MS), 700 + SHOW_MS + FLIP_MS + 150);
    later(() => setPhase("spot"), 700 + (SHOW_MS + FLIP_MS) * 2 + 400);
  };

  const tapCard = (slot: number) => {
    if (gone.includes(slot)) return;
    if (phase === "flip") {
      if (touched.includes(slot) || touched.length >= 2 || up[slot]) return;
      const mine = [...touched, slot];
      setTouched(mine);
      reveal(slot, YOUR_FACES[mine.length - 1], SHOW_MS);
      if (mine.length === 2) {
        later(() => {
          setPhase("friend");
          runFriend(mine);
        }, SHOW_MS + FLIP_MS + 200);
      }
      return;
    }
    if (phase === "claim") {
      if (picked.includes(slot)) return;
      const next = [...picked, slot];
      setPicked(next);
      if (next.length < 2) return;
      // Turn both over to check. Any card never seen gets a non-red face.
      const used = new Set(faces.filter(Boolean).map((f) => f!.id));
      const spare = FILLER_FACES.filter((f) => !used.has(f.id));
      const final = faces.slice();
      next.forEach((s) => { if (!final[s]) final[s] = spare.shift() ?? FILLER_FACES[0]; });
      setFaces(final);
      setUp((u) => u.map((x, i) => (next.includes(i) ? true : x)));
      const right = next.every((s) => final[s]!.id.endsWith("-red"));
      later(() => {
        if (right) {
          setPhase("right");
          later(() => {
            setGone(next);
            setPile(2);
          }, 900);
          later(() => {
            // Refill the two gaps face down.
            setFaces((f) => f.map((x, i) => (next.includes(i) ? REFILL_FACES[next.indexOf(i)] : x)));
            setUp((u) => u.map((x, i) => (next.includes(i) ? false : x)));
            setGone([]);
            setPicked([]);
          }, 1900);
        } else {
          setPhase("wrong");
        }
      }, FLIP_MS + 300);
    }
  };

  const tryAgain = () => {
    setUp((u) => u.map((x, i) => (picked.includes(i) ? false : x)));
    setPicked([]);
    setPhase("spot");
  };

  const stepIndex = STEPS.findIndex((s) => s.phase.includes(phase));
  const lift = theme === "light" ? SHADOW.card : undefined;
  const cardW = mobile ? 76 : 96;
  const gap = mobile ? SPACE[4] : SPACE[6];

  const caption = captionFor(phase, { rolled, rolling, touched: touched.length, picked: picked.length });

  const body: React.CSSProperties = { ...textStyle("body", mobile), color: COLORS.ink, margin: 0, letterSpacing: 0 };

  return (
    <section
      aria-label="Try a round: interactive tutorial"
      style={{
        width: "100%",
        boxSizing: "border-box",
        border: BORDER.heavy,
        borderRadius: RADIUS.md,
        background: COLORS.surface,
        padding: mobile ? `${SPACE[10]}px ${SPACE[6]}px` : `${SPACE[14]}px ${SPACE[12]}px`,
        display: "flex",
        flexDirection: "column",
        gap: mobile ? SPACE[8] : SPACE[10],
        alignItems: "center",
        textAlign: "center",
      }}
    >
      {/* Step rail */}
      <ol aria-label="Tutorial steps" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", gap: mobile ? SPACE[2] : SPACE[6], flexWrap: "nowrap", justifyContent: "center" }}>
        {STEPS.map((s, i) => {
          const done = i < stepIndex;
          const on = i === stepIndex;
          return (
            <li key={s.title} aria-current={on ? "step" : undefined} style={{ ...textStyle("pill", mobile), display: "inline-flex", alignItems: "center", gap: SPACE[2], padding: `${SPACE[2]}px ${mobile ? SPACE[4] : SPACE[5]}px`, borderRadius: 999, border: on ? BORDER.heavy : BORDER.standard, background: on ? COLORS.ink : "transparent", color: on ? COLORS.surface : COLORS.ink, opacity: done || on ? 1 : 0.45 }}>
              {done || !mobile ? <span style={{ color: on ? GAME_COLORS[i % 3] : "inherit" }}>{done ? "✓" : i + 1}</span> : null}
              {s.title}
            </li>
          );
        })}
      </ol>

      {/* Table: die + pile above the grid */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: cardW * 3 + gap * 2, gap: SPACE[4] }}>
        <Die rolled={rolled} rolling={rolling} active={phase === "roll" && !rolled} onRoll={roll} mobile={mobile} />
        <div aria-live="polite" style={{ ...textStyle("caption", mobile), color: COLORS.ink, display: "flex", alignItems: "center", gap: SPACE[3] }}>
          Your pile
          <span style={{ position: "relative", width: 28, height: 38 }}>
            {pile === 0 ? (
              <span style={{ position: "absolute", inset: 0, border: `1.5px dashed ${COLORS.inkMuted}`, borderRadius: RADIUS.sm }} />
            ) : (
              <>
                <img src={cardArt("2-tri-red")} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", borderRadius: RADIUS.sm, transform: "rotate(-6deg)" }} />
                <img src={cardArt("3-circle-red")} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", borderRadius: RADIUS.sm, transform: "rotate(5deg)", boxShadow: lift }} />
              </>
            )}
          </span>
          <strong>{pile}</strong>
        </div>
      </div>

      <div
        role="group"
        aria-label="Nine cards on the table"
        style={{ display: "grid", gridTemplateColumns: `repeat(3, ${cardW}px)`, gap, position: "relative" }}
      >
        {Array.from({ length: SLOTS }, (_, i) => {
          const face = faces[i];
          const isUp = up[i];
          const clickable = (phase === "flip" && !touched.includes(i) && touched.length < 2) || (phase === "claim" && !picked.includes(i));
          const isPicked = picked.includes(i) && (phase === "claim" || phase === "right" || phase === "wrong");
          const verdict = phase === "right" && isPicked ? RAW.success : phase === "wrong" && isPicked ? COLORS.red : isPicked ? COLORS.blue : null;
          return (
            <button
              key={`${round}-${i}`}
              type="button"
              onClick={() => tapCard(i)}
              disabled={!clickable}
              aria-label={isUp && face ? face.label : `Face-down card ${i + 1}`}
              style={{
                all: "unset",
                position: "relative",
                width: cardW,
                aspectRatio: "107 / 150",
                cursor: clickable ? "pointer" : "default",
                perspective: 600,
                opacity: dealt ? (gone.includes(i) ? 0 : 1) : 0,
                transform: dealt ? (gone.includes(i) ? "translate(40px,-80px) scale(0.4)" : "none") : "translateY(-24px) scale(0.9)",
                transition: `opacity 320ms ease-out ${dealt && !gone.length ? i * 60 : 0}ms, transform 420ms cubic-bezier(.2,.8,.2,1) ${dealt && !gone.length ? i * 60 : 0}ms`,
                borderRadius: RADIUS.sm,
                outline: verdict ? `3px solid ${verdict}` : clickable ? "none" : "none",
                outlineOffset: 3,
              }}
              className={clickable ? "rules-tut-card hover:-translate-y-1" : undefined}
            >
              <span style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transition: `transform ${FLIP_MS}ms cubic-bezier(.3,.7,.3,1)`, transform: isUp ? "rotateY(180deg)" : "none" }}>
                <img src={CARD_BACK_URL} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", backfaceVisibility: "hidden", borderRadius: RADIUS.sm, boxShadow: lift }} />
                {face ? (
                  <img src={cardArt(face.id)} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", backfaceVisibility: "hidden", transform: "rotateY(180deg)", borderRadius: RADIUS.sm, boxShadow: lift }} />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* Caption + action */}
      <div aria-live="polite" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[6], maxWidth: 460, minHeight: mobile ? 150 : 140 }}>
        <h3 style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0, letterSpacing: 0 }}>{caption.title}</h3>
        <p style={body}>{caption.text}</p>
        <div style={{ display: "flex", gap: SPACE[4], flexWrap: "wrap", justifyContent: "center" }}>
          {phase === "deal" ? (
            <button type="button" onClick={() => setPhase("roll")} style={buttonStyle("ink", "md", { mobile })}>Let&apos;s go</button>
          ) : null}
          {phase === "roll" && rolled ? (
            <button type="button" onClick={() => setPhase("flip")} style={buttonStyle("ink", "md", { mobile })}>Got it</button>
          ) : null}
          {phase === "spot" ? (
            <button type="button" onClick={() => setPhase("claim")} style={{ ...buttonStyle("play", "lg", { mobile }), paddingInline: SPACE[12] }}>Whoop! Whoop!</button>
          ) : null}
          {phase === "wrong" ? (
            <button type="button" onClick={tryAgain} style={buttonStyle("ink", "md", { mobile })}>Try again</button>
          ) : null}
          {phase === "right" ? (
            <>
              <button type="button" onClick={restart} style={buttonStyle("neutral", "md", { mobile })}>Play again</button>
              <a href="#full-rules" style={{ ...buttonStyle("ink", "md", { mobile }), textDecoration: "none" }}>Read the full rules</a>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function captionFor(phase: Phase, s: { rolled: boolean; rolling: boolean; touched: number; picked: number }): { title: string; text: React.ReactNode } {
  switch (phase) {
    case "deal":
      return { title: "Try a round", text: <>Nine cards go face down in a 3 by 3 grid. The rest of the deck is the draw pile. Takes a minute.</> };
    case "roll":
      if (!s.rolled) return { title: "Roll the die", text: <>The die decides what counts as a match this round. Tap it.</> };
      return { title: "COLOR!", text: <>This round, <strong>any two cards of the same color</strong> are a match. Shape and number don&apos;t matter.</> };
    case "flip":
      return { title: `Your turn: flip two (${s.touched}/2)`, text: <>Tap a card. Everyone sees it for a moment, then it goes back face down. Try to remember it.</> };
    case "friend":
      return { title: "Now your friend flips two", text: <>Watch closely. Their flips are your clues too.</> };
    case "spot":
      return { title: "Seen two red cards?", text: <>You can call out any time, even on someone else&apos;s turn. Shout it!</> };
    case "claim":
      return { title: s.picked === 0 ? "Tap the first card" : "Now tap the second", text: <>Touch the two cards you think match. Once your finger lands on the second, no switching.</> };
    case "right":
      return { title: "Match! You keep the pair", text: <>Two new cards fill the gaps, and <strong>you roll the next rule.</strong> First to 12 cards wins.</> };
    case "wrong":
      return { title: "Not a match", text: <>In a real game those two stay face up for everyone, you put one card back from your pile, and you have one guess left this round.</> };
  }
}

function Die({ rolled, rolling, active, onRoll, mobile }: { rolled: boolean; rolling: boolean; active: boolean; onRoll: () => void; mobile: boolean }) {
  const size = mobile ? 52 : 60;
  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={!active}
      aria-label={rolled ? "Match Die: COLOR" : "Roll the Match Die"}
      className={active && !rolling ? "rules-tut-die-ready" : undefined}
      style={{
        all: "unset",
        boxSizing: "border-box",
        width: size,
        height: size,
        display: "grid",
        placeItems: "center",
        background: RAW.cream,
        border: `2px solid ${RAW.warmBlack}`,
        borderRadius: RADIUS.md,
        padding: SPACE[2],
        cursor: active ? "pointer" : "default",
        boxShadow: active ? `0 0 0 4px ${COLORS.orange}` : undefined,
        animation: rolling ? "rules-tut-roll 900ms cubic-bezier(.2,.7,.2,1)" : active ? "rules-tut-nudge 1.4s ease-in-out infinite" : undefined,
        ...textStyle("title", mobile),
        color: RAW.warmBlack,
      }}
    >
      {rolled ? <img src={DIE_ART.COLOR} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : rolling ? <img src={DIE_ART.SHAPE} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : "?"}
      <style>{`
        @keyframes rules-tut-roll { 0%{transform:rotate(0) scale(1)} 30%{transform:rotate(200deg) scale(1.15)} 60%{transform:rotate(330deg) scale(.95)} 100%{transform:rotate(360deg) scale(1)} }
        @keyframes rules-tut-nudge { 0%,100%{transform:rotate(0)} 50%{transform:rotate(-8deg) scale(1.05)} }
        @media (prefers-reduced-motion: reduce) { .rules-tut-die-ready{animation:none!important} }
      `}</style>
    </button>
  );
}
