// ============================================================================
// Daily Archive (Felix, 12 Dec 2026): a calendar of every past Daily, one
// month at a time, like Wordle's archive. Archive games are practice: never
// saved to the server, so scores, streaks, leaderboards and badges never
// change (src/lib/dailyArchive.ts).
//
// 13 Dec 2026 (Felix's mock): a free account is needed (signed-out players see
// SignInPrompt). Tap a day to select it (orange), then Play Selected Daily.
// Played days show a mini score: small day number, then one row per round
// with the share marks (eyes = peek, red = miss, blue = solve).
//   beige  played on the day     light blue  replayed here only
// ============================================================================

import React from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Shuffle } from "lucide-react";
import DailyFrame from "@/components/DailyFrame";
import HomeControl from "@/components/HomeControl";
import MotionReveal from "@/components/MotionReveal";
import SignInPrompt from "@/components/SignInPrompt";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAccountGate } from "@/hooks/useAccountGate";
import CardFlipLoader from "@/components/CardFlipLoader";
import { getDailyNumber, getDailySeed, loadDailyResult } from "@/lib/daily";
import { fetchDailyResults } from "@/lib/dailyResults";
import { backfillArchiveReplays, fetchArchiveReplays } from "@/lib/archiveSync";
import {
  archiveFirstDate,
  archivePuzzleDate,
  archivePuzzlePath,
  isArchivePlayable,
  loadArchiveRecords,
} from "@/lib/dailyArchive";
import { BORDER, COLORS, FONT_FAMILY_UI, FONT_WEIGHT, RADIUS, RAW, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { hapticTap } from "@/lib/haptics";
import { LANG, tr } from "@/lib/i18n";

/** A day's marks for the mini score. peekRound null with peek true = round unknown (server rows). */
export interface DayMarks {
  rounds: ("MISS" | "SOLVE")[][];
  peek: boolean;
  peekRound: number | null;
}

const Eyes: React.FC<{ size?: number }> = ({ size = 7 }) => (
  <svg width={size * 2 + 1} height={size} viewBox="0 0 15 7" aria-hidden="true" style={{ flex: "0 0 auto" }}>
    {[3.5, 11.5].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy={3.5} r={3} fill="#fff" stroke={RAW.warmBlack} strokeWidth={0.9} />
        <circle cx={cx - 0.9} cy={3.6} r={1.3} fill={RAW.warmBlack} />
      </g>
    ))}
  </svg>
);

/** The mini score inside a calendar day (also used by the sign-in art). */
export const MiniScore: React.FC<{ day?: number; marks: DayMarks; dot?: number; dark?: boolean }> = ({ day, marks, dot = 7, dark = false }) => {
  const line = dark ? "rgba(35,31,32,0.35)" : "color-mix(in srgb, currentColor 30%, transparent)";
  return (
    <span style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column" }}>
      {day !== undefined ? (
        <span style={{ display: "flex", alignItems: "center", gap: 3, padding: "3px 4px 1px", fontFamily: FONT_FAMILY_UI, fontWeight: FONT_WEIGHT.medium, fontSize: 10, lineHeight: 1, textAlign: "left" }}>
          {day}
          {marks.peek && marks.peekRound === null ? <Eyes size={6} /> : null}
        </span>
      ) : null}
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            flex: "1 1 0", minHeight: 0, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 2,
            padding: "0 4px", borderTop: i > 0 || day !== undefined ? `1px solid ${line}` : undefined,
          }}
        >
          {marks.peek && marks.peekRound === i + 1 ? <Eyes size={dot} /> : null}
          {(marks.rounds[i] ?? []).slice(-4).map((m, j) => (
            <span key={j} style={{ width: dot, height: dot, borderRadius: "50%", flex: "0 0 auto", background: m === "SOLVE" ? COLORS.blue : COLORS.red }} />
          ))}
        </span>
      ))}
    </span>
  );
};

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
  const { ready, signedIn } = useAccountGate();
  if (!ready) return <CardFlipLoader label={tr("Loading")} layout="page" />;
  // A free account is needed to play the archive (Felix, 13 Dec 2026).
  if (!signedIn) {
    return (
      <DailyFrame gap={SPACE[6]} topControl align="center" contentMaxWidth={420} tone="panel">
        <HomeControl />
        <Helmet>
          <title>Daily Archive | Whoop! Whoop!</title>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <div style={{ width: "100%" }}>
          <SignInPrompt
            testId="archive-signin"
            art={<ArchiveArt />}
            headline={tr("Play every Daily you missed.")}
            body={tr("Sign in with your email to open every past Daily, just for fun.")}
            mobile={mobile}
            modalHeading={tr("Sign in to open the Daily Archive.")}
            modalBody={tr("Play every past Daily, just for fun. New or coming back, enter your email and we'll send you a code.")}
          />
        </div>
      </DailyFrame>
    );
  }
  return <ArchiveCalendar mobile={mobile} />;
};

