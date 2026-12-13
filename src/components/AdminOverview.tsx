// ============================================================================
// Admin overview (Nov 2026): the lifetime numbers Felix checks first, in plain
// questions. One RPC (admin_overview) returns everything; admin accounts, the
// browsers they signed in on, and browsers tagged "This is me" are left out
// unless "Hide my activity" is switched off. People are counted by browser, so
// one person on two devices counts twice: read it for trends, not headcounts.
// ============================================================================

import React, { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { getVisitorId } from "@/lib/visitor";
import { AppButton } from "@/components/ui/AppButton";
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
} from "@/lib/tokens";

export interface OverviewSource {
  source: string;
  visitors: number;
  played: number;
  returned: number;
  signed_up: number;
  /** Browsers linked to a sign-in account (0061; missing before it). */
  accounts?: number;
}

export interface OverviewDay {
  day: string;
  daily: number;
  solo: number;
  together: number;
  /** Old mixed count (accounts + reminder joins); kept for older reports. */
  signups: number;
  /** People who played any format that day (0061). */
  players?: number;
  /** Sign-ins that finished the email code that day (0061). */
  accounts?: number;
  /** Daily reminder email list joins that day (0061). */
  reminders?: number;
}

export interface Overview {
  since: string | null;
  today: string;
  hidden_browsers: number;
  this_browser_hidden: boolean;
  players: { any: number; daily: number; solo: number; together: number; all_three: number; two_plus: number };
  returning: {
    lifetime_players: number;
    lifetime_back: number;
    return_day: string;
    yesterday_players: number;
    yesterday_back: number;
  };
  list: { total: number; by_source: { source: string; n: number }[]; accounts: number; reminder_yes: number };
  /** Codes asked for today that were never typed in (0061). */
  pending_today?: number;
  contacts?: { total: number; unconfirmed: number } | null;
  shares: { lifetime: number; today: number; invites_lifetime: number; invites_today: number };
  preorder: { clicks: number; clicks_today: number; views: number };
  sources: OverviewSource[];
  trend: OverviewDay[];
}

/** Plain names for where a subscriber joined. */
export const LIST_SOURCE_NAMES: Record<string, string> = {
  daily_result: "Daily results screen",
  prelaunch: "Pre-launch list",
  home: "Home page",
  restore: "Restore streak",
  solo: "Solo results",
  unknown: "Unknown",
};

