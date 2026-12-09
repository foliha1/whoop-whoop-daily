import React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect } from "react";
import { COLORS, FONT_FAMILY, RAW, SPACE, textStyle } from "@/lib/tokens";
import { PANEL, MUTED, RED, BLUE, ORANGE, R_BOX, BORDER_HEAVY, CARD_SHADOW } from "@/lib/togetherViewConstants";
import AutoFitText from "@/components/AutoFitText";
import { hapticImpact } from "@/lib/haptics";
import { type RollAttribute } from "@/lib/multiplayer";
import { MATCH_ART_SRC } from "@/components/MatchDie";
import { tr } from "@/lib/i18n";

/** Exported so the scripted How to Play demo can show the real call button. */
export type ButtonKind = "WHOOP" | "YOUR_ROLL" | "SELECT_MATCH" | "DISABLED";
const ButtonStyles: Record<ButtonKind, { bg: string; text: string; label: string }> = {
  WHOOP:        { bg: RED,    text: COLORS.onRed,     label: "Whoop! Whoop!" },
  YOUR_ROLL:    { bg: ORANGE, text: RAW.warmBlack, label: tr("Your Roll!") },
  SELECT_MATCH: { bg: BLUE,   text: COLORS.onBlue,     label: tr("Select Match") },
  DISABLED:     { bg: PANEL,  text: MUTED,   label: tr("Wait") },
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
          aria-label={tr("Waiting for roll")}
          style={{
            fontFamily: FONT_FAMILY, fontStyle: "italic", fontWeight: 400,
            fontSize: 18, lineHeight: "18px", color: RAW.warmBlack, opacity: 0.55,
            textAlign: "center", transform: "rotate(3.65deg)",
            userSelect: "none", pointerEvents: "none",
          }}
        >
          {tr("waiting")}<br/>{tr("for roll…")}
        </span>
      ) : (
        <img
          src={MATCH_ART_SRC[rule as RollAttribute]}
          alt={tr(rule === "SHAPE" ? "Match the shape" : rule === "COLOR" ? "Match the color" : "Match the number")}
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
        ...textStyle("gameAction", true),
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
