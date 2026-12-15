import { useEffect, useRef, useState } from "react";
import { Shine } from "@/components/Shine";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useCardLift } from "@/lib/cardLift";
import { Card, CARD_BACK_PATH } from "@/cardData";
import { COLORS, RADIUS } from "@/lib/tokens";
import { CARD_FLIP_MS, SELECT_PULSE_MS } from "@/lib/animationTiming";
import { SPOOK_AT_LOAD, colorWord, skinArt, useSkin } from "@/lib/skin";


// Active-claim breathing: one SELECT_PULSE_MS loop, both halves eased with
// cubic-bezier(0.5, 0, 0.5, 1). Motion runs it so that when the pulse ends
// (the second card is picked) scale and glow ease back to rest from wherever
// they are, instead of snapping off mid-breath.
const PULSE_LOOP = {
  duration: SELECT_PULSE_MS / 1000,
  ease: [0.5, 0, 0.5, 1] as const,
  repeat: Infinity,
};
/** How long the pulse takes to settle to rest once it stops. */
export const PULSE_SETTLE_MS = 240;
const PULSE_SETTLE = { duration: PULSE_SETTLE_MS / 1000, ease: [0.33, 0, 0.2, 1] as const };

// Flip depth. The shadow and lift come from useCardLift (src/lib/cardLift.ts).
const FLIP_PERSPECTIVE = 600;

// Touch and hover. A press sinks the card into the table (smaller, tighter
// shadow) and springs back on release; a mouse hover lifts it a little (bigger,
// softer shadow). Both sit on the same layer as the claim pulse.
const PRESS_SCALE = 0.04;
const HOVER_SCALE = 0.02;
const PRESS_DOWN = { duration: 0.08, ease: [0.33, 0, 0.2, 1] as const };
const PRESS_UP = { type: "spring", stiffness: 520, damping: 22, mass: 0.6 } as const;
const HOVER_EASE = { duration: 0.18, ease: [0.33, 0, 0.2, 1] as const };
/** Selection outline fade on deselect: matches its 120ms fade-in. */
const SELECT_FADE_OUT = { duration: 0.12, ease: [0.4, 0, 1, 1] as const };
const canHover = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(hover: hover) and (pointer: fine)").matches === true;

interface GameCardProps {
  card: Card;
  faceUp: boolean;
  onClick?: () => void;
  highlighted?: boolean;
  matched?: boolean;
  wrong?: boolean;
  shrinking?: boolean;
  entering?: boolean;
  enterDelay?: number;
  shaking?: boolean;
  fill?: boolean;
  /** When false the card is presentational only: no cursor, no press/hover
   *  feedback, no keyboard/click handling. Used while another seat holds an
   *  open claim so taps read as "not my turn" rather than "game frozen". */
  interactive?: boolean;
  /** Locked to the viewing player only (wrong-claim lockout). Reads as "not
   *  for you": quieter face, `not-allowed` cursor, no taps. Other players
   *  still see the same card as a normal, takeable face-up card. */
  unavailable?: boolean;
  /** Loops the shared active-claim pulse. The parent enables it for every
   *  available card so the grid breathes as one board. */
  pulsing?: boolean;
  /** Draw the card's own drop shadow, which moves, flips and lifts with it. */
  shadow?: boolean;
  /** Remount key for the deal-in wrapper; changing it replays the animation. */
  dealKey?: string | number;
  /** Stagger index for the deal-in animation (`--ww-deal-i`). */
  dealIndex?: number;
  /** Receives the selection wash element so callers can await its animationend. */
  washRef?: (el: HTMLDivElement | null) => void;
  /** Corner radius in px. Defaults to the board's value; How to Play passes a
   *  width-proportional radius (see `cardRadius`) because its cards are drawn
   *  at several fixed sizes rather than one fluid board size. */
  radius?: number;
  /** Local "opening" acknowledgment while the host's flip is in flight. Never
   *  reveals the face: a press plus a subtle ring, cleared smoothly. */
  opening?: boolean;
  /** Fires on pointerdown, before click, so the acknowledgment is immediate. */
  onPressStart?: () => void;
  /** Board position. Under Holiday Snow it picks the back's snow-cap shape,
   *  so neighbouring cards differ and a card keeps its shape on re-render. */
  slot?: number;
  /** Live play: the back stays plain, no Holiday Snow cap. */
  plainBack?: boolean;
}




