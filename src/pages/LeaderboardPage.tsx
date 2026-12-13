// ============================================================================
// Leaderboards: Today (this Daily puzzle), This week and All Time (Whoop Points).
// Ranking, trust rules and names all come from SQL (src/lib/leaderboards.ts);
// this page only presents them. Rows reuse the group board look: panel tile,
// heavy border, your own row in brand blue, pinned at the bottom when you are
// outside the top 20.
// ============================================================================

import React from "react";
import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router-dom";
import { Check, ChevronLeft } from "lucide-react";
import DailyFrame from "@/components/DailyFrame";
import DailyLegalFooter from "@/components/DailyLegalFooter";
import HomeControl from "@/components/HomeControl";
import MotionReveal from "@/components/MotionReveal";
import CardFlipLoader from "@/components/CardFlipLoader";
import { MOOD_BUTTON } from "@/components/MoodLevelRow";
import { useIsMobile } from "@/hooks/use-mobile";
import { useUmbrella } from "@/lib/launch";
import { getDailyNumber } from "@/lib/daily";
import { formatPoints } from "@/lib/whoopPoints";
import { getSessionUserId } from "@/lib/account";
import { getDisplayName } from "@/lib/visitor";
import {
  BOARD_SIZE,
  boardName,
  fetchDailyBoard,
  fetchWeeklyBoard,
  fetchAllTimeBoard,
  levelMood,
  levelName,
  publishBoardName,
  weekLabel,
  type DailyBoardRow,
  type WeeklyBoardRow,
  type AllTimeBoardRow,
} from "@/lib/leaderboards";
import TabPageTitle from "@/components/TabPageTitle";
import MainTabBar, { MAIN_TAB_BAR_SPACE, homeNavPreview } from "@/components/MainTabBar";
import { tr } from "@/lib/i18n";
import { BORDER, BUTTON_PALETTE, COLORS, RADIUS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";

type Tab = "today" | "week" | "all";

const metaLabel = (mobile: boolean): React.CSSProperties => ({
  ...textStyle("caption", mobile),
  letterSpacing: "0.05em",
  textTransform: "uppercase",
  color: COLORS.inkMuted,
});

const rowText = (mobile: boolean): React.CSSProperties => ({
  ...textStyle("control", mobile),
  color: COLORS.ink,
  whiteSpace: "nowrap",
});

const LevelPill: React.FC<{ row: DailyBoardRow; mobile: boolean }> = ({ row, mobile }) => {
  const tone = BUTTON_PALETTE[MOOD_BUTTON[levelMood(row.study_level)]];
  return (
    <span
      data-testid="board-level"
      style={{
        ...textStyle("caption", mobile),
        background: tone.bg,
        color: tone.fg,
        border: `1px solid ${tone.border}`,
        borderRadius: 999,
        padding: `0 ${SPACE[3]}px`,
        lineHeight: "20px",
        whiteSpace: "nowrap",
      }}
    >
      {levelName(row.study_level)}
    </span>
  );
};

const BoardRow: React.FC<{
  position: number;
  name: string;
  middle?: React.ReactNode;
  right: React.ReactNode;
  me: boolean;
  pinned?: boolean;
  mobile: boolean;
  testId: string;
  index: number;
}> = ({ position, name, middle, right, me, pinned = false, mobile, testId, index }) => (
  <MotionReveal kind="list" index={index}>
    <div
      data-testid={testId}
      data-me={me ? "1" : undefined}
      data-pinned={pinned ? "1" : undefined}
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(1.5em, auto) minmax(0, 1fr) auto auto",
        alignItems: "center",
        columnGap: SPACE[4],
        boxSizing: "border-box",
        minHeight: 44,
        border: me ? `2px solid ${COLORS.blue}` : BORDER.heavy,
        borderRadius: RADIUS.sm,
        background: me ? COLORS.surface : COLORS.panel,
        padding: `${SPACE[4]}px ${SPACE[5]}px`,
      }}
    >
      <span style={{ ...rowText(mobile), fontVariantNumeric: "tabular-nums" }}>{position}</span>
      <span style={{ ...rowText(mobile), overflow: "hidden", textOverflow: "ellipsis" }}>
        {name}
        {me && name !== tr("You") ? <span style={{ ...metaLabel(mobile), marginLeft: SPACE[3] }}>{tr("You")}</span> : null}
      </span>
      <span>{middle}</span>
      <span style={{ ...metaLabel(mobile), color: COLORS.ink, textAlign: "right" }}>{right}</span>
    </div>
  </MotionReveal>
);

const Gap: React.FC<{ mobile: boolean }> = ({ mobile }) => (
  <p aria-hidden="true" style={{ ...metaLabel(mobile), textAlign: "center", margin: 0 }}>· · ·</p>
);

