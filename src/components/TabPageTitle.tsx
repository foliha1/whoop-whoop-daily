// ============================================================================
// TabPageTitle (Felix, 13 Dec 2026): one big title, in the same spot, on every
// tab page of the bottom bar (Leaderboard, You, Settings). It is always the
// first thing in the page column, so it lands at the same height everywhere.
// ============================================================================

import React from "react";
import MotionReveal from "@/components/MotionReveal";
import { COLORS, textStyle } from "@/lib/tokens";

export const TAB_TITLE_HEIGHT = 64;

const TabPageTitle: React.FC<{ children: React.ReactNode; mobile: boolean }> = ({ children, mobile }) => (
  <MotionReveal index={0} style={{ width: "100%" }}>
    <h1
      data-testid="tab-page-title"
      style={{
        ...textStyle("hero", mobile),
        fontSize: mobile ? 40 : 48,
        lineHeight: 1,
        color: COLORS.ink,
        textAlign: "center",
        margin: 0,
        minHeight: TAB_TITLE_HEIGHT,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </h1>
  </MotionReveal>
);

export default TabPageTitle;
