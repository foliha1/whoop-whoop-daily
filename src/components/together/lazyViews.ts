import React from "react";

// The game board and both How to Play flows load on demand, so Home paints
// without them. They are fetched once Home has painted (see the prefetch in
// MultiplayerWindow), so a tap on Solo or How to Play rarely waits.
export const loadGameView = () => import("@/components/MultiplayerGameView");
export const loadClassicDemo = () => import("@/components/ClassicDemo");
export const loadDailyHowTo = () => import("@/components/DailyHowToSteps");
export const MultiplayerGameView = React.lazy(loadGameView);
export const ClassicDemo = React.lazy(loadClassicDemo);
export const DailyHowToSteps = React.lazy(loadDailyHowTo);
