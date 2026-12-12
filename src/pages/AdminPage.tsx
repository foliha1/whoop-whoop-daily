// ============================================================================
// /admin — internal dashboard for the daily.
//
// Auth is magic-link only and exists for admins. Players never see this and the
// daily flow is untouched. Every number on this page comes from a
// security-definer RPC that checks the email allowlist server-side, so hiding
// the UI is never the protection: an unauthenticated or non-allowlisted caller
// gets nothing back from the database itself.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { signOut as accountSignOut } from "@/lib/account";
import { AppButton } from "@/components/ui/AppButton";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import AdminBackupBanner from "@/components/AdminBackupBanner";
import AdminOverview from "@/components/AdminOverview";
import { AdminMetricBars } from "@/components/AdminMetricBars";
import { ADMIN_QUICK_RANGES, adminQuickRange } from "@/lib/adminPresentation";
import {

  attributionSection,
  combinedCsv,
  difficultySection,
  downloadFile,
  exportFilename,
  funnelSection,
  headlineSection,
  howtoSection,
  listSection,
  pitchSnapshot,
  sectionCsv,
  contactCsv,
  trendSection,
  type ExportInput,
  type ExportSection,
  type ContactExportRow,
} from "@/lib/adminExport";
import {
  BORDER,
  COLORS,
  FONT_FAMILY,
  FONT_FAMILY_UI,
  FONT_SIZE,
  FONT_WEIGHT_UI,
  RADIUS,
  SPACE,
  buttonStyle,
  textStyle,
} from "@/lib/tokens";

// ---------------------------------------------------------------------------
// types mirroring the RPC row shapes
// ---------------------------------------------------------------------------

interface FunnelRow {
  ready_viewed: number;
  run_started: number;
  run_finished: number;
  run_abandoned: number;
  shared: number;
  subscribed: number;
}
interface DifficultyRow {
  round: number;
  solved: number;
  failed: number;
  solve_rate: number;
  avg_misses: number;
}
interface HowtoRow {
  opened: number;
  finished: number;
  skipped: number;
  skip_slide: number | null;
  skip_count: number | null;
}
interface AttributionRow {
  kind: string;
  source: string;
  visitors: number;
}
interface TrendRow {
  day: string;
  runs_finished: number;
  runs_started: number;
  results_saved: number;
}
interface SubscriberRow {
  source: string;
  total: number;
  synced: number;
}
interface SubscriberActivityRow {
  id: string;
  created_at: string;
  email_hint: string;
  source: string;
  puzzle_number: number | null;
  ac_status: "pending" | "succeeded" | "failed" | "skipped";
  seed_status: "pending" | "succeeded" | "failed" | "skipped";
  seeded_at: string | null;
  completed_at: string | null;
}
/** Temporary diagnostic: why a finished run was refused by the server. */
interface RejectionRow {
  reason: string;
  rejections: number;
  visitors: number;
}

/**
 * Next-day return: of the finishers on the last fully elapsed puzzle day, how
 * many finished the day after. Distinct from `returning_pct`, which is the
 * all-time "played on more than one day" rate.
 */
interface NextDayRow {
  base_puzzle: number;
  next_puzzle: number;
  visitor_base: number;
  visitor_returned: number;
  visitor_pct: number | null;
  email_base: number;
  email_returned: number;
  email_pct: number | null;
}

/** D1/D7/D30 return split by signed-in accounts vs anonymous browsers. */
interface RetentionSplitRow {
  segment: string;
  players: number;
  d1_base: number;
  d1_returned: number;
  d7_base: number;
  d7_returned: number;
  d30_base: number;
  d30_returned: number;
}

/** Sign-in events over the last 30 days. */
interface SigninFunnelRow {
  event: string;
  total: number;
  visitors: number;
}

interface HeadlineRow {
  total_players: number;
  dau_today: number;
  dau_avg: number;
  returning_pct: number | null;
  returning_eligible: number;
  d7_pct: number | null;
  d7_eligible: number;
  subscribers: number;
  share_rate: number | null;
  shares: number;
  runs_finished: number;
}

/** Completed games, aggregated independently for each mode. Claims are game-wide. */
interface GameModeRow {
  mode: "solo" | "together";
  games_completed: number;
  median_seconds: number;
  avg_players: number;
  avg_correct_claims: number;
  avg_wrong_claims: number;
}

/** Classic responsiveness samples: p50/p95 by role and browser. */
interface ClassicTimingRow {
  kind: string;
  surface: string | null;
  role: string;
  browser: string;
  in_app_instagram: boolean;
  samples: number;
  p50_ms: number | null;
  p95_ms: number | null;
  p50_dropped: number | null;
  p95_dropped: number | null;
}

interface DashboardData {
  funnel: FunnelRow | null;
  difficulty: DifficultyRow[];
  howto: HowtoRow[];
  attribution: AttributionRow[];
  trend: TrendRow[];
  subscribers: SubscriberRow[];
  subscriberActivity: SubscriberActivityRow[];
  rejections: RejectionRow[];
  headline: HeadlineRow | null;
  nextDay: NextDayRow | null;
  gameModes: GameModeRow[];
  easterEggs: number | null;
  rulebook: { qr_scans: number; views: number } | null;
  preorder: { views: number; clicks: number } | null;
  classicTiming: ClassicTimingRow[];
  retentionSplit: RetentionSplitRow[];
  signinFunnel: SigninFunnelRow[];
}


// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function defaultRange(): { from: string; to: string } {
  return adminQuickRange("7");
}

function pct(part: number, whole: number): string {
  if (!whole) return "—";
  return `${Math.round((part / whole) * 1000) / 10}%`;
}