/** Sign-in art: a busy month of play (Felix, 13 Dec 2026), one day selected. */
const ArchiveArt: React.FC = () => {
  // Deterministic "random" month: most days played, a few skipped.
  const S = "SOLVE" as const, M = "MISS" as const;
  const patterns: ("MISS" | "SOLVE")[][][] = [
    [[S], [M, S], [S]], [[S], [S], [S]], [[M, S], [S], [M, M, S]], [[S], [S], [M, S]], [[M, S], [M, S], [S]],
  ];
  const skipped = new Set([5, 12, 13, 20, 24]);
  const lead = 1; // a Tuesday start, Monday-first
  const days = 30;
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  return (
    <div className="ww-art-toss" style={{ width: "100%", maxWidth: 300, padding: 12, boxSizing: "border-box", border: BORDER.heavy, borderRadius: RADIUS.md, background: COLORS.surface, ["--ww-art-r0" as string]: "-6deg", ["--ww-art-r1" as string]: "-2deg" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4 }}>
        {cells.map((d, i) => {
          if (d === null) return <span key={`e${i}`} />;
          const selected = d === 27;
          const played = !skipped.has(d) && !selected;
          const fill = selected ? RAW.orange : played ? COLORS.panel : COLORS.surface;
          return (
            <span key={d} className="ww-ui-small-in" style={{ ["--ww-small-delay" as string]: `${200 + i * 14 + (selected ? 220 : 0)}ms`, position: "relative", aspectRatio: "1 / 1", overflow: "hidden", borderRadius: 3, border: `1.5px solid ${selected ? RAW.warmBlack : COLORS.ink}`, background: fill }}>
              {played ? <MiniScore marks={{ rounds: patterns[d % patterns.length], peek: d % 6 === 0, peekRound: d % 6 === 0 ? 3 : null }} dot={4} /> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const ArchiveCalendar: React.FC<{ mobile: boolean }> = ({ mobile }) => {
  const navigate = useNavigate();
  const now = React.useMemo(() => new Date(), []);
  const todayNumber = getDailyNumber(now);
  const first = archiveFirstDate();
  const firstMonth: Month = { y: first.getFullYear(), m: first.getMonth() };
  const lastMonth: Month = { y: now.getFullYear(), m: now.getMonth() };
  const [month, setMonth] = React.useState<Month>(lastMonth);
  // Yesterday is selected to start; tap any past day to change it.
  const [selected, setSelected] = React.useState<number | null>(() => (todayNumber > 1 ? todayNumber - 1 : null));

  // Replays on this device, and real plays with their marks (this device
  // first, then the server history, which follows the account across devices).
  // Replays: this device's, merged with the account's so every device agrees (Felix, 14 Dec 2026).
  const [replayed, setReplayed] = React.useState(() => loadArchiveRecords());
  React.useEffect(() => {
    let live = true;
    void fetchArchiveReplays().then((server) => {
      if (!live) return;
      const local = loadArchiveRecords();
      void backfillArchiveReplays(local, server);
      if (Object.keys(server).length === 0) return;
      setReplayed((prev) => {
        const next = { ...prev };
        for (const [k, rec] of Object.entries(server)) {
          const n = Number(k);
          const cur = next[n];
          if (!cur || rec.roundsSolved > cur.roundsSolved || (rec.roundsSolved === cur.roundsSolved && rec.totalMisses < cur.totalMisses)) next[n] = rec;
        }
        return next;
      });
    });
    return () => { live = false; };
  }, []);
  const [onDay, setOnDay] = React.useState<Map<number, DayMarks>>(() => {
    const map = new Map<number, DayMarks>();
    // Today too: once played, it shows as played (not playable here) (Felix, 14 Dec 2026).
    for (let n = 1; n <= todayNumber; n++) {
      const r = loadDailyResult(getDailySeed(archivePuzzleDate(n)));
      if (r) map.set(n, { rounds: r.roundEvents ?? [], peek: r.peekUsed, peekRound: r.peekUsed ? r.peekRound : null });
    }
    return map;
  });
  React.useEffect(() => {
    let live = true;
    void fetchDailyResults().then((rows) => {
      if (!live || rows.length === 0) return;
      setOnDay((prev) => {
        const next = new Map(prev);
        for (const r of rows) {
          if (!next.has(r.puzzle_number)) next.set(r.puzzle_number, { rounds: r.round_events ?? [], peek: r.peek_used, peekRound: null });
        }
        return next;
      });
    });
    return () => { live = false; };
  }, []);

  const pastCount = Math.max(0, todayNumber - 1);
  const notPlayed = React.useMemo(() => {
    const out: number[] = [];
    for (let n = 1; n < todayNumber; n++) if (!onDay.has(n) && !replayed[n]) out.push(n);
    return out;
  }, [todayNumber, onDay, replayed]);

  // Motion (Felix, 13 Dec 2026): days pop in on arrival, a month change glides
  // in from the side you moved toward, and a picked day pops.
  const [monthDir, setMonthDir] = React.useState(0);
  const [arrived, setArrived] = React.useState(false);
  React.useEffect(() => { const t = window.setTimeout(() => setArrived(true), 900); return () => window.clearTimeout(t); }, []);
  const [popN, setPopN] = React.useState(0);
  // Warm the game screen's code while the calendar is up, so Play goes straight
  // from this exit into the game's entry with no loading flash between.
  React.useEffect(() => { void import("@/pages/DailyPage"); }, []);
  const play = (n: number | null) => {
    if (n === null || !isArchivePlayable(n, now)) return;
    hapticTap();
    // The app's route fade carries the exit; the page colour holds behind it (DailyFrame).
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

  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <button
      type="button"
      className="ww-press"
      data-testid={dir < 0 ? "archive-prev" : "archive-next"}
      aria-label={dir < 0 ? tr("Previous month") : tr("Next month")}
      disabled={!enabled}
      onClick={() => { hapticTap(); setArrived(true); setMonthDir(dir); setMonth((m) => addMonth(m, dir)); }}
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

  const PLAYED_FILL = COLORS.panel;
  // Square day boxes with the day number underneath (Felix, 13 Dec 2026).
  const dayCol: React.CSSProperties = { minWidth: 0, display: "flex", flexDirection: "column", alignItems: "stretch", gap: 4 };
  const square: React.CSSProperties = { display: "block", width: "100%", aspectRatio: "1 / 1", boxSizing: "border-box", borderRadius: RADIUS.sm };
  // First arrival only: days pop in, one after another, behind the calendar's own rise.
  const cellIn = (i: number): { className?: string; style?: React.CSSProperties } =>
    arrived ? {} : { className: "ww-ui-small-in", style: { ["--ww-small-delay" as string]: `${120 + Math.min(i, 34) * 12}ms` } };
  const swatch = (fill: string): React.ReactNode => (
    <span
      aria-hidden="true"
      style={{ width: 14, height: 14, borderRadius: 3, boxSizing: "border-box", background: fill, border: `1.5px solid ${COLORS.ink}` }}
    />
  );

  return (
    <DailyFrame gap={SPACE[6]} topControl align="top" contentMaxWidth={420} tone="panel">
      <HomeControl />
      <Helmet>
        <title>Daily Archive | Whoop! Whoop!</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[8] }}>
        <MotionReveal index={0}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[3], textAlign: "center" }}>
            <h1 style={{ ...textStyle("hero", mobile), color: COLORS.ink, margin: 0 }}>{tr("Whoop! Whoop! Daily Archive")}</h1>
            <p style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, margin: 0 }}>
              {tr("Play any past Daily, just for fun!")}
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
              background: COLORS.surface,
              padding: mobile ? SPACE[4] : SPACE[6],
              display: "flex",
              flexDirection: "column",
              gap: SPACE[4],
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center" }}>
              {arrow(-1, canPrev)}
              <h2 key={monthLabel} className={monthDir ? "ww-ui-revisit" : undefined} style={{ ...textStyle("heading", mobile), color: COLORS.ink, margin: 0, textAlign: "center", textTransform: "capitalize" }}>
                {monthLabel}
              </h2>
              {arrow(1, canNext)}
            </div>
            {/* A full-width rule between the month bar and the days (Felix, 13 Dec 2026). */}
            <div aria-hidden="true" style={{ height: 0, borderTop: BORDER.heavy, marginInline: mobile ? -SPACE[4] : -SPACE[6] }} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", columnGap: SPACE[2] }}>
              {weekdayInitials().map((d, i) => (
                <div key={`wd-${i}`} aria-hidden="true" style={{ ...textStyle("label", mobile), color: COLORS.inkMuted, textAlign: "center" }}>
                  {d}
                </div>
              ))}
            </div>
            <div
              key={`${month.y}-${month.m}`}
              data-testid="archive-days"
              className={monthDir ? "ww-cal-month" : undefined}
              style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", columnGap: SPACE[2], rowGap: SPACE[10], /* more air between weeks, so each number reads with its box (Felix, 14 Dec 2026) */ ["--ww-cal-dx" as string]: `${monthDir * 28}px` }}
            >
              {cells.map((day, i) => {
                if (day === null) return <div key={`e-${i}`} aria-hidden="true" />;
                const n = getDailyNumber(new Date(month.y, month.m, day, 12));
                const playable = isArchivePlayable(n, now);
                const label = new Date(month.y, month.m, day, 12).toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric" });
                const dayNum = (muted: boolean) => (
                  <span aria-hidden="true" style={{ ...textStyle("caption", mobile), lineHeight: 1, color: muted ? COLORS.inkMuted : COLORS.ink, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{day}</span>
                );
                const todayMarks = n === todayNumber ? onDay.get(n) : undefined;
                if (!playable && todayMarks) {
                  // Today, already played: shown as played, but it joins the archive tomorrow.
                  return (
                    <div key={`d-${day}`} data-testid="archive-today" data-played="1" aria-label={`${label}, ${tr("Played")}`} {...cellIn(i)} style={{ ...dayCol, ...cellIn(i).style }}>
                      <span style={{ ...square, position: "relative", overflow: "hidden", border: `1.5px solid ${COLORS.ink}`, background: PLAYED_FILL }}>
                        <MiniScore marks={todayMarks} dot={mobile ? 5 : 6} />
                      </span>
                      {dayNum(false)}
                    </div>
                  );
                }
                if (!playable) {
                  // Today and later are never in the archive.
                  return (
                    <div key={`d-${day}`} aria-hidden="true" data-testid={n === todayNumber ? "archive-today" : undefined} {...cellIn(i)} style={{ ...dayCol, ...cellIn(i).style, opacity: 0.35 }}>
                      <span style={{ ...square, border: `1.5px dashed ${COLORS.inkMuted}` }} />
                      {dayNum(true)}
                    </div>
                  );
                }
                const real = onDay.get(n);
                const rec = replayed[n];
                const replayMarks: DayMarks | undefined = rec?.roundEvents
                  ? { rounds: rec.roundEvents, peek: rec.peekRound != null, peekRound: rec.peekRound ?? null }
                  : undefined;
                // Replays count as played; the key has only Played / Not played (Felix, 13 Dec 2026).
                const played = real !== undefined || rec !== undefined;
                const marks = real ?? replayMarks;
                const isSel = selected === n;
                const fill = isSel ? RAW.orange : played ? PLAYED_FILL : COLORS.surface;
                return (
                  <div key={`d-${day}`} {...cellIn(i)} style={{ ...dayCol, ...cellIn(i).style }}>
                    <button
                      key={isSel ? `sel-${popN}` : "day"}
                      type="button"
                      className={isSel && popN > 0 ? "ww-press ww-cal-pop" : "ww-press"}
                      data-testid="archive-day"
                      data-puzzle={n}
                      data-played={played ? "1" : undefined}
                      aria-pressed={isSel}
                      aria-label={`${label}, ${tr("Daily #{n}", { n })}${played ? `, ${tr("Played")}` : ""}`}
                      onClick={() => { hapticTap(); if (selected !== n) setPopN((k) => k + 1); setSelected(n); }}
                      onDoubleClick={() => play(n)}
                      style={{
                        ...square,
                        position: "relative",
                        padding: 0,
                        overflow: "hidden",
                        border: isSel ? `2px solid ${RAW.warmBlack}` : `1.5px solid ${COLORS.ink}`,
                        background: fill,
                        color: isSel ? RAW.warmBlack : COLORS.ink,
                        cursor: "pointer",
                      }}
                    >
                      {marks ? <MiniScore marks={marks} dot={mobile ? 5 : 6} dark={isSel} /> : null}
                    </button>
                    {dayNum(false)}
                  </div>
                );
              })}
            </div>
            <div
              data-testid="archive-legend"
              style={{ display: "flex", justifyContent: "center", gap: SPACE[6], flexWrap: "wrap", ...textStyle("caption", mobile), color: COLORS.inkMuted }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[2] }}>{swatch(PLAYED_FILL)}{tr("Played")}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[2] }}>{swatch(COLORS.surface)}{tr("Not played")}</span>
            </div>
          </section>
        </MotionReveal>

        <MotionReveal index={2}>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE[4], alignItems: "stretch" }}>
            <button
              type="button"
              className="ww-press"
              data-testid="archive-play-selected"
              disabled={selected === null}
              onClick={() => play(selected)}
              style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true, disabled: selected === null }), background: RAW.orange, color: RAW.warmBlack, border: `2px solid ${RAW.warmBlack}` }}
            >
              {tr("Play Selected Daily")}
            </button>
            <button
              type="button"
              className="ww-press"
              data-testid="archive-surprise"
              disabled={pastCount === 0}
              onClick={surprise}
              style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true, disabled: pastCount === 0 }), gap: SPACE[2] }}
            >
              <Shuffle size={20} aria-hidden="true" />
              {tr("Random Daily")}
            </button>
          </div>
        </MotionReveal>
      </div>
    </DailyFrame>
  );
};

export default DailyArchivePage;
