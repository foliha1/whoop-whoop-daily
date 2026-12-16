// The player's own long-term score. Presentation only; all scoring stays in the points RPC.
import HomeControl from "@/components/HomeControl";
import React from "react";
import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router-dom";
import { Check, ChevronLeft } from "lucide-react";
import DailyFrame from "@/components/DailyFrame";
import DailyLegalFooter from "@/components/DailyLegalFooter";
import CurrentTierBadge from "@/components/CurrentTierBadge";
import MotionReveal from "@/components/MotionReveal";
import CardFlipLoader from "@/components/CardFlipLoader";
import YouBadgeShelf from "@/components/YouBadgeShelf";
import AllBadgesDialog from "@/components/AllBadgesDialog";
import { streakBadgesFrom, withStreakBadges } from "@/lib/streakBadges";
import { skillBadgesFrom } from "@/lib/skillBadges";
import { dailyLevelBadgesFrom, soloLevelBadgesFrom } from "@/lib/levelBadges";
import { MATCH_RECORDED_EVENT, fetchMatchHistory, localMatchHistory } from "@/lib/playerStats";
import type { EarnedBadge } from "@/lib/whoopPoints";
import { DAILY_100_NUMBER, hasDaily100Keepsake, withKeepsake } from "@/lib/daily100";
import YouScoreTiles from "@/components/YouScoreTiles";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePointsPopulationState, useWhoopPointsState } from "@/hooks/useWhoopPoints";
import { fetchDailyResults, fetchDailyStats, fetchFirstAttempt, type DailyStats } from "@/lib/dailyResults";
import { useSubscriberStatus } from "@/hooks/useSubscriberStatus";
import { STUDY_LEVELS_ENABLED } from "@/lib/featureFlags";
import { studyLevelBonus } from "@/lib/studyLevels";
import { formatPoints, DECAY_PER_DAY, DECAY_PROTECTED_POINTS, GRACE_DAYS, MAX_POINTS_PER_GAME, POINT_FIRST_TRY_MAX } from "@/lib/whoopPoints";
import { SCORE_LABEL, TIER_LADDER, badgeArt, tierName, tierRange } from "@/lib/whoopTiers";
import { enterThemeZone, leaveThemeZone, prewarmTheme } from "@/lib/sounds";
import { screenMusic } from "@/lib/screenMusic";
import { BORDER, COLORS, FONT_SIZE, RADIUS, RAW, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { afterPaintIdleOrInteraction } from "@/lib/deferredWork";
import DisplayNameEditor from "@/components/DisplayNameEditor";
import { useUmbrella } from "@/lib/launch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StatInfoTile } from "@/components/StatInfo";
import PlayStatsBlock from "@/components/PlayStatsBlock";
import LevelCountStrip from "@/components/LevelCountStrip";
import { useDailyLevelCounts } from "@/hooks/useDailyLevelCounts";
import { PLAY_MODES, PLAY_MODE_BUTTON } from "@/lib/playModeTheme";
import { tr, trn } from "@/lib/i18n";
import SignInPrompt from "@/components/SignInPrompt";
import TabPageTitle from "@/components/TabPageTitle";
import MainTabBar, { MAIN_TAB_BAR_SPACE, homeNavPreview } from "@/components/MainTabBar";
import { useAccountGate } from "@/hooks/useAccountGate";

/** Sign-in art for You: a fan of badges, mostly non-tier (Felix, 13 Dec 2026): streak, a tier, a skill badge. */
const YOU_ART_BADGES = ["streak-30", TIER_LADDER[TIER_LADDER.length - 1].tier, "perfect-day"] as const;
const YouArt: React.FC = () => (
  <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: SPACE[2] }}>
    {YOU_ART_BADGES.filter((key) => badgeArt(key)).map((key, i) => (
      // Badges toss in: the sides first, the centre last (Felix, 13 Dec 2026).
      <div key={key} style={{ transform: `translateY(${i === 1 ? -12 : 0}px)` }}>
        <div
          className="ww-art-toss"
          style={{ ["--ww-art-r0" as string]: `${(i - 1) * 30}deg`, ["--ww-art-r1" as string]: `${(i - 1) * 10}deg`, ["--ww-art-delay" as string]: `${[60, 260, 160][i]}ms` }}
        >
          <CurrentTierBadge tier={key} size={i === 1 ? 120 : 92} />
        </div>
      </div>
    ))}
  </div>
);