/** Seconds → "m:ss" for game lengths. */
function mmss(seconds: number): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}



// ---------------------------------------------------------------------------
// shared style atoms — dense, legible, no new colors
// ---------------------------------------------------------------------------

const mono: CSSProperties = {
  fontFamily: FONT_FAMILY_UI,
  fontWeight: FONT_WEIGHT_UI,
  fontVariantNumeric: "tabular-nums",
};

/** Dashboard controls are content too; keep the site's shared Friend buttons elsewhere. */
const adminControlFont: CSSProperties = {
  fontFamily: FONT_FAMILY_UI,
  fontWeight: FONT_WEIGHT_UI,
};

const adminButtonStyle = (...args: Parameters<typeof buttonStyle>): CSSProperties => ({
  ...buttonStyle(...args),
  ...adminControlFont,
});

const cardStyle: CSSProperties = {
  boxSizing: "border-box",
  minWidth: 0,
  maxWidth: "100%",
  overflowWrap: "anywhere",
  background: COLORS.surface,
  border: BORDER.standard,
  borderRadius: RADIUS.md,
  padding: SPACE[10],
  display: "flex",
  flexDirection: "column",
  gap: SPACE[6],
};

const sectionTitle: CSSProperties = {
  ...textStyle("label"),
  color: COLORS.ink,
  margin: 0,
};

const labelStyle: CSSProperties = {
  ...mono,
  fontSize: FONT_SIZE["2xs"],
  letterSpacing: 0,
  textTransform: "uppercase",
  color: COLORS.inkMuted,
};

const cellStyle: CSSProperties = {
  ...mono,
  fontSize: FONT_SIZE.xs,
  color: COLORS.ink,
  padding: `${SPACE[3]}px 0`,
  borderTop: `1px solid ${COLORS.panelMuted}`,
  textAlign: "right",
  whiteSpace: "nowrap",
};

/** First column can hold a long referrer host: wrap it rather than overflow. */
const rowLabelWrapStyle: CSSProperties = {
  whiteSpace: "normal",
  overflowWrap: "anywhere",
};

const rowLabelStyle: CSSProperties = {
  ...cellStyle,
  textAlign: "left",
  color: COLORS.inkMuted,
};

const inputStyle: CSSProperties = {
  ...mono,
  fontSize: FONT_SIZE.xs,
  boxSizing: "border-box",
  height: 36,
  padding: `0 ${SPACE[5]}px`,
  background: COLORS.surface,
  color: COLORS.ink,
  border: BORDER.standard,
  borderRadius: RADIUS.sm,
  minWidth: 0,
};

// ---------------------------------------------------------------------------
// signed-out gate — an email field and a button, nothing else
// ---------------------------------------------------------------------------

const SignInGate: React.FC = () => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");

  const verify = useCallback(async () => {
    const token = code.trim();
    if (!/^[0-9]{6}$/.test(token)) {
      setError("Enter the 6-digit code from the email.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token,
      type: "email",
    });
    setBusy(false);
    if (err) setError("That code didn't work. Check it or send a new one.");
  }, [code, email]);

  const send = useCallback(async () => {
    const value = email.trim();
    if (!value) {
      setError("Add your email first.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("That doesn't look like an email.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: value,
      options: { emailRedirectTo: `${window.location.origin}/admin` },
    });
    setBusy(false);
    if (err) {
      setError("Could not send the code. Try again.");
      return;
    }
    setSent(true);
  }, [email]);

  return (
    <main
      style={{
        minHeight: "var(--ww-vh, 100vh)",
        background: COLORS.panel,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: SPACE[10],
      }}
    >
      <div style={{ ...cardStyle, width: "100%", maxWidth: 360, gap: SPACE[8] }}>
        <h1 style={{ ...textStyle("subhead"), color: COLORS.ink, margin: 0 }}>Sign in</h1>
        {sent ? (
          <>
            <p style={{ ...labelStyle, textTransform: "none", letterSpacing: 0, fontSize: FONT_SIZE.xs }}>
              Enter the 6-digit code we sent to {email.trim()}.
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, ""));
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void verify();
              }}
              placeholder="123456"
              aria-label="Sign-in code"
              autoFocus
              style={{ ...inputStyle, width: "100%" }}
            />
            {error ? (
              <span style={{ ...labelStyle, textTransform: "none", letterSpacing: 0, color: COLORS.redText }}>
                {error}
              </span>
            ) : null}
            <AppButton
              type="button"
              onClick={() => void verify()}
              disabled={busy}
              style={adminButtonStyle("primary", "sm", { fullWidth: true })}
            >
              Sign In
            </AppButton>
            <AppButton
              type="button"
              onClick={() => {
                setSent(false);
                setCode("");
                setError(null);
              }}
              style={exportButtonStyle}
            >
              Use a different email
            </AppButton>
          </>
        ) : (
          <>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void send();
              }}
              placeholder="you@example.com"
              aria-label="Email"
              autoComplete="email"
              style={{ ...inputStyle, width: "100%" }}
            />
            {error ? (
              <span style={{ ...labelStyle, textTransform: "none", letterSpacing: 0, color: COLORS.redText }}>
                {error}
              </span>
            ) : null}
            <AppButton
              type="button"
              onClick={() => void send()}
              disabled={busy}
              style={adminButtonStyle("primary", "sm", { fullWidth: true })}
            >
              Send Code
            </AppButton>
          </>
        )}
      </div>
    </main>
  );
};

// ---------------------------------------------------------------------------
// dashboard
// ---------------------------------------------------------------------------