const GameCard = ({
  card,
  faceUp,
  onClick,
  highlighted,
  matched,
  wrong,
  shrinking,
  entering,
  enterDelay = 0,
  shaking,
  fill,
  pulsing = false,
  shadow = false,
  interactive = true,
  unavailable = false,
  dealKey,
  dealIndex,
  washRef,
  radius = RADIUS.md,
  opening = false,
  onPressStart,
  slot,
  plainBack = false,
}: GameCardProps) => {


  const [focusVis, setFocusVis] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [cardW, setCardW] = useState(0);
  // Subscribed so a skin toggle re-renders the board; skinArt does the map.
  useSkin();

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setCardW(w);
    });
    ro.observe(el);
    setCardW(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  const k = cardW > 0 ? cardW / 104.333 : 0;

  // Sticky front face: when the face is taken away (card cleared / returned to
  // the pile) the flip-down is still mid-rotation, so swapping the front <img>
  // to the card back immediately shows the back through the front face. Keep
  // the last known face mounted for the length of the flip instead.
  const lastFaceRef = useRef<string | null>(card.svgPath || null);
  if (card.svgPath) lastFaceRef.current = card.svgPath;
  const [stickyFace, setStickyFace] = useState<string | null>(lastFaceRef.current);
  useEffect(() => {
    if (card.svgPath) {
      setStickyFace(card.svgPath);
      return;
    }
    const t = setTimeout(() => setStickyFace(null), CARD_FLIP_MS);
    return () => clearTimeout(t);
  }, [card.svgPath]);
  const frontFace = card.svgPath || stickyFace;
  const reduceMotion = useReducedMotion();

  // One value drives the whole pulse: the card's scale. The stroke and glow
  // brightness are read straight off it (1 → 0, 0.96 → full), so they can
  // never drift apart, and when the pulse stops both ease back together.
  const pulseScale = useMotionValue(pulsing && reduceMotion ? 0.96 : 1);
  const pulseGlow = useTransform(pulseScale, [1, 0.96], [0, 1]);
  const [glowOn, setGlowOn] = useState(pulsing);
  useEffect(() => {
    if (pulsing) setGlowOn(true);
    if (reduceMotion) {
      pulseScale.set(pulsing ? 0.96 : 1);
      if (!pulsing) setGlowOn(false);
      return;
    }
    const run = pulsing
      ? animate(pulseScale, [1, 0.96, 1], PULSE_LOOP)
      : animate(pulseScale, 1, PULSE_SETTLE);
    if (!pulsing) run.then(() => setGlowOn(false));
    return () => run.stop();
  }, [pulsing, reduceMotion, pulseScale]);

  // One value drives the flip; the lift and the shadow are read off it.
  const flipAngle = useMotionValue(faceUp ? 0 : 180);
  useEffect(() => {
    const to = faceUp ? 0 : 180;
    if (reduceMotion) { flipAngle.set(to); return; }
    const run = animate(flipAngle, to, { duration: CARD_FLIP_MS / 1000, ease: [0.4, 0, 0.2, 1] });
    return () => run.stop();
  }, [faceUp, reduceMotion, flipAngle]);
  // Press (0..1) and hover (0..1) feed the card's elevation: press sinks it,
  // hover lifts it. The shadow reads the total through useCardLift.
  const press = useMotionValue(0);
  const hover = useMotionValue(0);
  const elevation = useTransform(() => 0.4 * hover.get() - press.get());
  const touchScale = useTransform(
    () => pulseScale.get() * (1 - PRESS_SCALE * press.get()) * (1 + HOVER_SCALE * hover.get()),
  );
  const { scale: flipScale, shadow: shadowCss, shadowScaleX } = useCardLift(flipAngle, elevation);
  // The visible face's angle: past 90° the back is showing, which looks like
  // the front turned the other way. Overlays use it to match the card's
  // outline without ever showing their own reverse side.
  const overlayAngle = useTransform(flipAngle, (a) => (a > 90 ? a - 180 : a));

  const boxShadow = undefined;


  let outerTransform = "";
  const outerTransition = "transform 0.4s ease, opacity 0.4s ease";
  let outerOpacity = 1;

  if (shrinking) {
    outerTransform = "scale(0.5)";
    outerOpacity = 0;
  }

  const animStyle = wrong || matched
    ? undefined
    : entering
    ? `card-enter-${card.id} 0.3s ease ${enterDelay}ms both`
    : "none";

  const shapeLabel = card.shape === "tri" ? "triangle" : card.shape;
  const ariaLabel = faceUp
    ? `${SPOOK_AT_LOAD ? colorWord(card.color) : card.color} ${shapeLabel}, ${card.number}`
    : `Card ${card.id}, face down`;

  // NOTE: matched intentionally gets NO `ww-great` here. The scale/slide is
  // performed by a flying copy rendered in a fixed-position layer above the
  // grid; the real card only keeps its green wash + ring in place.
  // Selection is a one-shot hold animation; removing the class ends it
  // immediately with no exit transition.
  // `ww-no-press` opts the card out of the global coarse-pointer press
  // treatment (scale 0.95 + 200ms ease back). On a card that press/release
  // sprung the whole tile right after a claim selection and read as a stray
  // bounce just before the reveal flip. Cards have their own selection
  // feedback (wash + ring), so the generic press is redundant here.
  const wrapperClass = `${wrong ? "ww-wrong " : ""}${shrinking ? "ww-card-shrink " : ""}${onPressStart ? "ww-tap-target " : ""}${opening ? "ww-card-pressed " : ""}ww-no-press ww-game-card`;


  // "Not for you": the viewing player already burned this card on a wrong
  // claim this round. Quiet, static, no animation — it must not read as an
  // error. Other seats render the very same card fully available.
  const tappable = interactive && !unavailable;
  const pressTo = (v: number) => {
    if (reduceMotion) return;
    animate(press, v, v ? PRESS_DOWN : PRESS_UP);
  };
  const hoverTo = (v: number) => {
    if (reduceMotion) return;
    animate(hover, v, HOVER_EASE);
  };
  // A card that stops being tappable mid-press or mid-hover settles back.
  useEffect(() => {
    if (tappable) return;
    if (press.get() !== 0) animate(press, 0, PRESS_UP);
    if (hover.get() !== 0) animate(hover, 0, HOVER_EASE);
  }, [tappable, press, hover]);
  const UNAVAILABLE_OPACITY = 0.4;

  return (
    <div
      ref={wrapperRef}
      role={tappable ? "button" : undefined}
      tabIndex={tappable ? 0 : -1}
      aria-label={unavailable ? `${ariaLabel}, unavailable to you` : ariaLabel}
      aria-disabled={tappable ? undefined : true}
      className={wrapperClass}

      style={{
        perspective: 600,
        width: "100%",
        height: fill ? "100%" : undefined,
        aspectRatio: fill ? undefined : "5/7",
        cursor: unavailable ? "not-allowed" : interactive ? "pointer" : "default",
        position: "relative",
        // Claim pulse stroke/glow extends just beyond the card edge. Clipping
        // here made the whole-board pulse effectively invisible; each face
        // already owns its rounded clipping, so the outer hit-area can safely
        // allow the presentational layers to paint without affecting layout.
        overflow: "visible",
        borderRadius: radius,
        boxShadow,
        transformOrigin: "center",
        ["--ww-k" as string]: String(k),
        transform: shrinking ? outerTransform : undefined,
        opacity: shrinking ? outerOpacity : unavailable ? UNAVAILABLE_OPACITY : undefined,
        transition: shrinking ? outerTransition : undefined,
        animation: animStyle,
        outline: focusVis ? `2px solid ${COLORS.blue}` : "none",
        outlineOffset: 2,
        WebkitTapHighlightColor: tappable ? undefined : "transparent",
        // No double-tap-zoom wait on Safari, so taps dispatch immediately.
        touchAction: "manipulation",
      }}
      onClick={tappable ? onClick : undefined}
      onPointerDown={tappable ? () => { pressTo(1); onPressStart?.(); } : undefined}
      onPointerUp={tappable ? () => pressTo(0) : undefined}
      onPointerCancel={() => pressTo(0)}
      onPointerEnter={tappable ? (e) => { if (e.pointerType === "mouse" && canHover()) hoverTo(1); } : undefined}
      onPointerLeave={() => { pressTo(0); hoverTo(0); }}
      onKeyDown={tappable ? (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick?.();
        }
      } : undefined}

      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setFocusVis(true); }}
      onBlur={() => setFocusVis(false)}
    >
      {/* Inner wrapper: carries the deal-in animation so the outer tappable
          element (position + hit area) never moves mid-deal. */}
      <div
        key={dealKey}
        className={dealIndex !== undefined ? "ww-deal" : undefined}
        style={{
          position: "absolute",
          inset: 0,
          ...(dealIndex !== undefined
            ? { ["--ww-deal-i" as string]: String(dealIndex) }
            : {}),
        }}
      >
      {/* Deal-in and claim breathing need separate transform layers. Both can
          be active on a freshly refilled card; sharing one element lets the
          later animation declaration replace the other one's transform. */}
      <motion.div
        className="ww-select-pulse-scale"
        style={{
          position: "absolute", inset: 0, transformOrigin: "center", scale: touchScale,
          // The flip's direct parent owns the perspective, so the card turns
          // with real depth (an ancestor's perspective does not reach it).
          perspective: FLIP_PERSPECTIVE,
        }}
      >
      {shadow && (
        <motion.div
          aria-hidden="true"
          style={{
            position: "absolute", inset: 0, borderRadius: radius,
            pointerEvents: "none", boxShadow: shadowCss, scaleX: shadowScaleX,
          }}
        />
      )}
      {/* Motion drives the flip from one angle value: it continues from
          wherever the card is, so a reversed or re-sent flip never jumps. */}
      <motion.div
        className="ww-card-flip"
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          transformStyle: "preserve-3d",
          rotateY: flipAngle,
          scale: flipScale,
        }}
      >

        {/* Front */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backfaceVisibility: "hidden",
            borderRadius: radius,
            overflow: "hidden",
            boxShadow,
          }}
        >
          {/* Always mounted: unmounting inside a preserve-3d subtree rebuilds
              the compositor layer and hitches the flip. When no card is known
              we keep a cached image loaded but fully transparent. Opacity must
              snap ON instantly: the cubic-bezier flip passes edge-on well
              before the 250ms midpoint, so a delayed fade leaves a window
              where the front face faces the viewer but is still transparent —
              the "flash" seen on selection. Hiding while edge-on is already
              handled by backface-visibility. The delayed fade is kept only for
              clearing (post flip-down), where timing no longer matters. */}
          <img
            src={frontFace ? skinArt(frontFace) : skinArt(CARD_BACK_PATH, slot, plainBack)}
            alt={frontFace ? card.id : ""}
            aria-hidden={frontFace ? undefined : true}
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              opacity: frontFace ? 1 : 0,
              transition: frontFace ? "none" : "opacity 0s linear 250ms",
            }}

            draggable={false}
          />
        </div>


        {/* Back */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backfaceVisibility: "hidden",
            borderRadius: radius,
            overflow: "hidden",
            boxShadow,
            transform: "rotateY(180deg)",
          }}
        >
          <img
            src={skinArt(CARD_BACK_PATH, slot, plainBack)}
            alt="card back"
            style={{ width: "100%", height: "100%", display: "block" }}
            draggable={false}
          />
        </div>
      </motion.div>

      {/* Card overlays: tap outline, selection, claim pulse, wrong and match
          treatments. They ride the same layers as the card (deal-in, pulse,
          press, shake) and copy the flip's visible outline: the same narrowing,
          perspective and lift, but never turning over, so a selected or
          pulsing card's outline stays glued to the card while it flips. */}
      <motion.div
        aria-hidden="true"
        className="ww-card-overlays"
        style={{
          position: "absolute", inset: 0, borderRadius: radius,
          pointerEvents: "none",
          rotateY: overlayAngle,
          scale: flipScale,
        }}
      >
        {/* Shared active-claim stroke, inside the scaled wrapper so stroke,
            glow and scale stay locked together. */}
        {glowOn && !wrong && !matched && (
          <motion.div className="ww-select-pulse" style={{ zIndex: 4, opacity: pulseGlow }} />
        )}
        {onPressStart && (
          <div
            aria-hidden
            className={`ww-card-opening${opening ? " is-on" : ""}`}
            style={{ zIndex: 3, borderRadius: radius }}
          />
        )}

        {/* Selection fades in (CSS, 120ms) and, on deselect, fades back out
            instead of vanishing. */}
        <AnimatePresence>
          {highlighted && !wrong && !matched && (
            <motion.div
              key="selected"
              exit={{ opacity: 0, transition: reduceMotion ? { duration: 0 } : SELECT_FADE_OUT }}
              style={{ position: "absolute", inset: 0, borderRadius: radius, zIndex: 2 }}
            >
              <div ref={washRef} className="ww-select-wash" style={{ zIndex: 2 }} />
              <div className="ww-select-ring" style={{ zIndex: 3 }} />
            </motion.div>
          )}
        </AnimatePresence>



        {wrong && (
          <>
            <div className="ww-wrong-wash" style={{ zIndex: 4 }} />
            <div className="ww-wrong-ring" style={{ zIndex: 5 }} />
          </>
        )}

        {matched && !wrong && (
          <>
            <div
              className="ww-great-wash"
              style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 4 }}
            />
            <Shine once delay="var(--ww-great-delay, 300ms)" style={{ zIndex: 5 }} />
            <div
              className="ww-great-ring"
              style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 6 }}
            />
          </>
        )}
      </motion.div>
      </motion.div>
      </div>
    </div>
  );
};

export default GameCard;
