// ============================================================================
// Daily Archive (Felix, 12 Dec 2026): a calendar of every past Daily, one
// month at a time, like Wordle's archive. Tapping a past day plays it at
// /daily/archive/N. Archive games are practice: never saved to the server, so
// scores, streaks, leaderboards and badges never change (src/lib/dailyArchive.ts).
//
// Marks on each day:
//   orange dot  played on the day (this device, or the server history)
//   ink ring    replayed in the archive (this device only)
// ============================================================================

import React from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Shuffle } from "lucide-react";
import DailyFrame from "@/components/DailyFrame";
import HomeControl from "@/components/HomeControl";
import MotionReveal from "@/components/MotionReveal";
import ArchiveTag from "@/components/daily/ArchiveTag";
import { useIsMobile } from "@/hooks/use-mobile";
import { getDailyNumber, getDailySeed, loadDailyResult } from "@/lib/daily";
import { fetchDailyResults } from "@/lib/dailyResults";
import {
  archiveFirstDate,
  archivePuzzleDate,
  archivePuzzlePath,
  isArchivePlayable,
  loadArchiveRecords,
  useArchiveTone,
} from "@/lib/dailyArchive";
import { BORDER, COLORS, RADIUS, RAW, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { hapticTap } from "@/lib/haptics";
import { LANG, tr } from "@/lib/i18n";

type Month = { y: number; m: number };

const locale = () => (LANG === "es" ? "es-ES" : "en-US");

/** Monday-first weekday initials in the player's language. */
function weekdayInitials(): string[] {
  // 2026-12-07 is a Monday.
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 11, 7 + i, 12).toLocaleDateString(locale(), { weekday: "narrow" }),
  );
}

const sameOrBefore = (a: Month, b: Month) => a.y < b.y || (a.y === b.y && a.m <= b.m);
const addMonth = (a: Month, d: number): Month => {
  const t = new Date(a.y, a.m + d, 1, 12);
  return { y: t.getFullYear(), m: t.getMonth() };
};

