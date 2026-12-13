import { LEADERBOARDS_ENABLED } from "@/lib/featureFlags";
import { useAccountGate } from "@/hooks/useAccountGate";
import { MainTabBarHost } from "@/components/MainTabBar";
import { archiveNumberFromPath } from "./lib/dailyArchive";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useNavigationType, useParams } from "react-router-dom";
import { createElement, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { pageVeiled, subscribePageVeil } from "@/lib/pageFade";
import { afterFirstContent } from "@/lib/deferredWork";
import { Helmet, HelmetProvider } from "react-helmet-async";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme-context";
import { COLORS } from "@/lib/tokens";
import { UI_EASE, UI_ENTER_MS, UI_EXIT_MS } from "@/lib/animationTiming";
import CardFlipLoader from "@/components/CardFlipLoader";
import SpookGhost from "@/components/SpookGhost";
import Holo100Splash from "@/components/Holo100Splash";
import SnowFall from "@/components/SnowFall";
import { useUmbrella } from "@/lib/launch";
import { enterThemeZone, leaveThemeZone, CLASSIC_THEME_FILE } from "@/lib/sounds";

const INSTALL_ASSET_VERSION = "20260925";

import DebugOnlyRoute from "./components/DebugOnlyRoute.tsx";
import RouteErrorBoundary from "./components/RouteErrorBoundary.tsx";
import { tr } from "@/lib/i18n";

/**
 * After a new build, an open tab may still ask for old hashed page files that
 * no longer exist. Reload once to pick up the fresh build instead of a blank
 * screen; the session flag prevents a reload loop if the file is truly gone.
 */
const RELOAD_FLAG = "ww_chunk_reload";
const reloadOnceForStaleChunk = (): boolean => {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG)) return false;
    sessionStorage.setItem(RELOAD_FLAG, "1");
  } catch {
    return false;
  }
  window.location.reload();
  return true;
};
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadOnceForStaleChunk()) event.preventDefault();
  });
  window.addEventListener("load", () => {
    window.setTimeout(() => {
      try { sessionStorage.removeItem(RELOAD_FLAG); } catch { /* ignore */ }
    }, 10_000);
  });
}
/**
 * A lazily loaded page that can be fetched ahead (`.preload`). Once its code
 * has arrived the page renders straight away: React.lazy alone still
 * suspends for one frame even when the code is cached, which showed a blank
 * or loading frame in the middle of every page fade.
 */
type LazyPage<P> = React.FC<P> & { preload: () => Promise<{ default: React.ComponentType<P> }> };
function lazyPage<P extends object>(load: () => Promise<{ default: React.ComponentType<P> }>): LazyPage<P> {
  let loaded: React.ComponentType<P> | null = null;
  let inflight: Promise<{ default: React.ComponentType<P> }> | null = null;
  const preload = () => {
    inflight ??= load().then((m) => { loaded = m.default; return m; }, (error) => { inflight = null; throw error; });
    return inflight;
  };
  const Lazy = lazy(() =>
    preload().catch((error) => {
      if (reloadOnceForStaleChunk()) return new Promise<{ default: React.ComponentType<P> }>(() => {});
      throw error;
    }),
  );
  const Page = ((props: P) => {
    const Loaded = loaded;
    return createElement(Loaded ?? (Lazy as unknown as React.ComponentType<P>), props);
  }) as LazyPage<P>;
  Page.preload = preload;
  return Page;
}

const MultiplayerPage = lazyPage(() => import("./pages/MultiplayerPage.tsx"));
const loadMultiplayerPage = MultiplayerPage.preload;
const DailyPage = lazyPage(() => import("./pages/DailyPage.tsx"));
const loadDailyPage = DailyPage.preload;
const SupportPage = lazyPage(() => import("./pages/SupportPage.tsx"));
const loadSupportPage = SupportPage.preload;
const RulesPage = lazyPage(() => import("./pages/RulesPage.tsx"));
const loadRulesPage = RulesPage.preload;
const PreorderPage = lazyPage(() => import("./pages/PreorderPage.tsx"));
const loadPreorderPage = PreorderPage.preload;
const AdminPage = lazyPage(() => import("./pages/AdminPage.tsx"));
const loadAdminPage = AdminPage.preload;
const GroupsPage = lazyPage(() => import("./pages/GroupsPage.tsx"));
const loadGroupsPage = GroupsPage.preload;
const YouPage = lazyPage(() => import("./pages/YouPage.tsx"));
const loadYouPage = YouPage.preload;
const LeaderboardPage = lazyPage(() => import("./pages/LeaderboardPage.tsx"));
const loadLeaderboardPage = LeaderboardPage.preload;
const SettingsPage = lazyPage(() => import("./pages/SettingsPage.tsx"));
const loadSettingsPage = SettingsPage.preload;
const DailyArchivePage = lazyPage(() => import("./pages/DailyArchivePage.tsx"));
const loadDailyArchivePage = DailyArchivePage.preload;
const PrivacyPage = lazyPage(() => import("./pages/PrivacyPage.tsx"));
const loadPrivacyPage = PrivacyPage.preload;
const TermsPage = lazyPage(() => import("./pages/TermsPage.tsx"));
const loadTermsPage = TermsPage.preload;
const FaqPage = lazyPage(() => import("./pages/FaqPage.tsx"));
const loadFaqPage = FaqPage.preload;