// Intense alone earns a bonus (studyLevelBonus): +0.5 for each solved round.
const BEST_DAY = MAX_POINTS_PER_GAME + (STUDY_LEVELS_ENABLED ? studyLevelBonus("blink", 3) : 0);
const EARN_ROWS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "Played", value: "+1" },
  { label: "Round Solved on First Try", value: tr("+1 to +{n}", { n: POINT_FIRST_TRY_MAX }) },
  { label: "No Peek", value: "+1" },
  ...(STUDY_LEVELS_ENABLED ? [{ label: "Intense Bonus, per Round Solved", value: `+${studyLevelBonus("blink", 1)}` }] : []),
  { label: "Best Possible Day", value: `+${BEST_DAY}` },
];

const sectionLabel = (label: string, mobile: boolean) => (
  <h2 style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, margin: 0 }}>{label}</h2>
);

const YouPage: React.FC = () => {
  const umbrella = useUmbrella();
  // ?tab=solo / ?tab=together opens that tab (Solo results link here).
  const [activeTab, setActiveTab] = React.useState(() => {
    const tab = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return tab === "solo" || tab === "together" ? tab : "daily";
  });
  const mobile = useIsMobile();
  const location = useLocation();
  const backToResults = (location.state as { wwReturn?: string } | null)?.wwReturn === "results";
  const { points, loading } = useWhoopPointsState();
  const { population, loading: populationLoading } = usePointsPopulationState();
  const { email: accountEmail } = useSubscriberStatus();
  // New nav preview (Felix, 13 Dec 2026): You is a tab; signed-out players get a sign-in moment first.
  const [newNav] = React.useState(() => umbrella && homeNavPreview() === "b");
  const { ready: accountReady, signedIn } = useAccountGate();
  const [deviceStats, setDeviceStats] = React.useState(false);
  const promptFirst = umbrella && accountReady && !signedIn && !accountEmail && !deviceStats;
  const [stats, setStats] = React.useState<DailyStats | null>(null);
  const [savedDaily100, setSavedDaily100] = React.useState(false);
  const [streakBadges, setStreakBadges] = React.useState<EarnedBadge[]>([]);
  // Dailies played per level (Felix, 14 Dec 2026: counts live here, not on results).
  const dailyLevelCounts = useDailyLevelCounts({ enabled: STUDY_LEVELS_ENABLED });
  React.useEffect(() => {
    let live = true;
    void fetchDailyStats().then((result) => { if (live) setStats(result); });
    return () => { live = false; };
  }, []);
  // Skill and streak badges come from the identity-scoped server history, so they follow
  // a signed-in player across devices and backfill streaks from before launch.
  React.useEffect(() => {
    let live = true;
    void fetchDailyResults().then((rows) => {
      if (live) setStreakBadges([...skillBadgesFrom(rows), ...streakBadgesFrom(rows), ...dailyLevelBadgesFrom(rows)]);
    });
    return () => { live = false; };
  }, [accountEmail]);
  // Solo level badges (Beat Relaxed / Focused / Intense FELIX, Hat Trick) come from
  // the match history, which knows which FELIX was played (Felix, 16 Dec 2026:
  // they were missing from the shelf and the All Badges grid).
  const [soloBadges, setSoloBadges] = React.useState<EarnedBadge[]>(() => soloLevelBadgesFrom(localMatchHistory()));
  React.useEffect(() => {
    let live = true;
    const load = () => {
      setSoloBadges(soloLevelBadgesFrom(localMatchHistory()));
      void fetchMatchHistory().then((history) => { if (live) setSoloBadges(soloLevelBadgesFrom(history)); }).catch(() => {});
    };
    load();
    window.addEventListener(MATCH_RECORDED_EVENT, load);
    return () => { live = false; window.removeEventListener(MATCH_RECORDED_EVENT, load); };
  }, [accountEmail]);
  React.useEffect(() => {
    let live = true;
    setSavedDaily100(false);
    void fetchFirstAttempt(DAILY_100_NUMBER, accountEmail).then((result) => {
      if (live) setSavedDaily100(result !== null);
    });
    return () => { live = false; };
  }, [accountEmail]);
  // You plays the lobby's track, so Home -> You keeps the same song going
  // (Felix, 15 Dec 2026).
  React.useEffect(() => {
    const track = screenMusic("entry", umbrella) ?? undefined;
    const cancel = afterPaintIdleOrInteraction(() => prewarmTheme(track));
    enterThemeZone(track);
    return () => { cancel(); leaveThemeZone(); };
  }, [umbrella]);

  const tile: React.CSSProperties = {
    boxSizing: "border-box", minWidth: 0, border: BORDER.heavy,
    borderRadius: RADIUS.md, background: COLORS.panel,
  };
  const creamTile: React.CSSProperties = { ...tile, background: COLORS.surface };
  const section: React.CSSProperties = {
    width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[8],
  };
  const currentShare = points && population?.tiers.find((row) => row.tier === points.tier);
  const nextTier = points?.nextTierThreshold === null ? null :
    TIER_LADDER.find((row) => row.floor === points?.nextTierThreshold);
  const earnedKeys = new Set(points?.badges.map((badge) => badge.key) ?? []);
  const soloOnly = soloBadges.map(({ key, earnedOn }) => ({ key, earnedOn }));
  const displayedBadges = points
    ? withStreakBadges(withKeepsake(points.badges, savedDaily100 || hasDaily100Keepsake()), [...streakBadges, ...soloOnly])
    : [];

  const tabBar = newNav ? (
    <>
      <MainTabBar active="you" />
      <div aria-hidden="true" style={{ height: MAIN_TAB_BAR_SPACE, flex: "0 0 auto" }} />
    </>
  ) : null;

  if (promptFirst) {
    return (
      <DailyFrame gap={SPACE[6]} topControl={!newNav} align="center" contentMaxWidth={420} tone="panel">
        {newNav ? null : <HomeControl />}
        <Helmet><meta name="robots" content="noindex, nofollow" /></Helmet>
        <div style={{ width: "100%" }}>
          <SignInPrompt
            testId="you-signin"
            art={<YouArt />}
            headline={tr("Keep track of your\nstats and badges!")}
            body={tr("Sign in with your email to keep your streak, score and badges on any device.")}
            mobile={mobile}
            footer={
              // Stats already saved in this browser stay one tap away without signing in.
              <button
                type="button"
                data-testid="you-device-stats"
                onClick={() => setDeviceStats(true)}
                style={{ ...textStyle("caption", mobile), color: COLORS.ink, background: "transparent", border: "none", padding: SPACE[2], textDecoration: "underline", cursor: "pointer" }}
              >
                {tr("Not now, show my stats on this device")}
              </button>
            }
          />
        </div>
        {tabBar}
      </DailyFrame>
    );
  }

  return (
    <DailyFrame gap={SPACE[6]} wide topControl={umbrella && !newNav} align={umbrella ? "top" : "center"}>
      {umbrella && !newNav ? <HomeControl /> : null}
      <Helmet><meta name="robots" content="noindex, nofollow" /></Helmet>
      <div style={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "stretch", gap: SPACE[20] }}>
        {newNav ? <TabPageTitle mobile={mobile}>{tr("You")}</TabPageTitle> : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: SPACE[4] }}>
          <MotionReveal index={0} style={{ justifySelf: "start" }}>
            {umbrella ? <span aria-hidden="true" /> : (
            <Link to={umbrella ? "/daily" : "/"} state={backToResults ? { wwOpenResult: true } : undefined} className="ww-press" style={buttonStyle("ink", "md", { mobile })}>
              <ChevronLeft size={SPACE[8]} strokeWidth={2} aria-hidden="true" />{tr("Back")}
            </Link>
            )}
          </MotionReveal>
          <MotionReveal index={1}>
            <h1 style={{ ...textStyle("title", mobile), color: COLORS.ink, textAlign: "center", margin: 0 }}>{tr("Your Stats")}</h1>
          </MotionReveal>
          <span aria-hidden="true" />
        </div>
        )}

        {umbrella && <MotionReveal index={2} style={section}><DisplayNameEditor mobile={mobile} /></MotionReveal>}
        <Tabs value={umbrella ? activeTab : "daily"} onValueChange={setActiveTab} style={{ width: "100%", minWidth: 0 }}>
          {umbrella && <TabsList aria-label={tr("Play statistics")} style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: "100%", height: "auto", padding: SPACE[2], gap: SPACE[2], background: COLORS.panel, border: BORDER.heavy, borderRadius: RADIUS.md, marginBottom: SPACE[12] }}>
            {PLAY_MODES.map((mode) => <TabsTrigger key={mode} value={mode} className="ww-press ww-stats-tab" style={{ ...buttonStyle(activeTab === mode ? PLAY_MODE_BUTTON[mode] : "quiet", "md", { mobile }), minWidth: 0, padding: `0 ${SPACE[4]}px`, gap: SPACE[2] }}>{activeTab === mode && <Check size={SPACE[8]} strokeWidth={2.5} aria-hidden="true" />}{mode === "daily" ? tr("Daily") : mode === "solo" ? tr("Solo") : tr("Together")}</TabsTrigger>)}
          </TabsList>}
          <TabsContent value="daily" style={{ marginTop: 0, display: umbrella && activeTab !== "daily" ? "none" : undefined }}>
        {loading ? <CardFlipLoader label={tr("Loading Your Stats")} /> : points === null ? (
          <p data-testid="you-score-error" style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, margin: 0 }}>
            {tr("{label} could not be loaded. Try again in a moment.", { label: SCORE_LABEL })}
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[20] }}>
            <MotionReveal index={2} style={section}>
              <YouScoreTiles points={points} mobile={mobile} explain={umbrella} />
              <div data-testid="you-stats" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: SPACE[4] }}>
                {([
                  ["Days Played", points.gamesPlayed, COLORS.redText],
                  ["Clean Runs", stats?.cleanRuns ?? "—", COLORS.blueText],
                  ["Longest Streak", stats?.bestStreak ?? "—", COLORS.orangeStat],
                ] as const).map(([label, value, legacyColor]) => {
                  const tileStyle: React.CSSProperties = { ...creamTile, borderColor: umbrella ? COLORS.ink : legacyColor, padding: SPACE[6], display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: SPACE[4], textAlign: "center" };
                  const body = <>
                    <span style={{ ...textStyle("display", mobile), color: umbrella ? COLORS.ink : legacyColor }}>{value}</span>
                    <span style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, overflowWrap: "anywhere" }}>{tr(label)}</span>
                  </>;
                  return umbrella ? <StatInfoTile key={label} label={label} mobile={mobile} style={tileStyle}>{body}</StatInfoTile> : <div key={label} style={tileStyle}>{body}</div>;
                }
                )}
              </div>
              {dailyLevelCounts && (
                <LevelCountStrip testId="you-daily-level-counts" counts={dailyLevelCounts} caption={tr("Dailies played on each level")} mobile={mobile} />
              )}
            </MotionReveal>

            <MotionReveal index={3} style={section}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: SPACE[4] }}>
                {sectionLabel(tr("Tiers"), mobile)}{sectionLabel(tr("Points"), mobile)}
              </div>
              <div data-testid="you-ladder" style={{ ...tile, padding: SPACE[4] }}>
                {TIER_LADDER.map((row, i) => {
                  const here = points.tier === row.tier;
                  const earned = earnedKeys.has(row.tier);
                  return (
                    <MotionReveal kind="list" index={i} key={row.tier}>
                      <div data-testid="you-ladder-row" data-here={here ? "1" : undefined} style={{
                        boxSizing: "border-box", minWidth: 0, display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto", alignItems: "center", gap: SPACE[6],
                        padding: SPACE[4], borderRadius: RADIUS.sm,
                        background: here ? COLORS.blue : "transparent", color: here ? COLORS.onBlue : earned ? COLORS.ink : COLORS.inkMuted,
                        opacity: !here && !earned ? 0.55 : 1,
                      }}>
                         <div style={{ width: FONT_SIZE["6xl"], height: FONT_SIZE["6xl"], display: "grid", placeItems: "center" }}>
                           <div style={{ width: "70%", aspectRatio: "1", display: "grid", placeItems: "center" }}>
                             {earned && badgeArt(row.tier) ? <CurrentTierBadge tier={row.tier} size={FONT_SIZE["6xl"]} fluid /> :
                               <span aria-hidden="true" style={{ width: "100%", aspectRatio: "1", borderRadius: "50%", background: here ? RAW.cream : COLORS.inkMuted }} />}
                           </div>
                        </div>
                        <span style={{ ...textStyle("control", mobile), color: "inherit", overflowWrap: "anywhere" }}>{row.name}</span>
                        <span style={{ ...textStyle("caption", mobile), color: "inherit", whiteSpace: "nowrap" }}>{tierRange(row.tier)}</span>
                      </div>
                    </MotionReveal>
                  );
                })}
              </div>
              {(populationLoading || currentShare || (nextTier && points.pointsToNextTier !== null)) && (
                <div style={{ display: "grid", gridTemplateColumns: nextTier && points.pointsToNextTier !== null ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)", gap: SPACE[4] }}>
                  {populationLoading ? (
                    <div data-testid="you-tier-share-placeholder" aria-hidden="true" style={{ ...creamTile, minHeight: 72, padding: SPACE[8] }} />
                  ) : currentShare ? (
                    <div data-testid="you-tier-share" style={{ ...creamTile, padding: SPACE[8], ...textStyle("caption", mobile), color: COLORS.inkMuted }}>
                      {tr("{pct}% of players are in the {tier} Tier", { pct: Math.round(currentShare.share * 100), tier: tierName(points.tier) })}
                    </div>
                  ) : nextTier && points.pointsToNextTier !== null ? <span aria-hidden="true" /> : null}
                  {nextTier && points.pointsToNextTier !== null && (
                    <div data-testid="you-next-tier" style={{ ...creamTile, padding: SPACE[8], ...textStyle("caption", mobile), color: COLORS.inkMuted }}>
                      {trn(points.pointsToNextTier, "{n} point to {tier} Tier", "{n} points to {tier} Tier", { n: formatPoints(points.pointsToNextTier), tier: nextTier.name })}
                    </div>
                  )}
                </div>
              )}
            </MotionReveal>

            <MotionReveal index={5} style={section}>
              {sectionLabel(tr("How You Earn Daily Points"), mobile)}
              <div data-testid="you-earning" style={{ ...creamTile, overflow: "hidden" }}>
                {EARN_ROWS.map((row, i) => (
                  <MotionReveal kind="list" index={i} key={row.label}>
                    <div data-testid="you-earn-row" style={{
                      display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: SPACE[4],
                      padding: `${SPACE[6]}px ${SPACE[8]}px`,
                      background: i === EARN_ROWS.length - 1 ? COLORS.ink : "transparent",
                      color: i === EARN_ROWS.length - 1 ? COLORS.surface : COLORS.ink,
                      borderTop: i > 0 && i < EARN_ROWS.length - 1 ? `1px solid ${COLORS.inkMuted}` : undefined,
                    }}>
                      <span style={{ ...textStyle("control", mobile), color: "inherit" }}>{tr(row.label)}</span>
                      <span style={{ ...textStyle("caption", mobile), color: "inherit", whiteSpace: "nowrap" }}>{row.value}</span>
                    </div>
                  </MotionReveal>
                ))}
              </div>
              <p style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, margin: 0 }}>
                {tr("*After {days} days away, you lose {n} points per day from your total score. Your first {base} points never fade.", { days: GRACE_DAYS, n: DECAY_PER_DAY, base: DECAY_PROTECTED_POINTS })}
              </p>
            </MotionReveal>

            <MotionReveal index={6} style={{ ...section, gap: SPACE[4] }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE[4], minWidth: 0 }}>
                {sectionLabel(tr("Your Badges"), mobile)}
                <AllBadgesDialog earned={displayedBadges} mobile={mobile} />
              </div>
              {displayedBadges.length > 0 && <YouBadgeShelf badges={displayedBadges} mobile={mobile} />}
            </MotionReveal>
          </div>
        )}
          </TabsContent>
          {umbrella && <>
            <TabsContent value="solo" style={{ marginTop: 0 }}><PlayStatsBlock mode="solo" mobile={mobile} /></TabsContent>
            <TabsContent value="together" style={{ marginTop: 0 }}><PlayStatsBlock mode="together" mobile={mobile} /></TabsContent>
          </>}
        </Tabs>
      </div>
      {newNav ? null : <DailyLegalFooter />}
      {tabBar}
    </DailyFrame>
  );
};

export default YouPage;