const n = (v: number) => v.toLocaleString();
export const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((100 * part) / whole)}%` : "–");

const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

// --- styles -----------------------------------------------------------------

const ui: CSSProperties = { fontFamily: FONT_FAMILY_UI, fontVariantNumeric: "tabular-nums" };
const heading: CSSProperties = { fontFamily: FONT_FAMILY, fontSize: 24, lineHeight: 1.15, fontWeight: 400, color: COLORS.ink, margin: 0 };
const sub: CSSProperties = { ...ui, fontSize: FONT_SIZE.xs, color: COLORS.inkMuted, margin: 0 };
const chartTick = { fontFamily: FONT_FAMILY_UI, fontSize: 10, fill: COLORS.inkMuted };
const chartTooltipStyle: CSSProperties = { fontFamily: FONT_FAMILY_UI };
const grid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: SPACE[5] };
const section: CSSProperties = { display: "flex", flexDirection: "column", gap: SPACE[5], minWidth: 0 };

const Tile: React.FC<{ value: string; label: string; note?: string; tone?: "blue" | "orange"; wide?: boolean }> = ({ value, label, note, tone, wide }) => {
  const bg = tone === "blue" ? COLORS.blue : tone === "orange" ? COLORS.orange : COLORS.surface;
  const fg = tone === "blue" ? COLORS.onBlue : COLORS.ink;
  return (
    <div
      style={{
        background: bg,
        border: BORDER.standard,
        borderColor: tone === "blue" ? COLORS.ink : undefined,
        borderRadius: RADIUS.md,
        padding: `${SPACE[5]}px ${SPACE[6]}px`,
        gridColumn: wide ? "1 / -1" : undefined,
        minWidth: 0,
      }}
    >
      <div style={{ ...ui, fontSize: wide ? 40 : 30, fontWeight: 600, lineHeight: 1.1, color: fg }}>{value}</div>
      <div style={{ ...ui, fontSize: FONT_SIZE.sm, fontWeight: 600, color: fg, marginTop: SPACE[1] }}>{label}</div>
      {note ? <div style={{ ...ui, fontSize: FONT_SIZE.xs, color: tone === "blue" ? fg : COLORS.inkMuted, marginTop: SPACE[1] }}>{note}</div> : null}
    </div>
  );
};

const Section: React.FC<{ title: string; note?: string; children: React.ReactNode }> = ({ title, note, children }) => (
  <section style={section}>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: SPACE[3] }}>
      <h2 style={heading}>{title}</h2>
      {note ? <p style={sub}>{note}</p> : null}
    </div>
    {children}
  </section>
);

const table: CSSProperties = {
  ...ui,
  width: "100%",
  borderCollapse: "collapse",
  fontSize: FONT_SIZE.sm,
  background: COLORS.surface,
  border: BORDER.standard,
  borderRadius: RADIUS.md,
};
const th: CSSProperties = { textAlign: "right", fontWeight: 600, color: COLORS.inkMuted, padding: `${SPACE[3]}px ${SPACE[3]}px`, borderBottom: BORDER.standard, whiteSpace: "nowrap" };
const td: CSSProperties = { textAlign: "right", padding: `${SPACE[3]}px ${SPACE[3]}px`, borderTop: `1px solid ${COLORS.panelMuted}`, color: COLORS.ink, whiteSpace: "nowrap" };

/** Missing (report from before 0061) shows as a dash, never as a zero. */
const num = (v: number | undefined | null) => (typeof v === "number" ? n(v) : "–");

const TREND_SERIES: { key: keyof OverviewDay; label: string; color: string; bar?: boolean }[] = [
  { key: "players", label: "Players (any format)", color: COLORS.blue },
  { key: "accounts", label: "New accounts", color: COLORS.ink, bar: true },
  { key: "daily", label: "Daily players", color: COLORS.blue },
  { key: "solo", label: "Solo players", color: COLORS.orange },
  { key: "together", label: "Together players", color: COLORS.red },
  { key: "reminders", label: "Joined reminder emails", color: COLORS.ink, bar: true },
];

/** Small multiples: each line gets its own scale, so one spike day never flattens the rest. */
const TrendChart: React.FC<{ days: OverviewDay[] }> = ({ days }) => (
  <div style={{ ...grid, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
    {TREND_SERIES.filter((s) => days.some((d) => typeof d[s.key] === "number")).map((s) => {
      const total = days.reduce((sum, d) => sum + Number(d[s.key] ?? 0), 0);
      const last = days.length ? Number(days[days.length - 1][s.key] ?? 0) : 0; // yesterday: today is left off
      const data = days.map((d) => ({ day: shortDate(d.day), v: Number(d[s.key] ?? 0) }));
      return (
        <div key={s.key} style={{ background: COLORS.surface, border: BORDER.standard, borderRadius: RADIUS.md, padding: SPACE[5], minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: SPACE[3] }}>
            <span style={{ ...ui, fontSize: FONT_SIZE.sm, fontWeight: 600, color: COLORS.ink }}>
              <span aria-hidden style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: s.color, marginRight: 6 }} />
              {s.label}
            </span>
            <span style={sub}>{n(last)} yesterday · {n(total)} in 30 days</span>
          </div>
          <div style={{ height: 90, marginTop: SPACE[3] }}>
            <ResponsiveContainer width="100%" height="100%">
              {s.bar ? (
                <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -28 }}>
                  <XAxis dataKey="day" tick={chartTick} interval={9} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={chartTick} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v: number) => [n(v), s.label]} contentStyle={chartTooltipStyle} wrapperStyle={chartTooltipStyle} />
                  <Bar dataKey="v" fill={s.color} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                </BarChart>
              ) : (
                <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -28 }}>
                  <XAxis dataKey="day" tick={chartTick} interval={9} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={chartTick} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v: number) => [n(v), s.label]} contentStyle={chartTooltipStyle} wrapperStyle={chartTooltipStyle} />
                  <Line dataKey="v" stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      );
    })}
  </div>
);

/**
 * Pure view, so it can be tested and previewed without the database.
 * Order (Dec 11 2026): today, growth, 30-day trend, sources, then the
 * lifetime detail (formats, sharing and sales). Accounts are counted from
 * finished sign-ins, apart from the reminder email list.
 */
export const AdminOverviewView: React.FC<{
  data: Overview;
  hideMine: boolean;
  onHideMineChange: (hide: boolean) => void;
  onTagBrowser: (hide: boolean) => void;
  busy?: boolean;
}> = ({ data, hideMine, onHideMineChange, onTagBrowser, busy = false }) => {
  const p = data.players;
  const r = data.returning;
  const t: Partial<OverviewDay> = data.trend.find((d) => d.day === data.today) ?? { daily: 0, solo: 0, together: 0, signups: 0 };
  const pending = data.pending_today ?? 0;
  const hasAccounts = data.sources.some((s) => typeof s.accounts === "number");
  return (
    <div data-testid="admin-overview" style={{ display: "flex", flexDirection: "column", gap: SPACE[12], minWidth: 0 }}>
      {/* Whose activity counts */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SPACE[5], ...ui, fontSize: FONT_SIZE.sm, color: COLORS.ink }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: SPACE[3], cursor: "pointer" }}>
          <input type="checkbox" checked={hideMine} onChange={(e) => onHideMineChange(e.target.checked)} />
          Hide my activity
        </label>
        <span style={sub}>
          {hideMine ? `${n(data.hidden_browsers)} admin and test browsers left out` : "Showing everyone, including admins"}
        </span>
        <AppButton
          type="button"
          disabled={busy}
          onClick={() => onTagBrowser(!data.this_browser_hidden)}
          style={{ ...buttonStyle("quiet", "sm"), fontFamily: FONT_FAMILY_UI, fontWeight: FONT_WEIGHT_UI }}
        >
          {data.this_browser_hidden ? "Count This Browser Again" : "This Is Me"}
        </AppButton>
      </div>

      <Section title="Today so far" note={`${shortDate(data.today)} · UTC day in progress`}>
        <div style={grid}>
          <Tile
            tone="blue"
            value={num(t.players)}
            label="players today"
            note={`Daily ${n(t.daily ?? 0)} · Solo ${n(t.solo ?? 0)} · Together ${n(t.together ?? 0)}`}
          />
          <Tile
            value={num(t.accounts)}
            label="new accounts today"
            note={pending > 0 ? `${n(pending)} asked for a code but didn't finish` : "Finished the email code"}
          />
          <Tile value={num(t.reminders)} label="joined reminder emails today" />
          <Tile value={n(data.shares.today)} label="Daily shares today" note={`${n(data.shares.invites_today)} invite links opened`} />
          <Tile value={n(data.preorder.clicks_today)} label="cart clicks today" />
        </div>
      </Section>

      <Section title="Growth" note={data.since ? `All time, since ${shortDate(data.since)}` : "All time"}>
        <div style={grid}>
          <Tile tone="blue" value={n(p.any)} label="unique players" note="Counted by browser" />
          <Tile value={n(data.list.accounts)} label="accounts" note="Signed in with an email code" />
          <Tile value={data.contacts ? n(data.contacts.total) : "–"} label="email contacts" note="Everyone in WW: Updates" />
          <Tile value={n(data.list.reminder_yes)} label="said yes to reminders" />
          <Tile
            value={pct(r.lifetime_back, r.lifetime_players)}
            label="came back to the Daily"
            note={`${n(r.lifetime_back)} of ${n(r.lifetime_players)} played on 2+ days`}
          />
          <Tile
            value={pct(r.yesterday_back, r.yesterday_players)}
            label="came back yesterday"
            note={`${n(r.yesterday_back)} of ${n(r.yesterday_players)} came back on ${shortDate(r.return_day)}`}
          />
        </div>
      </Section>

      <Section title="Last 30 days" note="Per day · today is left off until it ends">
        <TrendChart days={data.trend.filter((d) => d.day !== data.today)} />
      </Section>

      <Section title="Where players come from" note="All time · first visit to the Daily">
        <div style={{ overflowX: "auto", minWidth: 0 }}>
          <table style={table}>
            <thead>
              <tr>
                <th style={{ ...th, textAlign: "left" }}>Source</th>
                <th style={th}>Visitors</th>
                <th style={th}>Played</th>
                <th style={th}>Came back</th>
                <th style={th}>{hasAccounts ? "Accounts" : "Signed up"}</th>
              </tr>
            </thead>
            <tbody>
              {data.sources.map((s) => {
                const got = hasAccounts ? s.accounts ?? 0 : s.signed_up;
                return (
                  <tr key={s.source}>
                    <td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{s.source}</td>
                    <td style={td}>{n(s.visitors)}</td>
                    <td style={td}>{n(s.played)}</td>
                    <td style={td}>{n(s.returned)} · {pct(s.returned, s.played)}</td>
                    <td style={{ ...td, fontWeight: 600, color: s.visitors >= 50 && got === 0 ? COLORS.redText : COLORS.ink }}>
                      {n(got)} · {pct(got, s.visitors)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p style={sub}>
          {hasAccounts
            ? '"Accounts" is the share of visitors who signed in with an email code. "Came back" is the share of players who played on 2 or more days.'
            : '"Signed up" is the share of visitors who signed in with email or joined the Daily reminder list. "Came back" is the share of players who played on 2 or more days.'}
        </p>
      </Section>

      <Section title="Players by format" note="All time · a player who tried two formats counts in both">
        <div style={grid}>
          <Tile value={n(p.daily)} label="played Daily" />
          <Tile value={n(p.solo)} label="played Solo" />
          <Tile value={n(p.together)} label="played Together" />
          <Tile value={n(p.two_plus)} label="played 2 or more" note={`${n(p.all_three)} played all three`} />
        </div>
      </Section>

      <Section title="Sharing and sales" note="All time">
        <div style={grid}>
          <Tile value={n(data.shares.lifetime)} label="Daily shares" />
          <Tile value={n(data.shares.invites_lifetime)} label="Together invite links opened" />
          <Tile value={n(data.preorder.views)} label="deck page views" />
          <Tile value={n(data.preorder.clicks)} label="cart clicks" note={pct(data.preorder.clicks, data.preorder.views) + " of page views"} />
        </div>
      </Section>
    </div>
  );
};

const AdminOverview: React.FC = () => {
  const [hideMine, setHideMine] = useState(true);
  const [data, setData] = useState<Overview | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (hide: boolean) => {
    setState((s) => (s === "ready" ? s : "loading"));
    const { data: out, error } = await (
      supabase.rpc as unknown as (n: string, a: unknown) => Promise<{ data: unknown; error: { message: string } | null }>
    ).call(supabase, "admin_overview", { p_hide_admin: hide, p_visitor_id: getVisitorId() });
    // A missing or malformed report reads as an error, never as zeros.
    const valid = !!out && typeof out === "object" && "players" in (out as object) && Array.isArray((out as Overview).trend);
    if (error || !valid) {
      console.error("admin: admin_overview failed", error);
      setState("error");
      return;
    }
    const { data: c } = await (
      supabase.rpc as unknown as (n: string) => Promise<{ data: unknown }>
    ).call(supabase, "admin_contact_totals");
    setData({ ...(out as Overview), contacts: (c as Overview["contacts"]) ?? null });
    setState("ready");
  }, []);

  useEffect(() => {
    void load(hideMine);
  }, [hideMine, load]);

  const tagBrowser = async (hide: boolean) => {
    setBusy(true);
    await (
      supabase.rpc as unknown as (n: string, a: unknown) => Promise<{ data: unknown; error: unknown }>
    ).call(supabase, "admin_tag_browser", { p_visitor_id: getVisitorId(), p_hide: hide });
    await load(hideMine);
    setBusy(false);
  };

  if (state === "error") {
    return (
      <div style={{ background: COLORS.surface, border: BORDER.standard, borderColor: COLORS.red, borderRadius: RADIUS.md, padding: SPACE[8] }}>
        <h2 style={{ ...heading, color: COLORS.redText }}>Overview could not load</h2>
        <p style={{ ...sub, color: COLORS.ink, marginTop: SPACE[3] }}>The detailed reports below may still work. Try refreshing.</p>
      </div>
    );
  }
  if (!data) return <p style={sub}>Loading overview…</p>;
  return (
    <AdminOverviewView
      data={data}
      hideMine={hideMine}
      onHideMineChange={setHideMine}
      onTagBrowser={(hide) => void tagBrowser(hide)}
      busy={busy}
    />
  );
};

export default AdminOverview;