/**
 * Editorial pages reached by in-app links. During a route change their code
 * is fetched while the old page fades out, so the new page fades in already
 * built instead of flashing a blank fallback and then popping in.
 */
const ROUTE_PRELOAD: Record<string, () => Promise<unknown>> = {
  // Game screens too: on a slow phone the old page fades out while their code
  // arrives, instead of a blank fallback flashing between the two.
  "/": loadMultiplayerPage,
  "/daily": loadDailyPage,
  "/classic": loadMultiplayerPage,
  "/classic.html": loadMultiplayerPage,
  "/preorder": loadPreorderPage,
  "/settings": loadSettingsPage,
  "/rules": loadRulesPage,
  "/about": loadSupportPage,
  "/faq": loadFaqPage,
  // Every other page too (13 Dec 2026): Leaderboard and You used to flash
  // their loading card for a frame between the fade out and the fade in.
  "/leaderboard": loadLeaderboardPage,
  "/you": loadYouPage,
  "/daily/archive": loadDailyArchivePage,
  "/privacy": loadPrivacyPage,
  "/terms": loadTermsPage,
  "/groups": loadGroupsPage,
  "/admin": loadAdminPage,
};
/** The page code a path needs, including /daily/archive/N and /classic/CODE. */
const preloadFor = (pathname: string): (() => Promise<unknown>) | undefined => {
  const path = pathname.replace(/\/$/, "") || "/";
  if (ROUTE_PRELOAD[path]) return ROUTE_PRELOAD[path];
  if (path.startsWith("/daily/archive/")) return loadDailyPage;
  if (path.startsWith("/classic/")) return loadMultiplayerPage;
  return undefined;
};
/** Longest a route change waits for page code before showing the fallback. */
const ROUTE_PRELOAD_MAX_MS = 900;
const NotFound = lazyPage(() => import("./pages/NotFound.tsx"));



/** /daily/archive/N: a past Daily, remounted per puzzle; anything else goes to the calendar. */
const ArchiveGame: React.FC = () => {
  const { n } = useParams();
  const num = Number(n);
  // A free account is needed (Felix, 13 Dec 2026): signed out → the archive's sign-in screen.
  const { ready, signedIn } = useAccountGate();
  if (archiveNumberFromPath(`/daily/archive/${n ?? ""}`) === null) return <Navigate to="/daily/archive" replace />;
  if (!ready) return <CardFlipLoader label={tr("Loading")} layout="page" />;
  if (!signedIn) return <Navigate to={`/daily/archive${window.location.search}`} replace />;
  return <DailyPage key={`archive-${num}`} />;
};

/** Legacy /play and /play/:roomCode → /classic?r=CODE, code preserved. */
const ClassicRedirect: React.FC = () => {
  const { roomCode } = useParams<{ roomCode?: string }>();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (roomCode && !params.get("r")) params.set("r", roomCode);
  const qs = params.toString();
  return <Navigate to={`/classic${qs ? `?${qs}` : ""}`} replace />;
};

