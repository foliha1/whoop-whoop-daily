// ============================================================================
// MainTabBar (Felix's mock, 13 Dec 2026): the floating bottom nav on Home and
// You. Four tabs: Play, Leaderboard, You, Settings. A contained cream bar with
// the heavy ink border (no shadow), fixed above the page so content scrolls
// under it. The selected tab is an ink pill; only Play's icon has colour, and
// only while Play is selected. Settings opens the settings sheet in place.
// ============================================================================

import React from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { Settings as SettingsIcon, Trophy, User } from "lucide-react";
import { BORDER, COLORS, RADIUS, RAW, SPACE, textStyle } from "@/lib/tokens";
import { GAME_COLUMN_MAX_W, GAME_SIDE_PAD } from "@/lib/layout";
import { tr } from "@/lib/i18n";
import { UI_ENTER_MS, UI_EXIT_MS } from "@/lib/animationTiming";
import { pageVeiled, subscribePageVeil } from "@/lib/pageFade";

export type MainTab = "play" | "leaderboard" | "you" | "settings";

/** Bottom space a page leaves so its last content clears the bar (64 + 2x12 pad + border + 12 gap). */
export const MAIN_TAB_BAR_SPACE = 112;

/** The new nav is the default (Felix, 13 Dec 2026). */
export const NEW_NAV_DEFAULT = true;

/**
 * Which Home nav to show. "b" (the bottom tab bar) is the default since
 * 13 Dec 2026. ?homenav=a|b|old still switch it for review, kept for the
 * browser tab ("old" = the chip lobby from before); ?homenav=off clears it.
 */
export function homeNavPreview(): "a" | "b" | null {
  const fallback = NEW_NAV_DEFAULT ? "b" : null;
  if (typeof window === "undefined") return fallback;
  try {
    const v = new URLSearchParams(window.location.search).get("homenav");
    if (v === "a" || v === "b" || v === "old") window.sessionStorage.setItem("ww-homenav", v);
    if (v === "off") window.sessionStorage.removeItem("ww-homenav");
    const kept = window.sessionStorage.getItem("ww-homenav");
    if (kept === "old") return null;
    return kept === "a" || kept === "b" ? kept : fallback;
  } catch {
    return fallback;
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
      <rect x="13.4" y="1.8" width="9" height="9" fill={on ? COLORS.surface : ink} />
      <circle cx="6" cy="18" r="4.6" fill={on ? RAW.blue : ink} />
      <path d="M17.9 13.2l5 9.2h-10z" fill={on ? RAW.red : ink} />
    </svg>
  );
};

// The bar is ONE object across Play / You / Leaderboard (Felix, 13 Dec 2026):
// pages register it with <MainTabBar/>, and <MainTabBarHost/> (mounted once in
// App, outside the routes) draws it, so it never unmounts or flashes between
// tabs. It rises in once per visit; on a tap the selected pill starts gliding
// to the new tab right away, even while the next page is still loading.
type BarProps = { active: MainTab; width?: number | null; hidden?: boolean };
let slot: BarProps | null = null;
const subs = new Set<() => void>();
let clearTimer: number | undefined;
const emit = () => subs.forEach((fn) => fn());
const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
const TAB_PATHS = new Set(["/", "/you", "/leaderboard", "/settings"]);

/** A page's claim on the bar. Renders nothing itself; see MainTabBarHost. */
const MainTabBar: React.FC<BarProps> = ({ active, width, hidden = false }) => {
  React.useLayoutEffect(() => {
    window.clearTimeout(clearTimer);
    slot = { active, width, hidden };
    emit();
    return () => {
      // Cleared at once; the host keeps drawing the last bar while a tab tap is
      // still loading its page, so tab-to-tab never gaps.
      clearTimer = window.setTimeout(() => { slot = null; emit(); }, 0);
    };
  }, [active, width, hidden]);
  return null;
};

