import React from "react";
import { useSoloGame } from "@/hooks/useSoloGame";
import { useClassicResultRecorder } from "@/hooks/useClassicResultRecorder";
import { getVisitorId } from "@/lib/visitor";
import { FIXED_GRID } from "@/lib/togetherWindow";
import { GameShell } from "@/components/together/GameShell";
import { MultiplayerGameView } from "@/components/together/lazyViews";

export const SoloView: React.FC<{ onLeave: () => void; mobile: boolean }> = ({ onLeave, mobile }) => {
  // Every digital game is 3x3. Grid expansion stays a physical-game concept.
  const solo = useSoloGame(FIXED_GRID);
  // Record the finished solo game. Read-only: no dispatch, no reducer change.
  useClassicResultRecorder({
    snapshot: {
      phase: solo.publicState.phase,
      settleKind: solo.publicState.settleKind,
      settleBy: solo.statsSettleBy,
      settleToken: solo.statsSettleToken,
      scores: solo.publicState.scores,
      names: solo.publicState.seatMap.map((e) => e.display_name),
      roundNum: solo.publicState.roundNum,
      gameId: solo.gameId,
      messageType: solo.publicState.messageType,
    },
    isSolo: true,
    enabled: true,
    visitorId: getVisitorId(),
  });

  return (
    <GameShell mobile={mobile}>
    <MultiplayerGameView
      publicState={solo.publicState}
      mySeat={solo.mySeat}
      events={solo.events}
      rollCommit={solo.rollCommit}
      onIntent={solo.onIntent}
      onLeave={onLeave}
      mobile={mobile}
      roomId={solo.roomId}
      visitorId={solo.visitorId}
      isHost={true}
      soloMode={true}
      soloLevel={solo.level}
      onSoloLevel={solo.setLevel}
    />
    </GameShell>
  );
};