const ProductInstallHead: React.FC = () => {
  const { pathname } = useLocation();
  const umbrella = useUmbrella();
  const classic = pathname === "/classic.html" || pathname === "/classic" || pathname.startsWith("/classic/");
  const home = umbrella && pathname === "/";
  const product = classic ? "classic" : home ? "home" : "daily";
  const title = classic ? "Whoop! Whoop! Classic" : home ? "Whoop! Whoop!" : "Whoop! Whoop! Daily";
  const themeColor = classic ? "#231F20" : "#F8F2E9";

  // Keep exactly one canonical and one og:url per page: a page's own tag
  // replaces the static homepage one; pages without one get their own address.
  useEffect(() => {
    const href = `https://whoop-whoop.com${pathname === "/" ? "/" : pathname.replace(/\/$/, "")}`;
    const sync = () => {
      const own = document.head.querySelector('link[rel="canonical"][data-rh]');
      const fallback = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]:not([data-rh])');
      if (own) fallback?.remove();
      else if (fallback) fallback.href = href;
      else {
        const link = document.createElement("link");
        link.rel = "canonical";
        link.href = href;
        document.head.appendChild(link);
      }

      const ownOg = document.head.querySelector('meta[property="og:url"][data-rh]');
      const fallbackOg = document.head.querySelector<HTMLMetaElement>('meta[property="og:url"]:not([data-rh])');
      if (ownOg) fallbackOg?.remove();
      else if (fallbackOg) fallbackOg.content = href;
      else {
        const meta = document.createElement("meta");
        meta.setAttribute("property", "og:url");
        meta.content = href;
        document.head.appendChild(meta);
      }
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.head, { childList: true });
    sync();
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <Helmet>
      <link rel="icon" href={home ? "/icons/home/favicon-32.png?v=20260929" : `/icons/${product}/favicon-32.png?v=${INSTALL_ASSET_VERSION}`} sizes="32x32" type="image/png" />
      <link rel="icon" href={home ? "/icons/home/favicon-16.png?v=20260929" : `/icons/${product}/favicon-16.png?v=${INSTALL_ASSET_VERSION}`} sizes="16x16" type="image/png" />
      <link rel="apple-touch-icon" href={home ? "/icons/home/apple-touch-icon.png?v=20260929" : `/icons/${product}/apple-touch-icon.png?v=${INSTALL_ASSET_VERSION}`} sizes="180x180" />
      <link rel="manifest" href={`/${product}.webmanifest?v=${home ? "20260929" : INSTALL_ASSET_VERSION}`} />
      <meta name="apple-mobile-web-app-title" content={title} />
      <meta name="theme-color" content={themeColor} />
      <meta property="og:url" content={`https://whoop-whoop.com${pathname === "/" ? "/" : pathname.replace(/\/$/, "")}`} />
    </Helmet>
  );
};

/**
 * Plain <a href="/about"> links (bylines, Settings rows, Rules, sign-in
 * notes) used to reload the whole site: a white flash, the fonts and logo
 * loading again. Same-site clicks now go through the router like every other
 * tap, so they get the same fade. New tabs, modified clicks, downloads and
 * real files (.html, images) still go to the browser.
 */
