import { Helmet } from "react-helmet-async";
import { useParams, useSearchParams } from "react-router-dom";
import React, { Suspense, useEffect, useState } from "react";
import { COLORS } from "@/lib/tokens";
import { prewarmTheme, CLASSIC_THEME_FILE } from "@/lib/sounds";
import { afterPaintIdleOrInteraction } from "@/lib/deferredWork";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
const IntroAnimation = React.lazy(() => import("@/components/IntroAnimation"));
import { hasSeenIntro, preloadIntroJson } from "@/components/IntroAnimation";
import whoopLightLogoUrl from "@/assets/lovable-hosted-backup/WhoopWhoop_Light_Logo.svg?url";
import spookLightLogo from "@/assets/spook/spook-logo-light.svg?url";
import spookNightLogo from "@/assets/spook/spook-logo-night.svg?url";
import { SPOOK_AT_LOAD } from "@/lib/skin";
import { useThemeMode } from "@/lib/nightMode";


// ARCHIVED: the front-loaded Classic logo intro is parked, not deleted.
// IntroAnimation.tsx, its JSON and the preload plumbing all stay in place.
// Flip INTRO_ENABLED back to true to bring it back; ?intro=1 plays it on
// demand in the meantime (handy for QA and for showing it off).
const INTRO_ENABLED = false;

// TODO: Temporary intro QA override — set to false to restore once-per-visitor behavior.
const FORCE_INTRO_EVERY_RELOAD_FOR_TESTING = true;

// Kick off the download as early as possible: the moment this module
// evaluates, before the component mounts. The index.html <link rel="preload">
// has already started the fetch — this just latches the promise.
if (INTRO_ENABLED) preloadIntroJson();

const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

import MultiplayerWindow from "@/components/MultiplayerWindow";
import { homeNavPreview } from "@/components/MainTabBar";
import { useUmbrella } from "@/lib/launch";
// Brand art served from the repo (Punch palette, 17 Dec 2026), not Lovable storage.
const whoopLightLogo = { url: whoopLightLogoUrl };

type IntroStatus = "pending" | "running" | "skipped" | "complete" | "timeout" | "none";

interface MultiplayerPageProps {
  home?: boolean;
}