/** Small secondary control: never competes with the numbers next to it. */
const exportButtonStyle: CSSProperties = {
  ...mono,
  fontSize: FONT_SIZE["2xs"],
  letterSpacing: 0,
  textTransform: "uppercase",
  cursor: "pointer",
  background: "transparent",
  color: COLORS.inkMuted,
  border: `1px solid ${COLORS.panelMuted}`,
  borderRadius: RADIUS.sm,
  padding: `${SPACE[2]}px ${SPACE[5]}px`,
  lineHeight: 1.2,
  whiteSpace: "nowrap",
};

const ExportButton: React.FC<{ onClick: () => void; label?: string; title?: string }> = ({
  onClick,
  label = "CSV",
  title,
}) => (
  <AppButton type="button" onClick={onClick} style={exportButtonStyle} title={title}>
    ↓ {label}
  </AppButton>
);


const Card: React.FC<{
  title: string;
  children: React.ReactNode;
  span?: boolean;
  action?: React.ReactNode;
}> = ({ title, children, span, action }) => (
  <section style={{ ...cardStyle, gridColumn: span ? "1 / -1" : undefined }}>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE[5],
      }}
    >
      <h2 style={{ ...sectionTitle, minWidth: 0, overflowWrap: "anywhere" }}>{title}</h2>
      {action}
    </div>
    {children}
  </section>
);


/**
 * Headline tile. Deliberately heavier and larger than anything below it: this
 * band is the licensing pitch, the sections underneath are diagnostics.
 * `note` carries the "not enough data" story so a tile never shows a
 * misleading zero.
 */
const Stat: React.FC<{ label: string; value: string; note?: string; muted?: boolean }> = ({
  label,
  value,
  note,
  muted,
}) => (
  <div
    style={{
      boxSizing: "border-box",
      background: COLORS.surface,
      border: BORDER.standard,
      borderRadius: RADIUS.md,
      padding: SPACE[8],
      display: "flex",
      flexDirection: "column",
      gap: SPACE[3],
      minWidth: 0,
    }}
  >
    <span style={labelStyle}>{label}</span>
    <span
      style={{
        ...mono,
        // A short number gets the full headline size; the "not enough data"
        // sentence steps down so a tile never dwarfs its neighbours.
        fontSize: value.length > 10 ? 20 : 34,
        lineHeight: 1,
        fontWeight: 600,
        color: muted ? COLORS.inkMuted : COLORS.ink,
        overflowWrap: "anywhere",
      }}
    >
      {value}
    </span>
    {note ? (
      <span style={{ ...mono, fontSize: FONT_SIZE["2xs"], color: COLORS.inkMuted }}>{note}</span>
    ) : null}
  </div>
);



const MetricBreakdown: React.FC<{
  label: string;
  rows: { label: string; value: string; detail: string }[];
  note: string;
}> = ({ label, rows, note }) => (
  <div style={{ ...cardStyle, padding: SPACE[8], gap: SPACE[3] }}>
    <span style={labelStyle}>{label}</span>
    <dl style={{ margin: 0, display: "grid", gap: SPACE[3], minWidth: 0 }}>
      {rows.map((r) => (
        <div key={r.label} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "baseline", gap: SPACE[3] }}>
          <dt style={{ ...mono, color: COLORS.inkMuted, fontSize: FONT_SIZE.xs }}>{r.label}</dt>
          <dd style={{ ...mono, margin: 0, textAlign: "right", color: COLORS.ink, fontSize: 20, fontWeight: 600 }}>
            {r.value}<span style={{ display: "block", color: COLORS.inkMuted, fontSize: FONT_SIZE["2xs"], fontWeight: FONT_WEIGHT_UI }}>{r.detail}</span>
          </dd>
        </div>
      ))}
    </dl>
    <span style={{ ...mono, color: COLORS.inkMuted, fontSize: FONT_SIZE["2xs"] }}>{note}</span>
  </div>
);