const DailyArchivePage: React.FC = () => {
  const mobile = useIsMobile();
  const navigate = useNavigate();
  useArchiveTone(true);
  const now = React.useMemo(() => new Date(), []);
  const todayNumber = getDailyNumber(now);
  const first = archiveFirstDate();
  const firstMonth: Month = { y: first.getFullYear(), m: first.getMonth() };
  const lastMonth: Month = { y: now.getFullYear(), m: now.getMonth() };
  const [month, setMonth] = React.useState<Month>(lastMonth);

  // Replays on this device, and real plays (this device first, then the
  // server history, which follows a signed-in player across devices).
  const [replayed] = React.useState(() => loadArchiveRecords());
  const [playedOnDay, setPlayedOnDay] = React.useState<Set<number>>(() => {
    const set = new Set<number>();
    for (let n = 1; n < todayNumber; n++) {
      if (loadDailyResult(getDailySeed(archivePuzzleDate(n)))) set.add(n);
    }
    return set;
  });
  React.useEffect(() => {
    let live = true;
    void fetchDailyResults().then((rows) => {
      if (!live || rows.length === 0) return;
      setPlayedOnDay((prev) => {
        const next = new Set(prev);
        for (const r of rows) next.add(r.puzzle_number);
        return next;
      });
    });
    return () => { live = false; };
  }, []);

  const pastCount = Math.max(0, todayNumber - 1);
  const notPlayed = React.useMemo(() => {
    const out: number[] = [];
    for (let n = 1; n < todayNumber; n++) if (!playedOnDay.has(n) && !replayed[n]) out.push(n);
    return out;
  }, [todayNumber, playedOnDay, replayed]);

  const play = (n: number) => {
    if (!isArchivePlayable(n, now)) return;
    hapticTap();
    navigate(archivePuzzlePath(n));
  };
  const surprise = () => {
    const pool = notPlayed.length > 0 ? notPlayed : Array.from({ length: pastCount }, (_, i) => i + 1);
    if (pool.length === 0) return;
    play(pool[Math.floor(Math.random() * pool.length)]);
  };

  // ---- the month grid (Monday first) ----
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const lead = (new Date(month.y, month.m, 1, 12).getDay() + 6) % 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const monthLabel = new Date(month.y, month.m, 1, 12).toLocaleDateString(locale(), { month: "long", year: "numeric" });
  const canPrev = !sameOrBefore(month, firstMonth);
  const canNext = !sameOrBefore(lastMonth, month);
  const cellSize = mobile ? 44 : 52;

  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <button
      type="button"
      className="ww-press"
      data-testid={dir < 0 ? "archive-prev" : "archive-next"}
      aria-label={dir < 0 ? tr("Previous month") : tr("Next month")}
      disabled={!enabled}
      onClick={() => { hapticTap(); setMonth((m) => addMonth(m, dir)); }}
      style={{
        ...buttonStyle("ink", "md", { mobile, disabled: !enabled }),
        width: 44,
        height: 44,
        padding: 0,
        visibility: enabled ? "visible" : "hidden",
      }}
    >
      {dir < 0 ? <ChevronLeft size={22} aria-hidden="true" /> : <ChevronRight size={22} aria-hidden="true" />}
    </button>
  );

  const dot = (kind: "day" | "replay"): React.ReactNode => (
    <span
      aria-hidden="true"
      style={{
        width: 8,
        height: 8,
        borderRadius: 999,
        boxSizing: "border-box",
        ...(kind === "day"
          ? { background: RAW.orange, border: `1.5px solid ${RAW.warmBlack}` }
          : { background: "transparent", border: `2px solid ${COLORS.ink}` }),
      }}
    />
  );

  return (
    <DailyFrame gap={SPACE[6]} topControl align="top" contentMaxWidth={420}>
      <HomeControl />
      <Helmet>
        <title>Daily Archive | Whoop! Whoop!</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        <MotionReveal index={0}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[3], textAlign: "center" }}>
            <ArchiveTag />
            <h1 style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>{tr("Daily Archive")}</h1>
            <p style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, margin: 0 }}>
              {tr("Play any past Daily. Just for fun: archive games never change your streak or score.")}
            </p>
          </div>
        </MotionReveal>

        <MotionReveal index={1}>
          <section
            data-testid="archive-calendar"
            aria-label={monthLabel}
            style={{
              border: BORDER.heavy,
              borderRadius: RADIUS.md,
              background: COLORS.panel,
              padding: mobile ? SPACE[4] : SPACE[6],
              display: "flex",
              flexDirection: "column",
              gap: SPACE[4],
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center" }}>
              {arrow(-1, canPrev)}
              <h2 style={{ ...textStyle("heading", mobile), color: COLORS.ink, margin: 0, textAlign: "center", textTransform: "capitalize" }}>
                {monthLabel}
              </h2>
              {arrow(1, canNext)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: SPACE[1] }}>
              {weekdayInitials().map((d, i) => (
                <div key={`wd-${i}`} aria-hidden="true" style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, textAlign: "center" }}>
                  {d}
                </div>
              ))}
              {cells.map((day, i) => {
                if (day === null) return <div key={`e-${i}`} aria-hidden="true" />;
                const n = getDailyNumber(new Date(month.y, month.m, day, 12));
                const isToday = n === todayNumber;
                const playable = isArchivePlayable(n, now);
                const onDay = playedOnDay.has(n);
                const again = replayed[n] !== undefined;
                const label = new Date(month.y, month.m, day, 12).toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric" });
                if (!playable && !isToday) {
                  return (
                    <div
                      key={`d-${day}`}
                      aria-hidden="true"
                      style={{ height: cellSize, display: "flex", alignItems: "center", justifyContent: "center", ...textStyle("body", mobile), color: COLORS.inkMuted, opacity: 0.35 }}
                    >
                      {day}
                    </div>
                  );
                }
                return (
                  <button
                    key={`d-${day}`}
                    type="button"
                    className="ww-press"
                    data-testid={isToday ? "archive-today" : "archive-day"}
                    data-puzzle={n}
                    aria-label={
                      isToday
                        ? tr("Today, Daily #{n}", { n })
                        : `${label}, ${tr("Daily #{n}", { n })}${onDay ? `, ${tr("played on the day")}` : ""}${again ? `, ${tr("replayed")}` : ""}`
                    }
                    onClick={() => {
                      if (isToday) { hapticTap(); navigate("/daily"); }
                      else play(n);
                    }}
                    style={{
                      height: cellSize,
                      minWidth: 0,
                      padding: 0,
                      boxSizing: "border-box",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 3,
                      borderRadius: RADIUS.sm,
                      border: isToday ? `2px solid ${RAW.warmBlack}` : `1.5px solid ${COLORS.ink}`,
                      background: isToday ? RAW.orange : COLORS.surface,
                      color: isToday ? RAW.warmBlack : COLORS.ink,
                      cursor: "pointer",
                      ...textStyle("body", mobile),
                      lineHeight: 1,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    <span>{day}</span>
                    <span style={{ display: "flex", gap: 3, height: 8 }}>
                      {onDay ? dot("day") : null}
                      {again ? dot("replay") : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <div
              data-testid="archive-legend"
              style={{ display: "flex", justifyContent: "center", gap: SPACE[6], flexWrap: "wrap", ...textStyle("caption", mobile), color: COLORS.inkMuted }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[2] }}>{dot("day")}{tr("Played on the day")}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[2] }}>{dot("replay")}{tr("Replayed")}</span>
            </div>
          </section>
        </MotionReveal>

        <MotionReveal index={2}>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[3], alignItems: "stretch" }}>
            <button
              type="button"
              className="ww-press"
              data-testid="archive-surprise"
              disabled={pastCount === 0}
              onClick={surprise}
              style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true, disabled: pastCount === 0 }), gap: SPACE[2] }}
            >
              <Shuffle size={20} aria-hidden="true" />
              {tr("Play a Random Day")}
            </button>
            <p style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, margin: 0, textAlign: "center" }}>
              {notPlayed.length > 0
                ? tr("{n} of {total} past Dailies left to try.", { n: notPlayed.length, total: pastCount })
                : tr("You've tried every past Daily. Nice!")}
            </p>
          </div>
        </MotionReveal>
      </div>
    </DailyFrame>
  );
};

export default DailyArchivePage;
