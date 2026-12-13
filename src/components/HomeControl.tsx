// ============================================================================
// HomeControl — the one top-left 44×44 slot shared by every non-Home screen
// when the umbrella is ON. `home` shows a house and goes to "/"; `leave`
// shows the red X the Daily uses once a run has started. Same box, same spot.
// Only rendered behind useUmbrella(); OFF screens never mount it.
// ============================================================================

import { tr } from "@/lib/i18n";
import React from "react";
import { ArrowLeft, House, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { BORDER, COLORS, RADIUS, buttonStyle } from "@/lib/tokens";

export const HOME_CONTROL_SIZE = 44;

const srOnly: React.CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1,
  overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0,
};

const HomeControl: React.FC<{
  /** "back" shows an arrow and goes to `to` (the Daily Archive uses it). */
  kind?: "home" | "leave" | "back";
  /** Back only: where the arrow goes. */
  to?: string;
  /** Overrides the spoken label. */
  label?: string;
  /** Leave only: opens the caller's confirmation. */
  onLeave?: () => void;
  /**
   * "inline" sits in the page's own layout instead of the fixed corner (the
   * Daily board puts it square above its header). It keeps the same box and
   * stays above the start dialog's scrim.
   */
  placement?: "corner" | "inline";
  /** Leave only: "dark" draws the X like the Home box (ink fill, cream icon). */
  tone?: "danger" | "dark";
}> = ({ kind = "home", onLeave, placement = "corner", tone = "danger", to = "/", label }) => {
  const navigate = useNavigate();
  const leave = kind === "leave";
  const back = kind === "back";
  const spoken = label ?? (leave ? tr("Leave today's Daily") : back ? tr("Back") : tr("Home"));
  return (
    <button
      type="button"
      className="ww-press ww-home-control"
      data-testid={leave ? "daily-leave" : back ? "back-control" : "home-control"}
      aria-label={spoken}
      onClick={() => (leave ? onLeave?.() : navigate(back ? to : "/"))}
      style={{
        ...(placement === "inline"
          ? { position: "relative" as const }
          : {
              position: "fixed" as const,
              top: "calc(env(safe-area-inset-top) + 12px)",
              // Large screens: line up with the left edge of the ~420px game column,
              // in a clear band above the content (Felix, 13 Dec 2026), like a back
              // button in an app bar. Phones keep the 12px corner.
              left: "max(calc(env(safe-area-inset-left) + 12px), calc(50vw - 210px))",
            }),
        zIndex: 60,
        flex: "0 0 auto",
        width: HOME_CONTROL_SIZE,
        height: HOME_CONTROL_SIZE,
        boxSizing: "border-box",
        padding: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        ...(leave && tone === "danger"
          ? { ...buttonStyle("danger", "md"), width: HOME_CONTROL_SIZE, height: HOME_CONTROL_SIZE, padding: 0 }
          : { background: COLORS.ink, color: COLORS.surface, border: BORDER.heavy, borderRadius: RADIUS.sm }),
      }}
    >
      {leave ? <X size={22} aria-hidden="true" /> : back ? <ArrowLeft size={22} aria-hidden="true" /> : <House size={22} aria-hidden="true" />}
      <span style={srOnly}>{leave ? tr("Leave") : back ? spoken : tr("Home")}</span>
    </button>
  );
};

export default HomeControl;