const InAppLinks: React.FC = () => {
  const navigate = useNavigate();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let url: URL;
      try { url = new URL(a.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      if (/\.[a-z0-9]+$/i.test(url.pathname)) return;
      // Same page, only an #anchor: the browser scrolls there itself.
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
      e.preventDefault();
      navigate(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [navigate]);
  return null;
};

const EntryRouteMusic: React.FC = () => {
  useEffect(() => {
    enterThemeZone(CLASSIC_THEME_FILE);
    return () => leaveThemeZone();
  }, []);
  return null;
};

const AnimatedRoutes: React.FC = () => {
  const location = useLocation();
  const umbrella = useUmbrella();
  const [displayLocation, setDisplayLocation] = useState(location);
  const [stage, setStage] = useState<"fadeIn" | "fadeOut">("fadeIn");
  const navigationType = useNavigationType();
  const scrollPositions = useRef(new Map<string, number>());
  // In-page screen switches (Home → Solo, Together...) fade the same wrapper.
  const veiled = useSyncExternalStore(subscribePageVeil, pageVeiled, () => false);

  // The app restores scroll itself, behind the fade: the browser's own restore
  // jumped the OLD page to the new position before it faded out.
  useEffect(() => {
    if (!("scrollRestoration" in window.history)) return;
    const prev = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = prev; };
  }, []);

  // A new page starts at the top (it used to open wherever the last page was
  // scrolled to); Back returns to where that page was left; #anchors scroll to
  // their section. All of it happens while the page is still invisible.
  const firstPaint = useRef(true);
  useLayoutEffect(() => {
    if (firstPaint.current) { firstPaint.current = false; return; }
    const saved = scrollPositions.current.get(displayLocation.key);
    if (navigationType === "POP" && saved !== undefined) {
      window.scrollTo(0, saved);
      return;
    }
    const id = displayLocation.hash ? decodeURIComponent(displayLocation.hash.slice(1)) : "";
    const target = id ? document.getElementById(id) : null;
    if (target) target.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
    // displayLocation.key alone decides; navigationType is read for that swap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayLocation.key]);

  const path = displayLocation.pathname;
  const entryMusic = umbrella && path !== "/" && path !== "/daily" && path !== "/today" && path !== "/you" && !path.startsWith("/daily/archive/") && !path.startsWith("/classic") && !path.startsWith("/play");

  useEffect(() => {
    if (location.key === displayLocation.key) return;
    setStage("fadeOut");
    let cancelled = false;
    // Remember where the old page was scrolled, for the back button.
    scrollPositions.current.set(displayLocation.key, window.scrollY);
    const load = preloadFor(location.pathname);
    const ready = load
      ? Promise.race([
          load().catch(() => undefined),
          new Promise((r) => window.setTimeout(r, ROUTE_PRELOAD_MAX_MS)),
        ])
      : Promise.resolve();
    const exited = new Promise((r) => window.setTimeout(r, UI_EXIT_MS));
    void Promise.all([ready, exited]).then(() => {
      if (cancelled) return;
      setDisplayLocation(location);
      setStage("fadeIn");
    });
    return () => { cancelled = true; };
  }, [location, displayLocation]);

  // The pre-order page is one tap from Home (IRL, the pre-order note): fetch
  // its code once the current page has painted and gone idle.
  // Once the current page has painted and gone idle, warm what the next tap
  // most likely needs: the game screens' code and the card back and die art,
  // so a game opens with its cards already drawn.
  useEffect(() => afterFirstContent(() => {
    void loadPreorderPage().catch(() => undefined);
    void loadDailyPage().catch(() => undefined);
    void loadMultiplayerPage().catch(() => undefined);
    void import("@/lib/preloadArt").then((m) => m.preloadEssentialGameArt()).catch(() => undefined);
  }), []);

  return (
    <div
      className="page-transition"
      style={{
        opacity: stage === "fadeIn" && !veiled ? 1 : 0,
        transition: `opacity ${stage === "fadeIn" && !veiled ? UI_ENTER_MS : UI_EXIT_MS}ms ${UI_EASE}`,
        minHeight: "var(--ww-vh)",
      }}
    >
      <RouteErrorBoundary resetKey={displayLocation.key}>
      <Suspense
        fallback={(
          <div
            aria-hidden="true"
            style={{ minHeight: "var(--ww-vh)", background: COLORS.surface }}
          />
        )}
      >
        <Routes location={displayLocation}>
          <Route path="/" element={umbrella ? <MultiplayerPage home /> : <DailyPage />} />
          <Route path="/daily" element={umbrella ? <DailyPage /> : <Navigate to={`/${location.search}`} replace />} />
          {/* Daily Archive: past puzzles replayed for fun, never scored. */}
          <Route path="/daily/archive" element={umbrella ? <DailyArchivePage /> : <Navigate to="/" replace />} />
          <Route path="/daily/archive/:n" element={umbrella ? <ArchiveGame /> : <Navigate to="/" replace />} />
          <Route path="/today" element={umbrella ? <Navigate to={`/daily${location.search}`} replace /> : <DailyPage />} />
          {/* Groups remains available for testing under ?debug=1 only. */}
          <Route path="/groups" element={<DebugOnlyRoute><Suspense fallback={<CardFlipLoader label="Loading Groups" layout="page" />}><GroupsPage /></Suspense></DebugOnlyRoute>} />
          {/* The player's long-term self. Not indexed, same as groups. */}
          {LEADERBOARDS_ENABLED && <Route path="/leaderboard" element={<Suspense fallback={<CardFlipLoader label={tr("Loading Leaderboard")} layout="page" />}><LeaderboardPage /></Suspense>} />}
          <Route path="/settings" element={<Suspense fallback={<CardFlipLoader label={tr("Loading Settings")} layout="page" />}><SettingsPage /></Suspense>} />
          <Route path="/you" element={<Suspense fallback={<CardFlipLoader label={tr("Loading Your Stats")} layout="page" />}><YouPage /></Suspense>} />
          <Route path="/about" element={<SupportPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/preorder" element={<PreorderPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/admin" element={<AdminPage />} />



          {/* Classic lives at /classic. The .html twin is the document the host
              actually serves with Classic link-preview tags (see
              scripts/classicHead.mjs), so it must render the game too. */}
          <Route path="/classic" element={<MultiplayerPage />} />
          <Route path="/classic.html" element={<MultiplayerPage />} />
          <Route path="/classic/:roomCode" element={<MultiplayerPage />} />
          {/* Legacy /play links redirect, preserving the room code. */}
          <Route path="/play" element={<ClassicRedirect />} />
          <Route path="/play/:roomCode" element={<ClassicRedirect />} />
          {/* Debug-gated routes: 404 in production, live under ?debug=1. */}
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
          <MainTabBarHost />
        {entryMusic ? <EntryRouteMusic key={path} /> : null}
      </Suspense>
      </RouteErrorBoundary>
    </div>
  );
};


const App = () => (
  // Keep the provider and root Helmet on the same module version after HMR.
  <HelmetProvider>
    <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ProductInstallHead />
          <InAppLinks />
          <AnimatedRoutes />
          <SpookGhost />
          <SnowFall />
          <Holo100Splash />
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </HelmetProvider>
);

export default App;
