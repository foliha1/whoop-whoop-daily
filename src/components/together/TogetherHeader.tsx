import React from "react";
import { motion } from "motion/react";
import { House, X, Settings as SettingsIcon } from "lucide-react";
import { BORDER, FONT_FAMILY, RADIUS, SPACE, buttonStyle, panelStyle } from "@/lib/tokens";
import { createPortal } from "react-dom";
import { INK, SURFACE, ORANGE, R_BOX, BORDER_HEAVY } from "@/lib/togetherViewConstants";
import AutoFitText from "@/components/AutoFitText";
import { usePortalHost } from "@/hooks/usePortalHost";
import { useMotionExit } from "@/hooks/useMotionExit";
import { tr } from "@/lib/i18n";

// Top bar — 30px readout row. Settings and leave now live in the fixed
// site header, so this bar carries only the round / deck readout.
export const Header: React.FC<{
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
      aria-label={umbrella && solo ? tr("Home") : tr("Leave game")}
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
        <div style={half}><AutoFitText minScale={0.6} style={text}>{tr("Round: {n}", { n: round })}</AutoFitText></div>
        <div aria-hidden="true" style={{ width: 2, background: SURFACE, alignSelf: "stretch", flex: "none" }} />
        <div style={half}><AutoFitText minScale={0.6} style={text}>{tr("{n} Cards Left", { n: deckCount })}</AutoFitText></div>
      </div>
      <button
        type="button"
        className="mp-header-btn"
        onClick={onSettings}
        aria-label={tr("Settings")}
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
export const HEADER_FOCUS_CSS = `
.mp-header-btn:focus-visible { outline: 2px solid ${ORANGE}; outline-offset: 2px; }
`;

export const ModalShell: React.FC<{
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