const Table: React.FC<{ head: string[]; rows: (string | number)[][] }> = ({ head, rows }) => (
  <div role="region" aria-label={`${head.join(", ")} table`} tabIndex={0} style={{ minWidth: 0, maxWidth: "100%", overflowX: "auto" }}>
  <table style={{ width: "100%", borderCollapse: "collapse" }}>
    <thead>
      <tr>
        {head.map((h, i) => (
          <th
            key={h}
            style={{
              ...labelStyle,
              minWidth: i === 0 && head.length > 4 ? 120 : undefined,
              textAlign: i === 0 ? "left" : "right",
              padding: `0 ${i === 0 ? 0 : SPACE[2]}px ${SPACE[3]}px`,
              whiteSpace: "nowrap",
            }}
          >
            {h}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.length === 0 ? (
        <tr>
          <td colSpan={head.length} style={{ ...rowLabelStyle }}>
            No data in range
          </td>
        </tr>
      ) : (
        rows.map((r, ri) => (
          <tr key={ri}>
            {r.map((c, ci) => (
              <td
                key={ci}
                style={
                  ci === 0
                    ? { ...rowLabelStyle, ...rowLabelWrapStyle }
                    : { ...cellStyle, paddingLeft: SPACE[2] }
                }
              >
                {c}
              </td>
            ))}
          </tr>
        ))
      )}
    </tbody>
  </table>
  </div>
);

const Dashboard: React.FC<{ session: Session }> = ({ session }) => {
  const initial = useMemo(defaultRange, []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [data, setData] = useState<DashboardData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied" | "error">("loading");
  const [trendAll, setTrendAll] = useState(false);
  const [trendTable, setTrendTable] = useState(false);
  const [confirmList, setConfirmList] = useState(false);
  const [listBusy, setListBusy] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [failures, setFailures] = useState<string[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    setFailures([]);
    const args = { p_from: from, p_to: to };

    // One report failing must never blank the rest of the page, so every RPC is
    // called in its own isolated wrapper that resolves instead of throwing.
    // `supabase.rpc` needs its receiver: calling a detached reference throws.
    const failed: string[] = [];
    const call = async <T,>(name: string, a?: unknown): Promise<T[]> => {
      try {
        const { data: rows, error: err } = await (
          supabase.rpc as unknown as (
            n: string,
            b?: unknown,
          ) => Promise<{ data: unknown; error: { message: string } | null }>
        ).call(supabase, name, a);
        if (err) throw new Error(err.message);
        return (rows as T[] | null) ?? [];
      } catch (e) {
        console.error(`admin: ${name} failed`, e);
        failed.push(name);
        return [];
      }
    };

    const [funnel, difficulty, howto, attribution, trend, subscribers, headline, rejections, nextDay, gameModes, retentionSplit, signinFunnel, classicTiming, easterEggs, subscriberActivity, rulebook, preorder] =
      await Promise.all([
        call<FunnelRow>("admin_funnel", args),
        call<DifficultyRow>("admin_difficulty", args),
        call<HowtoRow>("admin_howto", args),
        call<AttributionRow>("admin_attribution", args),
        call<TrendRow>("admin_trend", args),
        call<SubscriberRow>("admin_subscribers"),
        call<HeadlineRow>("admin_headline", args),
        call<RejectionRow>("admin_rejections", args),
        call<NextDayRow>("admin_next_day_return"),
        call<GameModeRow>("admin_game_modes", args),
        call<RetentionSplitRow>("admin_retention_split"),
        call<SigninFunnelRow>("admin_signin_funnel", { p_days: 30 }),
        call<ClassicTimingRow>("admin_classic_timing", args),
        call<{ found: number }>("admin_easter_eggs"),
        call<SubscriberActivityRow>("admin_subscriber_activity", args),
        call<{ qr_scans: number; views: number }>("admin_rulebook", args),
        call<{ views: number; clicks: number }>("admin_preorder", args),
      ]);

    setFailures(failed);

    // Every report failing means the fetch itself is broken, not an empty range.
    if (failed.length === 17) {
      setState("error");
      return;
    }

    const funnelRow = funnel[0] ?? null;
    // The allowlist check lives in the RPC: a non-allowlisted signed-in user
    // gets zero rows back from every one of them. Only treat that as "denied"
    // when the call actually succeeded.
    if (!funnelRow && !failed.includes("admin_funnel")) {
      setState("denied");
      return;
    }

    setData({
      funnel: funnelRow,
      difficulty,
      howto,
      attribution,
      trend,
      subscribers,
      subscriberActivity,
      rejections,
      headline: headline[0] ?? null,
      nextDay: nextDay[0] ?? null,
      gameModes,
      easterEggs: easterEggs[0]?.found ?? null,
      rulebook: rulebook[0] ?? null,
      preorder: preorder[0] ?? null,
      classicTiming,
      retentionSplit,
      signinFunnel,
    });


    setState("ready");
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  // ---- exports ------------------------------------------------------------
  // Every CSV is built in the browser from data these RPCs already returned,
  // so no new surface is exposed and nothing extra is collected.
  const exportInput = useMemo<ExportInput>(
    () => ({
      headline: data?.headline ?? null,
      funnel: data?.funnel ?? null,
      difficulty: data?.difficulty ?? [],
      howto: data?.howto ?? [],
      attribution: data?.attribution ?? [],
      trend: data?.trend ?? [],
      subscribers: data?.subscribers ?? [],
    }),
    [data],
  );

  const exportSection = useCallback(
    (build: (d: ExportInput) => ExportSection) => {
      const section = build(exportInput);
      downloadFile(exportFilename(section.id, from, to), sectionCsv(section));
    },
    [exportInput, from, to],
  );

  const exportHeadline = useCallback(() => exportSection(headlineSection), [exportSection]);

  const exportAll = useCallback(() => {
    downloadFile(exportFilename("all", from, to), combinedCsv(exportInput, from, to));
  }, [exportInput, from, to]);

  const exportPitch = useCallback(() => {
    downloadFile(
      exportFilename("snapshot", from, to, "md"),
      pitchSnapshot(exportInput, from, to),
      "text/markdown;charset=utf-8",
    );
  }, [exportInput, from, to]);

  const exportSubscribers = useCallback(async () => {
    setListBusy(true);
    setListError(null);
    const { data: rows, error } = await supabase.rpc("admin_export_contacts");
    setListBusy(false);
    if (error) {
      setListError("Could not fetch the list. Try again.");
      return;
    }
    const list = (rows as unknown as ContactExportRow[] | null) ?? [];
    if (list.length === 0) {
      setListError("No subscribers returned.");
      return;
    }
    downloadFile(exportFilename("contacts", from, to), contactCsv(list));
    setConfirmList(false);
  }, [from, to]);

  // The account wrapper unlinks this browser and clears account state.
  const signOut = useCallback(() => {
    void accountSignOut();
  }, []);


  const header = (
    <header
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "baseline",
        gap: SPACE[6],
        justifyContent: "space-between",
      }}
    >
      <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
        <h1 style={{ ...textStyle("title"), color: COLORS.ink, margin: 0 }}>
          {ADMIN_DASHBOARD_TITLE}
        </h1>
        <span style={labelStyle}>{session.user.email}</span>
      </div>
      <AppButton type="button" onClick={signOut} style={adminButtonStyle("ink", "sm")}>
        Sign Out
      </AppButton>
    </header>
  );

  if (state === "denied") {
    return (
      <main style={pageStyle}>
        {header}
        <div style={cardStyle}>
          <h2 style={sectionTitle}>No access</h2>
          <p style={{ ...mono, fontSize: FONT_SIZE.xs, color: COLORS.ink, margin: 0 }}>
            You're signed in as {session.user.email}, but that address isn't on the admin list. Ask
            for access, or sign out and use a different address.
          </p>
        </div>
      </main>
    );
  }

  const f = data?.funnel;

  return (
    <main style={pageStyle}>
      {/* Backup heartbeat first: a failure has to be the thing you see. */}
      <AdminBackupBanner />

      {header}

      {/* Lifetime overview first: the numbers checked every day, in plain
          questions. Then the quick date ranges and the headline numbers for
          that range; deeper reports and exports stay in the closed section. */}
      <AdminOverview />

      <section aria-label="By date range" style={{ display: "flex", flexDirection: "column", gap: SPACE[10], minWidth: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SPACE[5] }}>
        <span style={labelStyle}>Range</span>
        <div role="group" aria-label="Quick date ranges" style={{ display: "flex", flexWrap: "wrap", gap: SPACE[2] }}>
          {ADMIN_QUICK_RANGES.map(({ key, label }) => {
            const range = adminQuickRange(key);
            const selected = from === range.from && to === range.to;
            return (
              <AppButton key={key} type="button" variant="secondary" size="sm" active={selected} aria-pressed={selected}
                style={adminControlFont}
                onClick={() => { setFrom(range.from); setTo(range.to); }}>
                {label}
              </AppButton>
            );
          })}
        </div>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          aria-label="From date"
          style={inputStyle}
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-label="To date"
          style={inputStyle}
        />
        <AppButton type="button" onClick={() => void load()} style={adminButtonStyle("secondary", "sm")}>
          {state === "loading" ? "Loading…" : "Refresh"}
        </AppButton>
      </div>

      {state === "error" ? (
        <div style={{ ...cardStyle, borderColor: COLORS.red }}>
          <h2 style={{ ...sectionTitle, color: COLORS.redText }}>Could not load</h2>
          <p style={{ ...mono, fontSize: FONT_SIZE.xs, color: COLORS.ink, margin: 0 }}>
            Every dashboard query failed, so nothing below is current. Try refreshing.
          </p>
        </div>
      ) : null}

      {/* A partial failure is named rather than shown as an empty section, so a
          broken report can never be mistaken for a quiet day. */}
      {state !== "error" && failures.length > 0 ? (
        <div style={{ ...cardStyle, borderColor: COLORS.red }}>
          <h2 style={{ ...sectionTitle, color: COLORS.redText }}>Some reports failed to load</h2>
          <p style={{ ...mono, fontSize: FONT_SIZE.xs, color: COLORS.ink, margin: 0 }}>
            {failures.join(", ")} — those sections are blank because the query failed, not because
            there is no data. Everything else below is current.
          </p>
        </div>
      ) : null}

      <h2 style={sectionTitle}>Daily overview</h2>
      {(() => {
        const h = data?.headline;
        const n = (v: number | null | undefined) =>
          typeof v === "number" ? v.toLocaleString() : "—";
        const MIN = 20; // below this a rate is noise, not a signal
        return (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
              gap: SPACE[6],
            }}
          >
            <Stat
              label="Total players"
              value={n(h?.total_players)}
              note="Distinct visitors, all time"
            />
            <Stat
              label="Daily active"
              value={n(h?.dau_today)}
              note={`Today · range avg ${h ? h.dau_avg : "—"}`}
            />
            {h && h.returning_pct !== null && h.returning_eligible >= MIN ? (
              <Stat
                label="Returning players (all-time)"
                value={`${h.returning_pct}%`}
                note={`Played on more than one day · of ${h.returning_eligible.toLocaleString()} players`}
              />
            ) : (
              <Stat
                label="Returning players (all-time)"
                value="Not enough data"
                note={`Needs ${MIN}+ players · ${h ? h.returning_eligible : 0} so far`}
                muted
              />
            )}
            {(() => {
              const nd = data?.nextDay;
              if (!nd) {
                return (
                  <Stat
                    label="Next-day return"
                    value="No completed pair yet"
                    note="Needs two fully elapsed puzzle days"
                    muted
                  />
                );
              }
              const v =
                nd.visitor_pct === null ? "—" : `${nd.visitor_pct}%`;
              const e = nd.email_pct === null ? "—" : `${nd.email_pct}%`;
              return (
                <MetricBreakdown
                  label="Next-day return"
                  rows={[
                    { label: "Device", value: v, detail: `${nd.visitor_returned}/${nd.visitor_base}` },
                    { label: "Email", value: e, detail: `${nd.email_returned}/${nd.email_base}` },
                  ]}
                  note={`#${nd.base_puzzle} → #${nd.next_puzzle} · fully elapsed days`}
                />
              );
            })()}

            {(data?.retentionSplit ?? []).map((r) => {
              const pct = (ret: number, base: number) =>
                base > 0 ? `${Math.round((ret / base) * 100)}%` : "—";
              return (
                <MetricBreakdown
                  key={r.segment}
                  label={`Retention · ${r.segment === "signed_in" ? "Signed in" : "Anonymous"}`}
                  rows={[
                    { label: "Day 1", value: pct(r.d1_returned, r.d1_base), detail: `${r.d1_returned}/${r.d1_base}` },
                    { label: "Day 7", value: pct(r.d7_returned, r.d7_base), detail: `${r.d7_returned}/${r.d7_base}` },
                    { label: "Day 30", value: pct(r.d30_returned, r.d30_base), detail: `${r.d30_returned}/${r.d30_base}` },
                  ]}
                  note={`${r.players.toLocaleString()} players · all-time cohorts`}
                />
              );
            })}
            {(() => {
              const f = data?.signinFunnel ?? [];
              const get = (e: string) => f.find((r) => r.event === e)?.visitors ?? 0;
              const started = get("signin_started");
              const sent = get("signin_code_sent");
              const verified = get("signin_verified");
              const failedN = get("signin_failed");
              return (
                <Stat
                  label="Sign-in funnel (30 days)"
                  value={started > 0 ? `${Math.round((verified / started) * 100)}% verified` : "No sign-ins yet"}
                  note={`Started ${started} · code sent ${sent} · verified ${verified} · failed ${failedN} (browsers)`}
                  muted={started === 0}
                />
              );
            })()}

            {h && h.d7_pct !== null && h.d7_eligible >= MIN ? (
              <Stat
                label="Day 7 retention"
                value={`${h.d7_pct}%`}
                note={`Of ${h.d7_eligible.toLocaleString()} eligible players`}
              />
            ) : (
              <Stat
                label="Day 7 retention"
                value="Not enough data"
                note={`Needs ${MIN}+ players 7+ days old · ${h ? h.d7_eligible : 0} so far`}
                muted
              />
            )}
            <Stat label="Email list" value={n(h?.subscribers)} note="Total subscribers" />
            <Stat label="Easter egg" value={n(data?.easterEggs ?? null)} note="Players who found the card waterfall · all time" />
            <Stat label="Rulebook" value={n(data?.rulebook?.qr_scans ?? null)} note={`QR scans · ${data?.rulebook ? Number(data.rulebook.views).toLocaleString() : "–"} total views · selected range`} />
            <Stat label="Pre-order" value={n(data?.preorder?.views ?? null)} note={`Views · ${data?.preorder ? Number(data.preorder.clicks).toLocaleString() : "–"} clicks · selected range`} />
            {h && h.share_rate !== null ? (
              <Stat
                label="Share rate"
                value={`${h.share_rate}%`}
                note={`${h.shares.toLocaleString()} of ${h.runs_finished.toLocaleString()} runs`}
              />
            ) : (
              <Stat label="Share rate" value="Not enough data" note="No finished runs in range" muted />
            )}
          </div>
        );
      })()}


      <h2 style={sectionTitle}>Solo & Together · selected range</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: SPACE[8], minWidth: 0 }}>
        {(["solo", "together"] as const).map((mode) => {
          const report = data?.gameModes.find((r) => r.mode === mode);
          const name = mode === "solo" ? "Solo" : "Together";
          return (
            <Card key={mode} title={name}>
              {!report ? (
                <span style={labelStyle}>{state === "loading" ? "Loading…" : "Report unavailable"}</span>
              ) : report.games_completed === 0 ? (
                <span style={labelStyle}>No {name} games completed in this range.</span>
              ) : (
                <>
                  <Table head={["Metric", "Value"]} rows={[
                    ["Games completed", report.games_completed.toLocaleString()],
                    ["Median game length", mmss(report.median_seconds)],
                    ...(mode === "together" ? [["Avg players per game", report.avg_players]] : []),
                    ["Avg correct claims / game", report.avg_correct_claims],
                    ["Avg wrong claims / game", report.avg_wrong_claims],
                  ]} />
                  <span style={{ ...labelStyle, textTransform: "none" }}>
                    {mode === "solo" ? "Claims include the player and FELIX, not player accuracy." : "Claims include all players at the table."}
                  </span>
                </>
              )}
            </Card>
          );
        })}
      </div>
      </section>

      <Accordion type="single" collapsible style={{ minWidth: 0 }}>
        <AccordionItem value="detail" style={{ borderColor: COLORS.panelMuted }}>
          <AccordionTrigger style={{ ...sectionTitle, margin: 0, color: COLORS.ink }}>
            Detailed reports, diagnostics and exports
          </AccordionTrigger>
          <AccordionContent>
      <div style={{ display: "flex", flexDirection: "column", gap: SPACE[10], minWidth: 0 }}>
      <Accordion type="single" collapsible style={{ minWidth: 0 }}>
        <AccordionItem value="exports" style={{ borderColor: COLORS.panelMuted }}>
          <AccordionTrigger style={{ ...sectionTitle, margin: 0, color: COLORS.ink }}>Export</AccordionTrigger>
          <AccordionContent>
            <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE[5] }}>
              <ExportButton onClick={exportPitch} label="Pitch Snapshot (.md)" title="One-page headline summary to paste into a deck or an email" />
              <ExportButton onClick={exportAll} label="Everything (.csv)" />
              <ExportButton onClick={exportHeadline} label="Headline (.csv)" />
              <ExportButton onClick={() => exportSection(funnelSection)} label="Funnel (.csv)" />
              <ExportButton onClick={() => exportSection(difficultySection)} label="Difficulty (.csv)" />
              <ExportButton onClick={() => exportSection(howtoSection)} label="How to Play (.csv)" />
              <ExportButton onClick={() => exportSection(attributionSection)} label="Attribution (.csv)" />
              <ExportButton onClick={() => exportSection(listSection)} label="List summary (.csv)" />
              <ExportButton onClick={() => exportSection(trendSection)} label="Daily trend (.csv)" />
            </div>
            <div style={{ marginTop: SPACE[8], paddingTop: SPACE[5], borderTop: `1px solid ${COLORS.panelMuted}` }}>
              <AppButton type="button" onClick={() => setConfirmList(true)}
                style={{ ...exportButtonStyle, color: COLORS.redText, borderColor: COLORS.red }}>
                ↓ All Emails (Accounts + Daily List)
              </AppButton>
            </div>
      {confirmList ? (
        <div style={{ ...cardStyle, gap: SPACE[6] }}>
          <h2 style={sectionTitle}>Export subscriber emails?</h2>
          <p style={{ ...mono, fontSize: FONT_SIZE.xs, color: COLORS.ink, margin: 0 }}>
            This downloads every email we hold: Daily reminder subscribers and signed-in player
            accounts, one row each, with which lists they are on, source, sync state and first seen time. It is personal data — handle it accordingly. The export is recorded against{" "}
            {session.user.email}.
          </p>
          {listError ? (
            <span style={{ ...mono, fontSize: FONT_SIZE["2xs"], color: COLORS.redText }}>{listError}</span>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE[5] }}>
            <AppButton
              type="button"
              onClick={() => void exportSubscribers()}
              disabled={listBusy}
              style={adminButtonStyle("primary", "sm")}
            >
              {listBusy ? "Preparing…" : "Download the List"}
            </AppButton>
            <AppButton
              type="button"
              onClick={() => {
                setConfirmList(false);
                setListError(null);
              }}
              style={adminButtonStyle("secondary", "sm")}
            >
              Cancel
            </AppButton>
          </div>
        </div>
      ) : null}
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <h2 style={sectionTitle}>Daily reports & diagnostics</h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          gap: SPACE[8],
          alignItems: "start",
        }}
      >
        <Card title="Funnel">
          {f ? <>
            <AdminMetricBars baseline={f.ready_viewed} rows={[
              { label: "Ready viewed", count: f.ready_viewed },
              { label: "Run started", count: f.run_started, detail: `${pct(f.run_started, f.ready_viewed)} of ready` },
              { label: "Run finished", count: f.run_finished, detail: `${pct(f.run_finished, f.run_started)} of started` },
            ]} />
            <span style={{ ...labelStyle, textTransform: "none" }}>Bar scale: ready views · event counts, not a matched player cohort.</span>
            <Table head={["After starting", "Count", "Rate"]} rows={[
              ["Runs abandoned", f.run_abandoned, `${pct(f.run_abandoned, f.run_started)} of started`],
              ["Shared", f.shared, `${pct(f.shared, f.run_finished)} of finished`],
              ["Subscribed", f.subscribed, `${pct(f.subscribed, f.run_finished)} of finished`],
            ]} />
          </> : <span style={labelStyle}>{state === "loading" ? "Loading…" : "Report unavailable"}</span>}
        </Card>

        <Card
          title="Difficulty"
        >
          <Table
            head={["Round", "Solved", "Failed", "Solve rate", "Avg misses"]}
            rows={(data?.difficulty ?? []).map((r) => [
              `R${r.round}`,
              r.solved,
              r.failed,
              `${r.solve_rate}%`,
              r.avg_misses,
            ])}
          />
        </Card>

        <Card
          title="How to Play"
        >
          <Table
            head={["Step", "Count"]}
            rows={
              data?.howto?.[0]
                ? [
                    ["Opened", data.howto[0].opened],
                    ["Finished", data.howto[0].finished],
                    ["Skipped", data.howto[0].skipped],
                  ]
                : []
            }
          />
          <Table
            head={["Skipped on slide", "Count"]}
            rows={(data?.howto ?? [])
              .filter((r) => r.skip_slide !== null)
              .map((r) => [`Slide ${r.skip_slide}`, r.skip_count ?? 0])}
          />
        </Card>

        <Card
          title="Attribution"
        >
          <Table
            head={["Referrer", "Visitors"]}
            rows={(data?.attribution ?? [])
              .filter((r) => r.kind === "referrer")
              .map((r) => [r.source, r.visitors])}
          />
          <Table
            head={["utm_source / ref", "Visitors"]}
            rows={(data?.attribution ?? [])
              .filter((r) => r.kind === "utm_source")
              .map((r) => [r.source, r.visitors])}
          />
        </Card>

        <Card title="List">
          <Table
            head={["Source", "Subscribers", "Synced"]}
            rows={(data?.subscribers ?? []).map((r) => [r.source, r.total, r.synced])}
          />
          <span style={labelStyle}>
            Total {(data?.subscribers ?? []).reduce((n, r) => n + r.total, 0)} · synced{" "}
            {(data?.subscribers ?? []).reduce((n, r) => n + r.synced, 0)}
          </span>
        </Card>

        <Card title="Subscriber activity" span>
          <span style={labelStyle}>Latest 200 saved signup attempts in range · times in UTC · recorded from November 8, 2026</span>
          {failures.includes("admin_subscriber_activity") ? (
            <span role="status" style={labelStyle}>Activity log unavailable</span>
          ) : state === "loading" ? (
            <span role="status" style={labelStyle}>Loading activity…</span>
          ) : (data?.subscriberActivity ?? []).length === 0 ? (
            <span style={labelStyle}>No signup activity in this range.</span>
          ) : (
            <Table
              head={["Requested at (UTC)", "Subscriber (masked)", "Source", "WWD_NUMBER", "ActiveCampaign signup", "Number seed", "Seeded at (UTC)"]}
              rows={(data?.subscriberActivity ?? []).map((r) => [
                new Date(r.created_at).toISOString().replace("T", " ").slice(0, 19),
                r.email_hint, r.source, r.puzzle_number === null ? "Not supplied" : `#${r.puzzle_number}`,
                r.ac_status === "pending" ? "Pending / incomplete" : r.ac_status,
                r.seed_status === "pending" ? "Pending / incomplete" : r.seed_status,
                r.seeded_at ? new Date(r.seeded_at).toISOString().replace("T", " ").slice(0, 19) : "—",
              ])}
            />
          )}
        </Card>

        {/* Sampled Classic responsiveness (about 10% of games, no personal
            data). Tap = joiner tap → host → state → joiner paint; host taps
            are local paint only. Frames = dropped frames in pulse / roll. */}
        <Card title="Game responsiveness" span>
          {(data?.classicTiming ?? []).length === 0 ? (
            <span style={labelStyle}>No timing samples in this range.</span>
          ) : (
            <Table
              head={["Kind", "Role", "Browser", "Samples", "p50", "p95"]}
              rows={(data?.classicTiming ?? []).map((r) => [
                r.kind === "tap" ? "Tap → screen" : `Frames · ${r.surface ?? ""}`,
                r.role,
                `${r.browser}${r.in_app_instagram ? " (Instagram)" : ""}`,
                r.samples,
                r.kind === "tap" ? `${r.p50_ms ?? "–"} ms` : `${r.p50_dropped ?? "–"} dropped`,
                r.kind === "tap" ? `${r.p95_ms ?? "–"} ms` : `${r.p95_dropped ?? "–"} dropped`,
              ])}
            />
          )}
        </Card>

        {/* Diagnostic: a refused save is silent to the player by design, so the
            reason surfaces here instead. Empty is the healthy state. */}
        <Card title="Refused results">
          {(data?.rejections ?? []).length === 0 ? (
            <span style={labelStyle}>None refused in this range.</span>
          ) : (
            <Table
              head={["Reason", "Refused", "Players"]}
              rows={(data?.rejections ?? []).map((r) => [r.reason, r.rejections, r.visitors])}
            />
          )}
        </Card>



        {/* Collapsed to the most recent seven days by default: on a phone an
            inner scroll area inside a page that already scrolls is a trap. */}
        <Card
          title="Daily trend"
          span
        >
          {(() => {
            const all = [...(data?.trend ?? [])].reverse(); // newest first
            const shown = trendAll ? all : all.slice(0, 7);
            const peak = Math.max(0, ...all.flatMap((r) => [r.runs_started, r.runs_finished, r.results_saved]));
            const rows = shown.map((r) => [
              r.day,
              r.runs_started,
              r.runs_finished,
              r.results_saved,
            ]);
            return (
              <>
                {failures.includes("admin_trend") ? <span style={labelStyle}>Report unavailable</span> : shown.length === 0 ? <span style={labelStyle}>{state === "loading" ? "Loading…" : "No data in range"}</span> : <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE[8] }}>
                    {[["Started", COLORS.inkMuted], ["Finished", COLORS.blue], ["Results saved", COLORS.orange]].map(([label, color]) => (
                      <span key={label} style={{ ...mono, fontSize: FONT_SIZE.xs, color: COLORS.ink, display: "inline-flex", alignItems: "center", gap: SPACE[3] }}>
                        <span aria-hidden="true" style={{ width: SPACE[5], height: SPACE[5], background: color, borderRadius: RADIUS.sm }} />{label}
                      </span>
                    ))}
                  </div>
                  <span style={{ ...labelStyle, textTransform: "none" }}>Shared scale · peak {peak.toLocaleString()} events per day in selected range</span>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: SPACE[10] }}>
                    {shown.map((r) => <div key={r.day} style={{ minWidth: 0 }}>
                      <h3 style={{ ...sectionTitle, marginBottom: SPACE[5] }}>{r.day}</h3>
                      <AdminMetricBars baseline={peak} rows={[
                        { label: "Started", count: r.runs_started, color: COLORS.inkMuted },
                        { label: "Finished", count: r.runs_finished, color: COLORS.blue },
                        { label: "Results saved", count: r.results_saved, color: COLORS.orange },
                      ]} />
                    </div>)}
                  </div>
                  <AppButton type="button" onClick={() => setTrendTable((v) => !v)} aria-expanded={trendTable} style={exportButtonStyle}>
                    {trendTable ? "Hide table" : "Show table"}
                  </AppButton>
                  {trendTable ? <Table head={["Day", "Started", "Finished", "Results saved"]} rows={rows} /> : null}
                </>}
                {all.length > 7 ? (
                  <AppButton
                    type="button"
                    onClick={() => setTrendAll((v) => !v)}
                    style={adminButtonStyle("secondary", "sm")}
                  >
                    {trendAll ? "Show Last 7 Days" : `Show All ${all.length} Days`}
                  </AppButton>
                ) : null}
              </>
            );
          })()}
        </Card>

      </div>
      </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </main>
  );
};

const pageStyle: CSSProperties = {
  minHeight: "var(--ww-vh, 100vh)",
  minWidth: 0,
  boxSizing: "border-box",
  width: "100%",
  background: COLORS.panel,
  padding: SPACE[10],
  display: "flex",
  flexDirection: "column",
  gap: SPACE[10],
};

// ---------------------------------------------------------------------------
// route entry — session gate only; the real gate is server-side
// ---------------------------------------------------------------------------

/** The dashboard's name: the page header and the browser tab share this one string. */
export const ADMIN_DASHBOARD_TITLE = "Whoop! Whoop! Dashboard";

const AdminPage: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);

  // Same pattern as the other routes: a plain title swap, restored on unmount,
  // so the tab never keeps the dashboard name after leaving /admin.
  useEffect(() => {
    const prev = document.title;
    document.title = ADMIN_DASHBOARD_TITLE;
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setChecked(true);
    });
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecked(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!checked) {
    return <main style={{ ...pageStyle, alignItems: "center", justifyContent: "center" }} />;
  }
  return session ? <Dashboard session={session} /> : <SignInGate />;
};

export default AdminPage;
