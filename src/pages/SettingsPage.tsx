// ============================================================================
// Settings as a page (Felix, 13 Dec 2026): with the bottom tab bar, Settings
// is a tab like Play / Leaderboard / You instead of a modal. Same content as
// the SettingsSheet (rendered inline with `page`).
// ============================================================================

import React from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import DailyFrame from "@/components/DailyFrame";
import HomeControl from "@/components/HomeControl";
import MotionReveal from "@/components/MotionReveal";
import SettingsSheet from "@/components/SettingsSheet";
import MainTabBar, { MAIN_TAB_BAR_SPACE, homeNavPreview } from "@/components/MainTabBar";
import { useUmbrella } from "@/lib/launch";
import { GAME_COLUMN_MAX_W } from "@/lib/layout";
import { SPACE } from "@/lib/tokens";

const SettingsPage: React.FC = () => {
  const umbrella = useUmbrella();
  const navigate = useNavigate();
  const [newNav] = React.useState(() => umbrella && homeNavPreview() === "b");
  return (
    <DailyFrame gap={SPACE[6]} topControl={umbrella && !newNav} align="top" contentMaxWidth={GAME_COLUMN_MAX_W}>
      {umbrella && !newNav ? <HomeControl /> : null}
      <Helmet><meta name="robots" content="noindex, nofollow" /></Helmet>
      <MotionReveal index={0} style={{ width: "100%" }}>
        <SettingsSheet page product="home" onClose={() => navigate("/")} />
      </MotionReveal>
      {newNav ? (
        <>
          <MainTabBar active="settings" />
          <div aria-hidden="true" style={{ height: MAIN_TAB_BAR_SPACE, flex: "0 0 auto" }} />
        </>
      ) : null}
    </DailyFrame>
  );
};

export default SettingsPage;