const LeaderboardPage: React.FC = () => {
  const umbrella = useUmbrella();
  const mobile = useIsMobile();
  const location = useLocation();
  const backToResults = (location.state as { wwReturn?: string } | null)?.wwReturn === "results";
  const [tab, setTab] = React.useState<Tab>("today");
  const [today, setToday] = React.useState<DailyBoardRow[] | null>(null);
  const [week, setWeek] = React.useState<WeeklyBoardRow[] | null>(null);
  const [all, setAll] = React.useState<AllTimeBoardRow[] | null>(null);
  const [failedTabs, setFailedTabs] = React.useState<Set<Tab>>(() => new Set());
  const markFailed = (t: Tab) => setFailedTabs((prev) => new Set(prev).add(t));
  const puzzleNumber = getDailyNumber();
  // New nav preview (Felix, 13 Dec 2026): the Leaderboard is a tab of the bottom bar.
  const [newNav] = React.useState(() => umbrella && homeNavPreview() === "b");

  React.useEffect(() => {
    let live = true;
    // Put a Together name on the boards first, so a new player sees it at once.
    const ready = getSessionUserId() ? Promise.resolve(null) : publishBoardName(getDisplayName());
    void ready.then(() => {
      void fetchDailyBoard(puzzleNumber)
        .then((rows) => live && setToday(rows))
        .catch(() => { if (live) { setToday([]); markFailed("today"); } });
      void fetchWeeklyBoard(puzzleNumber)
        .then((rows) => live && setWeek(rows))
        .catch(() => { if (live) { setWeek([]); markFailed("week"); } });
      void fetchAllTimeBoard(puzzleNumber)
        .then((rows) => live && setAll(rows))
        .catch(() => { if (live) { setAll([]); markFailed("all"); } });
    });
    return () => { live = false; };
  }, [puzzleNumber]);

  const rows = tab === "today" ? today : tab === "week" ? week : all;
  const failed = failedTabs.has(tab);
  const myRow = rows?.find((r) => r.is_me) ?? null;
  // The server sends the top 20, plus your own row after them when you are further down.
  const topRows = (rows ?? []).slice(0, BOARD_SIZE);
  const pinned = rows && rows.length > BOARD_SIZE ? rows[BOARD_SIZE] : null;
  const noName = myRow !== null && !myRow.display_name;

  const tabButton = (value: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === value}
      onClick={() => setTab(value)}
      className="ww-press"
      data-testid={`board-tab-${value}`}
      style={{ ...buttonStyle(tab === value ? "ink" : "quiet", "md", { mobile }), flex: "1 1 0", minWidth: 0, gap: SPACE[2] }}
    >
      {tab === value && <Check size={SPACE[8]} strokeWidth={2.5} aria-hidden="true" />}
      {label}
    </button>
  );

  // No player count (Felix, 13 Dec 2026).
  const subtitle = tab === "today"
    ? `${tr("Daily #{number}", { number: puzzleNumber })}`
    : tab === "week"
      ? `${week && week[0] ? weekLabel(week[0].week_start) : tr("This Week")}`
      : tr("Every Daily so far");

  const renderDaily = (r: DailyBoardRow, i: number, isPinned = false) => (
    <BoardRow
      key={r.row_key}
      testId="board-today-row"
      index={i}
      position={r.rank_position}
      name={r.is_me && !r.display_name ? tr("You") : boardName(r)}
      middle={<LevelPill row={r} mobile={mobile} />}
      right={
        <>
          {r.peek_used && <span aria-label={tr("Peek used")} title={tr("Peek used")} style={{ marginRight: SPACE[2] }}>👀</span>}
          {r.rounds_solved}/3 · {r.total_misses === 1 ? tr("1 miss") : tr("{count} misses", { count: r.total_misses })}
        </>
      }
      me={r.is_me}
      pinned={isPinned}
      mobile={mobile}
    />
  );

  const renderWeek = (r: WeeklyBoardRow | AllTimeBoardRow, i: number, isPinned = false) => (
    <BoardRow
      key={r.row_key}
      testId={tab === "all" ? "board-all-row" : "board-week-row"}
      index={i}
      position={r.rank_position}
      name={r.is_me && !r.display_name ? tr("You") : boardName(r)}
      middle={<span style={metaLabel(mobile)}>{tab === "all"
        ? (r.days_played === 1 ? tr("1 day") : tr("{count} days", { count: r.days_played }))
        : tr("{count}/7 days", { count: r.days_played })}</span>}
      right={<>{tr("{points} pts", { points: formatPoints(r.points) })}</>}
      me={r.is_me}
      pinned={isPinned}
      mobile={mobile}
    />
  );

  return (
    <DailyFrame gap={SPACE[6]} wide topControl={umbrella && !newNav} align={umbrella ? "top" : "center"}>
      {umbrella && !newNav ? <HomeControl /> : null}
      <Helmet><meta name="robots" content="noindex, nofollow" /></Helmet>
      <div style={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        {newNav ? <TabPageTitle mobile={mobile}>{tr("Leaderboard")}</TabPageTitle> : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: SPACE[4] }}>
          <MotionReveal index={0} style={{ justifySelf: "start" }}>
            {backToResults ? (
              <Link to={umbrella ? "/daily" : "/"} state={{ wwOpenResult: true }} className="ww-press" style={buttonStyle("ink", "md", { mobile })}>
                <ChevronLeft size={SPACE[8]} strokeWidth={2} aria-hidden="true" />{tr("Back")}
              </Link>
            ) : <span aria-hidden="true" />}
          </MotionReveal>
          <MotionReveal index={1}>
            <h1 style={{ ...textStyle("title", mobile), color: COLORS.ink, textAlign: "center", margin: 0 }}>{tr("Leaderboard")}</h1>
          </MotionReveal>
          <span aria-hidden="true" />
        </div>
        )}

        <MotionReveal index={2}>
          <div role="tablist" aria-label={tr("Leaderboard")} style={{ display: "flex", gap: SPACE[3], padding: SPACE[2], background: COLORS.panel, border: BORDER.heavy, borderRadius: RADIUS.md }}>
            {tabButton("today", tr("Today"))}
            {tabButton("week", tr("This Week"))}
            {tabButton("all", tr("All Time"))}
          </div>
        </MotionReveal>

        <MotionReveal index={3}>
          <p data-testid="board-subtitle" style={{ ...metaLabel(mobile), textAlign: "center", margin: 0 }}>{subtitle}</p>
        </MotionReveal>

        {rows === null ? (
          <CardFlipLoader label={tr("Loading Leaderboard")} />
        ) : failed && rows.length === 0 ? (
          <p data-testid="board-error" style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0 }}>
            {tr("The leaderboard could not be loaded. Try again in a moment.")}
          </p>
        ) : rows.length === 0 ? (
          <p data-testid="board-empty" style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0 }}>
            {tab === "today" ? tr("Nobody's on today's board yet. Be the first.") : tab === "week" ? tr("Nobody's on this week's board yet.") : tr("Nobody's on the All Time board yet.")}
          </p>
        ) : (
          <div data-testid={`board-${tab}`} style={{ display: "flex", flexDirection: "column", gap: SPACE[3] }}>
            {tab === "today"
              ? (topRows as DailyBoardRow[]).map((r, i) => renderDaily(r, i))
              : (topRows as WeeklyBoardRow[]).map((r, i) => renderWeek(r, i))}
            {pinned && <Gap mobile={mobile} />}
            {pinned && (tab === "today"
              ? renderDaily(pinned as DailyBoardRow, topRows.length, true)
              : renderWeek(pinned as WeeklyBoardRow, topRows.length, true))}
          </div>
        )}

        {rows !== null && myRow === null && !failed && (
          <p data-testid="board-not-on" style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0 }}>
            {tab === "today" ? tr("Play today's Daily to join the board.") : tab === "week" ? tr("Play a Daily this week to join the board.") : tr("Play a Daily to join the board.")}
          </p>
        )}
        {noName && (
          <p data-testid="board-name-nudge" style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0 }}>
            {tr("Want your name up there?")}{" "}
            {newNav
              ? <Link to="/settings" style={{ color: COLORS.ink }}>{tr("Pick one in Settings")}</Link>
              : <Link to="/you" style={{ color: COLORS.ink }}>{tr("Pick one in Your Stats")}</Link>}
          </p>
        )}
        <p style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, textAlign: "center", margin: 0 }}>
          {tab === "today"
            ? tr("Most rounds, then fewest misses, then no Peek. Ties go to the harder level, then the faster run.")
            : tab === "week"
              ? tr("Whoop Points earned from Monday to Sunday. Resets every Monday.")
              : tr("Whoop! Whoop! Score from every Daily ever played, the same number you see on You.")}
        </p>
      </div>
      {newNav ? null : <DailyLegalFooter />}
      {newNav ? (
        <>
          <MainTabBar active="leaderboard" />
          <div aria-hidden="true" style={{ height: MAIN_TAB_BAR_SPACE, flex: "0 0 auto" }} />
        </>
      ) : null}
    </DailyFrame>
  );
};

export default LeaderboardPage;
