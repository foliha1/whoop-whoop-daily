// ============================================================================
// MainTabBar (Felix's mock, 13 Dec 2026): the floating bottom nav on Home and
// You. Four tabs: Play, Leaderboard, You, Settings. A contained cream bar with
// the heavy ink border (no shadow), fixed above the page so content scrolls
// under it. The selected tab is an ink pill; only Play's icon has colour, and
// only while Play is selected. Settings opens the settings sheet in place.
// ============================================================================

import React from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Settings as SettingsIcon, Trophy, User } from "lucide-react";
import { BORDER, COLORS, RADIUS, RAW, SPACE, textStyle } from "@/lib/tokens";
import { GAME_COLUMN_MAX_W, GAME_SIDE_PAD } from "@/lib/layout";
import { tr } from "@/lib/i18n";

export type MainTab = "play" | "leaderboard" | "you";

/** Bottom space a page leaves so its last content clears the bar (64 + 2x12 pad + border + 12 gap). */
export const MAIN_TAB_BAR_SPACE = 112;

/**
 * Review switch until the new nav ships: ?homenav=a|b (Felix, 12 Dec 2026).
 * Kept for the browser tab so Play / You / back keep the preview.
 */
export function homeNavPreview(): "a" | "b" | null {
  if (typeof window === "undefined") return null;
  try {
    const v = new URLSearchParams(window.location.search).get("homenav");
    if (v === "a" || v === "b") window.sessionStorage.setItem("ww-homenav", v);
    if (v === "off") window.sessionStorage.removeItem("ww-homenav");
    const kept = window.sessionStorage.getItem("ww-homenav");
    return kept === "a" || kept === "b" ? kept : null;
  } catch {
    return null;
  }
}

/** Play's icon: the four card shapes. In colour only while selected. */
const PlayIcon: React.FC<{ on: boolean }> = ({ on }) => {
  const ink = "currentColor";
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      {/* starburst */}
      <path
        d="M6 1.2l1.1 2.4 2.5-.9-.9 2.5L11.1 6.3l-2.4 1.1.9 2.5-2.5-.9L6 11.4 4.9 9l-2.5.9.9-2.5L.9 6.3l2.4-1.1-.9-2.5 2.5.9z"
        fill={on ? RAW.orange : ink}
      />
      <rect x="13.4" y="1.8" width="9" height="9" fill={on ? RAW.cream : ink} />
      <circle cx="6" cy="18" r="4.6" fill={on ? RAW.blue : ink} />
      <path d="M17.9 13.2l5 9.2h-10z" fill={on ? RAW.red : ink} />
    </svg>
  );
};

const MainTabBar: React.FC<{
  active: MainTab;
  /** Lobby width to match; defaults to the game column. */
  width?: number | null;
  onSettings: () => void;
}> = ({ active, width, onSettings }) => {
  const tabs: { key: MainTab | "settings"; label: string; icon: React.ReactNode; to?: string }[] = [
    { key: "play", label: tr("Play"), icon: <PlayIcon on={active === "play"} />, to: "/" },
    { key: "leaderboard", label: tr("Leaderboard"), icon: <Trophy size={24} strokeWidth={2} aria-hidden="true" />, to: "/leaderboard" },
    { key: "you", label: tr("You"), icon: <User size={24} strokeWidth={2} aria-hidden="true" />, to: "/you" },
    { key: "settings", label: tr("Settings"), icon: <SettingsIcon size={24} strokeWidth={2} aria-hidden="true" /> },
  ];
  const cell = (on: boolean): React.CSSProperties => ({
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4,
    minWidth: 0, height: 64, padding: 0, borderRadius: RADIUS.sm, textDecoration: "none", border: "none", cursor: "pointer",
    background: on ? COLORS.ink : "transparent",
    color: on ? COLORS.surface : COLORS.ink,
    ...textStyle("control", true), fontSize: 15, lineHeight: 1.1, whiteSpace: "nowrap",
  });
  const bar = (
    <nav
      data-testid="main-tabbar"
      aria-label={tr("Main")}
      style={{
        position: "fixed", zIndex: 50, left: "50%", transform: "translateX(-50%)",
        bottom: "calc(env(safe-area-inset-bottom) + 12px)",
        width: width ?? `min(${GAME_COLUMN_MAX_W}px, calc(100% - ${GAME_SIDE_PAD * 2}px))`, boxSizing: "border-box",
        display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: SPACE[2],
        padding: SPACE[3], background: COLORS.surface, border: BORDER.heavy, borderRadius: RADIUS.md,
      }}
    >
      {tabs.map((t) =>
        t.to ? (
          <Link
            key={t.key}
            to={t.to}
            className="ww-press"
            data-testid={`tab-${t.key}`}
            aria-current={active === t.key ? "page" : undefined}
            style={cell(active === t.key)}
          >
            {t.icon}{t.label}
          </Link>
        ) : (
          <button key={t.key} type="button" className="ww-press" data-testid={`tab-${t.key}`} onClick={onSettings} style={cell(false)}>
            {t.icon}{t.label}
          </button>
        ),
      )}
    </nav>
  );
  return typeof document === "undefined" ? bar : createPortal(bar, document.body);
};

export default MainTabBar;