const TAB_PAD = SPACE[3];
const TAB_GAP = SPACE[2];
const pillLeft = (i: number) => `calc(${TAB_PAD}px + ${i} * ((100% - ${TAB_PAD * 2}px - ${TAB_GAP * 3}px) / 4 + ${TAB_GAP}px))`;

/** Fade band: 48px of gradient, then solid down to the screen edge behind the bar (12 + 92 bar). */
// One eased fade from the bottom edge of the window up past the bar's top
// (Felix, 13 Dec 2026: "start the fade from the bottom of the window"). No
// solid block: full page colour only at the very bottom edge.
const TAB_BAR_FADE_ABOVE = 96;
const TAB_BAR_FADE_H = TAB_BAR_FADE_ABOVE + 12 + 92;
/** Stops along a smoothstep curve (top = clear, bottom = page colour), so no edge shows. */
const fadeStops = (color: string) => {
  const steps = 12;
  const stops: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * t * (3 - 2 * t);
    stops.push(`color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent) ${Math.round(t * 100)}%`);
  }
  return stops.join(", ");
};

/** The page's own fill: DailyFrame paints it on <body> (khaki sign-in pages, cream elsewhere). */
function usePageColor(): string {
  const read = () => {
    if (typeof document === "undefined") return COLORS.surface;
    const c = document.body.style.backgroundColor;
    return c || COLORS.surface;
  };
  const [color, setColor] = React.useState(read);
  React.useEffect(() => {
    setColor(read());
    const mo = new MutationObserver(() => setColor(read()));
    mo.observe(document.body, { attributes: true, attributeFilter: ["style"] });
    return () => mo.disconnect();
  }, []);
  return color;
}

