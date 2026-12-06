import React from "react";
import { debugQueryOn } from "@/lib/previewHost";
import { type PublicState } from "@/lib/publicState";
import { type IntentAction } from "@/lib/multiplayer";

// -------- Diagnostic overlay (?debug=1) --------
//
// Inert unless window.location.search contains debug=1. Values are read
// live from props on every render — no snapshots. Never mutates state or
// intercepts pointer events.
const useDebugFlag = (): boolean => {
  const read = () =>
    typeof window !== "undefined" && debugQueryOn();
  const [on, setOn] = React.useState<boolean>(read);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = () => setOn(read());
    window.addEventListener("popstate", handler);
    window.addEventListener("hashchange", handler);
    return () => {
      window.removeEventListener("popstate", handler);
      window.removeEventListener("hashchange", handler);
    };
  }, []);
  return on;
};

export const PresenceDebugOverlay: React.FC<{
  mySeat: number | null;
  visitorId: string;
  seatMap: PublicState["seatMap"];
  reducerDisconnectedSeats: number[];
  presenceVisitorIds?: string[];
  heartbeatStale?: number[];
  awaySkip?: number[];
  hostDisconnectedSeats?: number[];
}> = ({
  mySeat,
  visitorId,
  seatMap,
  reducerDisconnectedSeats,
  presenceVisitorIds,
  heartbeatStale = [],
  awaySkip = [],
  hostDisconnectedSeats = [],
}) => {
  const on = useDebugFlag();
  if (!on) return null;
  const present = new Set(presenceVisitorIds ?? []);
  const total = seatMap.length;
  const presenceOnlyMissing = seatMap
    .filter((e) => !present.has(e.pid))
    .map((e) => e.seat);
  const connected = total - presenceOnlyMissing.length;
  return (
    <div
      style={{
        position: "absolute",
        bottom: 4,
        left: 4,
        zIndex: 1000,
        background: "rgba(35,31,32,0.88)",
        color: "#F8F2E9",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
        lineHeight: "14px",
        padding: "6px 8px",
        borderRadius: 4,
        maxWidth: 320,
        pointerEvents: "none",
        whiteSpace: "pre-wrap",
      }}
      aria-hidden="true"
      data-testid="presence-debug-overlay"
    >
      {`mySeat: ${mySeat ?? "-"}
pid: ${visitorId}
connected: ${connected}/${total}
presenceOnlyMissing: [${presenceOnlyMissing.join(",")}]
heartbeatStale: [${heartbeatStale.join(",")}]
awaySkip: [${awaySkip.join(",")}]
hostDisconnectedSeats: [${hostDisconnectedSeats.join(",")}]
reducer.disconnected: [${reducerDisconnectedSeats.join(",")}]
presenceIds: ${presenceVisitorIds ? presenceVisitorIds.length : "n/a"}`}
    </div>
  );
};

// Debug-only action buttons (?debug=1). Inert otherwise.
export const DebugControls: React.FC<{
  deckCount: number;
  isHost: boolean;
  onIntent: (a: IntentAction) => void;
}> = ({ deckCount, isHost, onIntent }) => {
  const on = useDebugFlag();
  // Host/solo only: joiners have no debug authority, so don't offer the UI.
  if (!on || !isHost) return null;
  return (
    <div style={{ position: "absolute", bottom: 4, right: 4, zIndex: 1001, display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
      <button
        type="button"
        onClick={() => onIntent({ type: "DEBUG_DRAIN_DECK" })}
        style={{
          background: "rgba(35,31,32,0.88)",
          color: "#F8F2E9",
          border: "1px solid #F8F2E9",
          borderRadius: 4,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 11,
          padding: "4px 8px",
          cursor: "pointer",
        }}
        data-testid="debug-drain-deck"
      >
        {`Drain draw pile (${deckCount})`}
      </button>
      <button
        type="button"
        onClick={() => onIntent({ type: "DEBUG_FORCE_END_GAME" })}
        style={{
          background: "rgba(35,31,32,0.88)",
          color: "#F8F2E9",
          border: "1px solid #F8F2E9",
          borderRadius: 4,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 11,
          padding: "4px 8px",
          cursor: "pointer",
        }}
        data-testid="debug-force-end-game"
      >
        Force End Game
      </button>
    </div>
  );
};
