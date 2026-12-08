import React from "react";
import { createPortal } from "react-dom";
import { textStyle } from "@/lib/tokens";
import { INK, SURFACE, R_BOX } from "@/lib/togetherViewConstants";
import { usePortalHost } from "@/hooks/usePortalHost";
import { type RollCommitPayload } from "@/lib/multiplayer";
import RollHeroOverlay from "@/components/RollHeroOverlay";

/** Full-screen liveness veil. Portalled to body so it covers the whole
    viewport, not just the width-capped game column. */
export const ReconnectingOverlay: React.FC = () => {
  const portalHost = usePortalHost("mp-reconnecting");
  if (!portalHost) return null;
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed", inset: 0, zIndex: 1100,
        background: "rgba(35,31,32,0.85)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 24, pointerEvents: "auto",
      }}
    >
      <div style={{
        background: INK, color: SURFACE, border: `2px solid ${SURFACE}`,
        borderRadius: R_BOX, padding: "14px 22px", textAlign: "center",
        ...textStyle("label"),
      }}>
        Reconnecting…
      </div>
    </div>,
    portalHost,
  );
};

/** Full-screen dice-roll layer: the ROLLING scrim plus the hero die overlay.
    Portalled to body with position:fixed so it covers the entire viewport,
    not just the width-capped game column. home/target rects are measured
    with getBoundingClientRect (viewport coordinates), so the portal parent
    rect is a zero-origin rect at the viewport origin. */
export const RollOverlayPortal: React.FC<{
  isRolling: boolean;
  activeCommit: RollCommitPayload | null;
  heroRects: { home: DOMRect; target: DOMRect; launch?: DOMRect | null; launchSize?: number; launchRotate?: number; launchLabel?: [string, string]; launchCube?: number; launchPose?: { x: number; y: number } | null; launchSpin?: { x: number; y: number } | null } | null;
  onComplete: () => void;
}> = ({ isRolling, activeCommit, heroRects, onComplete }) => {
  const portalHost = usePortalHost("mp-roll");
  if (!portalHost) return null;
  const zeroParent = new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 900, pointerEvents: "none" }}>
      {/* ROLLING scrim — beneath the die overlay, above the play content.
          Pointer-events none so header controls stay reachable; the card
          grid and WHOOP button are blocked independently. */}
      <div
        aria-hidden
        style={{
          position: "absolute", inset: 0,
          background: "rgba(35,31,32,0.6)",
          opacity: isRolling ? 1 : 0,
          pointerEvents: "none",
          transition: "opacity 250ms ease",
        }}
      />
      {activeCommit && heroRects && (
        <RollHeroOverlay
          commit={activeCommit}
          homeRect={heroRects.home}
          targetRect={heroRects.target}
          launchRect={heroRects.launch}
          launchSize={heroRects.launchSize}
          launchRotate={heroRects.launchRotate}
          launchLabel={heroRects.launchLabel}
          launchCube={heroRects.launchCube}
          launchPose={heroRects.launchPose}
          launchSpin={heroRects.launchSpin}
          parentRect={zeroParent}
          onComplete={onComplete}
        />
      )}
    </div>,
    portalHost,
  );
};