/** Draws the registered bar. Mount once, inside the router. */
export const MainTabBarHost: React.FC = () => {
  const registered = React.useSyncExternalStore(subscribe, () => slot, () => null);
  const { pathname } = useLocation();
  const [tapped, setTapped] = React.useState<MainTab | null>(null);
  const [entered, setEntered] = React.useState(false);
  const lastRef = React.useRef<BarProps | null>(null);
  if (registered) lastRef.current = registered;
  React.useEffect(() => { if (registered && registered.active === tapped) setTapped(null); }, [registered, tapped]);
  // Leaving to a non-tab page, or the tap's page never registers: let go of the pending tap.
  React.useEffect(() => { if (!TAB_PATHS.has(pathname)) setTapped(null); }, [pathname]);
  const live = registered ?? (tapped ? lastRef.current : null);
  // While Home swaps screens behind the page fade (lobby → Solo), the bar fades with the page.
  const veiled = React.useSyncExternalStore(subscribePageVeil, pageVeiled, () => false);
  const show = live !== null && !live.hidden && TAB_PATHS.has(pathname) && !veiled;
  // Leaving for a page without the bar, it stays drawn for the length of the
  // page's own fade out and fades with it; coming back, it fades in with the
  // new page (13 Dec 2026: it used to vanish on the tap and pop back in).
  const [lingering, setLingering] = React.useState(false);
  const [back, setBack] = React.useState(false);
  const [prevShow, setPrevShow] = React.useState(show);
  // Adjusted during render, so the first frame after the change already fades.
  if (show !== prevShow) {
    setPrevShow(show);
    setLingering(!show);
    setBack(show && entered);
  }
  React.useEffect(() => {
    if (!lingering) return;
    const t = window.setTimeout(() => setLingering(false), UI_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [lingering]);
  React.useEffect(() => {
    if (!back) return;
    const t = window.setTimeout(() => setBack(false), UI_ENTER_MS + 50);
    return () => window.clearTimeout(t);
  }, [back]);
  const current = show ? live : lingering ? lastRef.current : null;
  const pageColor = usePageColor();
  React.useEffect(() => {
    if (!show || entered) return;
    const t = window.setTimeout(() => setEntered(true), 600);
    return () => window.clearTimeout(t);
  }, [show, entered]);
  if (!current) return null;
  const leaving = !show;
  const active = tapped ?? current.active;
  // Settings is a page now, not a modal (Felix, 13 Dec 2026).
  const tabs: { key: MainTab; label: string; icon: React.ReactNode; to: string }[] = [
    { key: "play", label: tr("Play"), icon: <PlayIcon on={active === "play"} />, to: "/" },
    { key: "leaderboard", label: tr("Leaderboard"), icon: <Trophy size={24} strokeWidth={2} aria-hidden="true" />, to: "/leaderboard" },
    { key: "you", label: tr("You"), icon: <User size={24} strokeWidth={2} aria-hidden="true" />, to: "/you" },
    { key: "settings", label: tr("Settings"), icon: <SettingsIcon size={24} strokeWidth={2} aria-hidden="true" />, to: "/settings" },
  ];
  const activeIndex = tabs.findIndex((t) => t.key === active);
  const cell = (on: boolean): React.CSSProperties => ({
    position: "relative", zIndex: 1,
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4,
    minWidth: 0, height: 64, padding: 0, borderRadius: RADIUS.sm, textDecoration: "none", border: "none", cursor: "pointer",
    background: "transparent",
    color: on ? COLORS.surface : COLORS.ink,
    ...textStyle("control", true), fontSize: 15, lineHeight: 1.1, whiteSpace: "nowrap",
  });
  const bar = (
    <nav
      data-testid="main-tabbar"
      aria-label={tr("Main")}
      className={leaving ? "ww-tabbar-out" : !entered ? "ww-tabbar-in" : back ? "ww-tabbar-back" : undefined}
      style={{
        position: "fixed", zIndex: 50, left: "50%", transform: "translateX(-50%)",
        bottom: "calc(env(safe-area-inset-bottom) + 12px)",
        width: current.width ?? `min(${GAME_COLUMN_MAX_W}px, calc(100% - ${GAME_SIDE_PAD * 2}px))`, boxSizing: "border-box",
        display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: TAB_GAP,
        padding: TAB_PAD, background: COLORS.surface, border: BORDER.heavy, borderRadius: RADIUS.md,
      }}
    >
      {/* The selected pill: one ink block that glides to the active tab. */}
      <span
        aria-hidden="true"
        className="ww-tab-pill"
        style={{
          position: "absolute", top: TAB_PAD, bottom: TAB_PAD, left: pillLeft(activeIndex),
          width: `calc((100% - ${TAB_PAD * 2}px - ${TAB_GAP * 3}px) / 4)`,
          background: COLORS.ink, borderRadius: RADIUS.sm,
        }}
      />
      {tabs.map((t) => (
          <Link
            key={t.key}
            to={t.to}
            className="ww-press ww-tab-cell"
            data-testid={`tab-${t.key}`}
            aria-current={current.active === t.key ? "page" : undefined}
            onClick={() => { if (t.key !== current.active) setTapped(t.key); }}
            style={cell(active === t.key)}
          >
            {t.icon}{t.label}
          </Link>
      ))}
    </nav>
  );
  // Content scrolling under the bar fades into the page colour first, so the
  // bar reads as separate from what is behind it (Felix, 13 Dec 2026).
  const fade = (
    <div
      aria-hidden="true"
      data-testid="main-tabbar-fade"
      className={`ww-tabbar-band${leaving ? " ww-tabbar-out" : !entered ? " ww-tabbar-fade-in" : back ? " ww-tabbar-back" : ""}`}
      style={{
        "--ww-tabfade": pageColor,
        position: "fixed", zIndex: 49, left: 0, right: 0, bottom: 0,
        height: `calc(env(safe-area-inset-bottom) + ${TAB_BAR_FADE_H}px)`,
        pointerEvents: "none",
        background: `linear-gradient(to bottom, ${fadeStops("var(--ww-tabfade)")})`,
      } as React.CSSProperties}
    />
  );
  return createPortal(<>{fade}{bar}</>, document.body);
};

export default MainTabBar;
