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
        <circle cx={cx + 0.6} cy={3.9} r={1.3} fill={RAW.warmBlack} />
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
      <DailyFrame gap={SPACE[6]} topControl align="top" contentMaxWidth={420}>
        <HomeControl />
        <Helmet>
          <title>Daily Archive | Whoop! Whoop!</title>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <MotionReveal index={0} style={{ width: "100%" }}>
          <SignInPrompt
            testId="archive-signin"
            title={tr("Daily Archive")}
            art={<ArchiveArt />}
            headline={tr("Play every Daily you missed.")}
            body={tr("Create a free account to open the full archive of past Dailies, just for fun.")}
            mobile={mobile}
          />
        </MotionReveal>
      </DailyFrame>
    );
  }
  return <ArchiveCalendar mobile={mobile} />;
};

/** Sign-in art: a few calendar days with mini scores, one selected. */
const ArchiveArt: React.FC = () => {
  const days: { day: number; fill: string; marks?: DayMarks }[] = [
    { day: 8, fill: COLORS.panel, marks: { rounds: [["SOLVE"], ["MISS", "SOLVE"], ["SOLVE"]], peek: false, peekRound: null } },
    { day: 9, fill: "var(--ww-cal-replayed)", marks: { rounds: [["MISS", "SOLVE"], ["SOLVE"], ["MISS", "MISS", "SOLVE"]], peek: true, peekRound: 3 } },
    { day: 10, fill: RAW.orange },
    { day: 11, fill: COLORS.panel, marks: { rounds: [["SOLVE"], ["SOLVE"], ["SOLVE"]], peek: false, peekRound: null } },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 64px)", gap: 6, padding: 12, border: BORDER.heavy, borderRadius: RADIUS.md, background: COLORS.surface, transform: "rotate(-3deg)" }}>
      {days.map((d) => (
        <span key={d.day} style={{ position: "relative", height: 68, borderRadius: RADIUS.sm, border: `1.5px solid ${COLORS.ink}`, background: d.fill, color: d.fill === RAW.orange ? RAW.warmBlack : COLORS.ink, display: "flex", alignItems: "center", justifyContent: "center", ...textStyle("body", true) }}>
          {d.marks ? <MiniScore day={d.day} marks={d.marks} /> : d.day}
        </span>
      ))}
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
  const [replayed] = React.useState(() => loadArchiveRecords());
  const [onDay, setOnDay] = React.useState<Map<number, DayMarks>>(() => {
    const map = new Map<number, DayMarks>();
    for (let n = 1; n < todayNumber; n++) {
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

  const play = (n: number | null) => {
    if (n === null || !isArchivePlayable(n, now)) return;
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
  const cellSize = mobile ? 58 : 64;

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

  const PLAYED_FILL = COLORS.panel;
  const REPLAYED_FILL = "var(--ww-cal-replayed)";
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
                const playable = isArchivePlayable(n, now);
                const label = new Date(month.y, month.m, day, 12).toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric" });
                if (!playable) {
                  // Today and later are never in the archive.
                  return (
                    <div
                      key={`d-${day}`}
                      aria-hidden="true"
                      data-testid={n === todayNumber ? "archive-today" : undefined}
                      style={{ height: cellSize, display: "flex", alignItems: "center", justifyContent: "center", ...textStyle("body", mobile), color: COLORS.inkMuted, opacity: 0.35 }}
                    >
                      {day}
                    </div>
                  );
                }
                const real = onDay.get(n);
                const rec = replayed[n];
                const again = rec !== undefined;
                const replayMarks: DayMarks | undefined = rec?.roundEvents
                  ? { rounds: rec.roundEvents, peek: rec.peekRound != null, peekRound: rec.peekRound ?? null }
                  : undefined;
                const marks = real ?? replayMarks;
                const isSel = selected === n;
                const fill = isSel ? RAW.orange : real ? PLAYED_FILL : again ? REPLAYED_FILL : COLORS.surface;
                return (
                  <button
                    key={`d-${day}`}
                    type="button"
                    className="ww-press"
                    data-testid="archive-day"
                    data-puzzle={n}
                    data-played={real ? "day" : again ? "replay" : undefined}
                    aria-pressed={isSel}
                    aria-label={`${label}, ${tr("Daily #{n}", { n })}${real ? `, ${tr("played on the day")}` : ""}${again ? `, ${tr("replayed")}` : ""}`}
                    onClick={() => { hapticTap(); setSelected(n); }}
                    onDoubleClick={() => play(n)}
                    style={{
                      position: "relative",
                      height: cellSize,
                      minWidth: 0,
                      padding: 0,
                      overflow: "hidden",
                      boxSizing: "border-box",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: RADIUS.sm,
                      border: isSel ? `2px solid ${RAW.warmBlack}` : `1.5px solid ${COLORS.ink}`,
                      background: fill,
                      color: isSel ? RAW.warmBlack : COLORS.ink,
                      cursor: "pointer",
                      ...textStyle("body", mobile),
                      lineHeight: 1,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {marks ? <MiniScore day={day} marks={marks} dot={mobile ? 6 : 7} dark={isSel} /> : <span>{day}</span>}
                  </button>
                );
              })}
            </div>
            <div
              data-testid="archive-legend"
              style={{ display: "flex", justifyContent: "center", gap: SPACE[6], flexWrap: "wrap", ...textStyle("caption", mobile), color: COLORS.inkMuted }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[2] }}>{swatch(PLAYED_FILL)}{tr("Played on the day")}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: SPACE[2] }}>{swatch(REPLAYED_FILL)}{tr("Replayed")}</span>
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
              {tr("Play a Random Day")}
            </button>
          </div>
        </MotionReveal>
      </div>
    </DailyFrame>
  );
};

export default DailyArchivePage;