const MultiplayerPage: React.FC<MultiplayerPageProps> = ({ home = false }) => {
  useBodyScrollLock();
  const umbrella = useUmbrella();
  // New-nav Home: the lobby scrolls inside this root so nothing hides under the tab bar.
  const [newNavHome] = useState(() => homeNavPreview() === "b");
  const lobbyScrolls = home && umbrella && newNavHome;
  const { theme } = useThemeMode();
  const { roomCode: roomCodeParam } = useParams<{ roomCode?: string }>();
  const [searchParams] = useSearchParams();
  // Invite links are /classic?r=CODE (see MultiplayerWindow.shareUrl); the legacy
  // /classic/:roomCode path is still honoured.
  const roomCode = roomCodeParam ?? searchParams.get("r") ?? undefined;
  const modeParam = searchParams.get("mode");
  const initialMode = modeParam === "solo" || modeParam === "multiplayer" ? modeParam : undefined;

  const introRequested = INTRO_ENABLED || searchParams.get("intro") === "1";

  const initialIntroStatus = (): IntroStatus => {
    if (!introRequested) return "none";
    const alreadySeen = hasSeenIntro();
    if (!FORCE_INTRO_EVERY_RELOAD_FOR_TESTING && alreadySeen) {
      return "none";
    }
    if (prefersReducedMotion()) {
      return "skipped";
    }
    return "pending";
  };
  const [introStatus, setIntroStatus] = useState<IntroStatus>(initialIntroStatus);
  const [introData, setIntroData] = useState<unknown | null>(null);

  // Preload the current lobby mark without changing the classic match-cut.
  useEffect(() => {
    const img = new Image();
    img.src = SPOOK_AT_LOAD ? (theme === "night" ? spookNightLogo : spookLightLogo) : whoopLightLogo.url;
  }, [theme]);
  useEffect(() => {
    return afterPaintIdleOrInteraction(() => prewarmTheme(CLASSIC_THEME_FILE));
  }, []);

  // Wait for the intro JSON — no short-timer bail. Load times vary wildly on
  // the same connection, so any small cutoff drops the intro at random. The
  // safety net inside IntroAnimation covers the "started but never finished"
  // case; here we just wait.
  useEffect(() => {
    if (introStatus !== "pending") return;
    let cancelled = false;
    preloadIntroJson().then((json) => {
      if (cancelled) return;
      if (json) {
        setIntroData(json);
        setIntroStatus("running");
      } else {
        setIntroStatus("skipped");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [introStatus]);

  // The intro is a one-shot overlay with its own dark ground. Once it is done
  // it unmounts: the page ground is the themed solid plus the pattern strips,
  // with nothing behind the content.
  const introMounted = introStatus === "running";
  // Hide the lobby entirely until the intro decision has resolved. Otherwise
  // the lobby paints first and gets hidden a frame later when the intro
  // mounts — a visible flash.
  const lobbyVisible = introStatus !== "pending";

  const title = home ? "Whoop! Whoop!" : "Whoop! Whoop! Classic";

  // Set the tab title by mutating the existing <title> element in place —
  // a Helmet <title> would append a second tag alongside index.html's.
  // Route meta (description, og:*) is intentionally NOT emitted here: the
  // static index.html tags are the single set, and this route is noindex.
  useEffect(() => {
    const prev = document.title;
    document.title = title;
    return () => {
      document.title = prev;
    };
  }, []);

  const handleIntroDone = (reason: "complete" | "skip" | "timeout" | "error") => {
    if (reason === "complete") setIntroStatus("complete");
    else if (reason === "skip") setIntroStatus("skipped");
    else if (reason === "timeout") setIntroStatus("timeout");
    else setIntroStatus("none");
  };

  return (
    <>
      <Helmet>
        {home ? (
          <>
            <meta name="description" content="The memory game where the rules keep changing. Play the Daily, go Solo, or play Together." />
            <link rel="canonical" href="https://whoop-whoop.com/" />
            <meta property="og:title" content="Whoop! Whoop!" />
            <meta property="og:description" content="The memory game where the rules keep changing. Play the Daily, go Solo, or play Together." />
            <meta property="og:url" content="https://whoop-whoop.com/" />
          </>
        ) : <meta name="robots" content="noindex, nofollow" />}
      </Helmet>
      <div
        className="mp-page-root"
        role="main"
        aria-label="Whoop! Whoop! Classic"
        style={{
          height: "var(--ww-vh)",
          width: "100%",
          // Game screens fit the viewport. The new-nav Home lobby (tab bar) may
          // be taller than a small phone, so it scrolls (Felix, 13 Dec 2026).
          overflowX: "hidden",
          overflowY: lobbyScrolls ? "auto" : "hidden",
          overscrollBehaviorY: "contain",
          position: "relative",
          isolation: "isolate",
          backgroundColor: COLORS.surface,
          boxSizing: "border-box",
        }}
      >
        {/* The ground, the brand pattern strips and the centred column all come
            from the entry screens' DailyFrame (and from GameShell in play), so
            this page only supplies the viewport and the intro overlay. */}
        {introMounted && (
          <Suspense fallback={null}>
            <IntroAnimation preloadedData={introData} onDone={handleIntroDone} />
          </Suspense>
        )}

        <div style={{ height: "100%", visibility: lobbyVisible ? "visible" : "hidden" }}>
          <MultiplayerWindow
            initialRoomCode={roomCode}
            initialMode={initialMode}
            introStatus={introStatus === "pending" ? "running" : introStatus}
            home={home}
          />
        </div>
      </div>

    </>
  );
};

export default MultiplayerPage;

