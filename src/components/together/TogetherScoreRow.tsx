import React from "react";
import { COLORS, FONT_FAMILY } from "@/lib/tokens";
import { INK, SURFACE, PANEL, MUTED, RED, BLUE, R_BOX, R_STRIP, BORDER_HEAVY } from "@/lib/togetherViewConstants";
import AutoFitText from "@/components/AutoFitText";
import { tr } from "@/lib/i18n";

export type BannerKind = "YOUR_FLIP" | "TOO_SLOW" | "CLAIM_ERROR" | "CLAIM_LATE" | "CLAIM_WAIT" | "PENALTY" | "CANCEL" | null;


const BannerStyles: Record<Exclude<BannerKind, null>, { bg: string; text: string; label: string; icon?: boolean }> = {
  YOUR_FLIP:   { bg: BLUE,    text: COLORS.onBlue, label: tr("YOUR FLIP!") },
  TOO_SLOW:    { bg: INK,     text: SURFACE, label: tr("SOMEONE BEAT YOU TO IT") },
  // GENUINE transport failure only: the arbiter never answered and the host
  // never spoke either. A claim the host explicitly refused is CLAIM_LATE.
  CLAIM_ERROR: { bg: RED,     text: COLORS.onRed, label: tr("CONNECTION ISSUE — TRY AGAIN") },
  // The host refused the claim (its window had already moved on). The network
  // was fine, so this must never be dressed up as a connection problem.
  CLAIM_LATE:  { bg: INK,     text: SURFACE, label: tr("JUST MISSED IT — TRY AGAIN") },
  // Unknown, not lost: the arbiter's answer never reached us, so we hold the
  // claim open and follow the host. Never phrased as being beaten to it.
  CLAIM_WAIT:  { bg: INK,     text: SURFACE, label: tr("SLOW CONNECTION — HOLD ON") },
  PENALTY:     { bg: MUTED,   text: SURFACE, label: tr("PENALTY") },
  // Ink text on the themed surface; the red lives in the X icon as the cue.
  CANCEL:      { bg: SURFACE, text: INK,     label: tr("Cancel Match"), icon: true },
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

export const ScoreRow: React.FC<{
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
        <span style={{ color: INK }}>{tr("Your Score:")}&nbsp;</span>
        <span style={{ color: RED }}>{score}</span>
      </div>
      <div style={box}>
        <span style={{ color: INK }}>{tr("Cards Left: {n}", { n: cardsLeft })}</span>
      </div>
    </div>
  );
};
