import React, { useEffect, useState } from "react";
import { COLORS, RADIUS, SPACE, textStyle, panelStyle } from "@/lib/tokens";
import type { TableState } from "@/lib/tableServer";
import { serverNow } from "@/hooks/useServerClock";

/**
 * The in-game column. Multiplayer has no site header any more, so the 420px
 * cap and the desktop safe-area padding that used to live on the page wrapper
 * live here, around the board only.
 */
/**
 * Table server pause: fewer than two players are present, so the board is
 * frozen until someone comes back. Names who we are waiting for and how long
 * before the game ends.
 */
export const TablePausedNotice: React.FC<{ state: TableState; mobile: boolean }> = ({ state, mobile }) => {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(t);
  }, []);
  const names = state.waitingFor
    .map((seat) => state.seatMap.find((e) => e.seat === seat)?.display_name)
    .filter((n): n is string => !!n);
  const who = names.length ? names.join(" and ") : "a player";
  const left = state.pauseEndsAt ? Math.max(0, Math.ceil((state.pauseEndsAt - serverNow()) / 1000)) : null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "absolute",
        top: SPACE[8],
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 50,
        padding: `${SPACE[4]}px ${SPACE[8]}px`,
        borderRadius: RADIUS.sm,
        ...panelStyle("panel", 8),
        ...textStyle("control", mobile),
        fontStyle: "italic",
        color: COLORS.ink,
        pointerEvents: "none",
        whiteSpace: "nowrap",
      }}
    >
      Waiting for {who}…{left !== null ? ` ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : ""}
    </div>
  );
};

export const GameShell: React.FC<{ mobile: boolean; children: React.ReactNode }> = ({ mobile, children }) => (
  <div
    style={{
      width: "100%",
      maxWidth: 420,
      height: "var(--ww-vh)",
      margin: "0 auto",
      padding: mobile
        ? 0
        : "calc(8px + env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(8px + env(safe-area-inset-left))",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}
  >
    <React.Suspense fallback={null}>{children}</React.Suspense>
  </div>
);
