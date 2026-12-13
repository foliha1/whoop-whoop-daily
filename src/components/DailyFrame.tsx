import React from "react";
import DailyShapeRule from "@/components/DailyShapeRule";
import { COLORS, SPACE } from "@/lib/tokens";
import { SPOOK_AT_LOAD } from "@/lib/skin";
import { PATTERN_RAILS_ENABLED } from "@/lib/patternRails";

/** Max width of the content column shared by every daily screen. */
export const DAILY_CONTENT_MAX_W = 402;

/**
 * The single outer shell shared by the daily screens (ready, gameplay,
 * result): themed page, 24px padding, optional shape rules, and a centred
 * content column capped at 402px by default. The Daily itself hides the rules
 * and uses the same 420px ceiling as Solo.
 */
const DailyFrame: React.FC<{
  /** Gap inside the content column. */
  gap?: number;
  /** Page edge padding. Shrinks on short viewports so the CTA stays in view. */
  pad?: number;
  /** Left and right padding when it should differ from `pad`. */
  padX?: number;
  /** Gap between the shape rules and the content column. */
  railGap?: number;
  /** When true the content column takes all the space between the rules and
   *  never grows past it, so children can size themselves to fit. */
  fill?: boolean;
  /** Page background tone. Gameplay uses `panel`; every other screen stays cream. */
  tone?: "surface" | "panel";
  /** Overrides the page fill (the Daily Archive's light blue). */
  background?: string;
  /** Let editorial pages use two Daily content columns on large windows. */
  wide?: boolean;
  /** Reserve the shared top-left 44px Home/Leave slot in the top pattern. */
  topControl?: boolean;
  /** Grow with content and let the page scroll instead of clipping. */
  scroll?: boolean;
  /** Hide the top and bottom pattern strips. */
  noRails?: boolean;
  /** Optional wider play column; Solo uses the same 420px ceiling. */
  contentMaxWidth?: number;
  /** Where the content column sits between the rails: centred (default) or
   *  pinned under the top rail so short screens do not float mid-page. */
  align?: "center" | "top";
  children?: React.ReactNode;
}> = ({ gap = 24, pad = 24, padX, railGap = 24, fill = false, tone = "surface", wide = false, topControl = false, scroll = false, noRails: noRailsProp = false, contentMaxWidth = DAILY_CONTENT_MAX_W, align = "center", background, children }) => {
  // The pattern strips are sunset everywhere (PATTERN_RAILS_ENABLED, 13 Dec 2026).
  const noRails = noRailsProp || !PATTERN_RAILS_ENABLED;
  const pageFill = background ?? (tone === "panel" ? COLORS.panel : COLORS.surface);
  // The page colour also goes on <body>, so the app's route fade (which fades
  // the page out to whatever is behind it) never flashes cream between two
  // khaki pages (Felix, 13 Dec 2026: smooth entries and exits).
  React.useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.backgroundColor = pageFill;
    return () => { document.body.style.backgroundColor = ""; };
  }, [pageFill]);
  return (
  <div
    className={SPOOK_AT_LOAD ? "ww-spook-frame" : undefined}
    style={{
      position: "relative",
      minHeight: "var(--ww-vh)",
      height: scroll ? "auto" : "var(--ww-vh)",
      boxSizing: "border-box",
      background: pageFill,
      display: "flex",
      flexDirection: "column",
      justifyContent: align === "top" ? "flex-start" : "space-between",
      alignItems: "center",
      gap: railGap,
      padding: `${pad}px ${padX ?? pad}px`,
      paddingBottom: `calc(${pad}px + env(safe-area-inset-bottom))`,
      overflowY: scroll ? "visible" : fill ? "hidden" : "auto",
      "--daily-content-max-width": `${contentMaxWidth}px`,
      "--daily-content-padding-x": `${padX ?? pad}px`,
    } as React.CSSProperties}
  >

    {noRails ? (
      // Without the top rail, narrow screens keep a band clear of the fixed
      // Home/Leave control so it never sits on Daily content (index.css).
      <span
        className={topControl ? "ww-top-control-clear" : undefined}
        style={topControl ? ({ "--ww-top-clear": `${Math.max(0, 12 + 44 + SPACE[2] - pad)}px` } as React.CSSProperties) : undefined}
      />
    ) : <DailyShapeRule clearStart={topControl ? Math.max(0, 12 + 44 + SPACE[4] - pad) : 0} />}

    <div
      style={{
        width: "100%",
        maxWidth: wide ? contentMaxWidth * 2 : contentMaxWidth,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap,
        ...(fill ? { flex: "1 1 auto", minHeight: 0 } : {}),
      }}
    >

      {children}
    </div>

    {noRails ? (
      <span style={align === "top" ? { marginTop: "auto" } : undefined} />
    ) : (
      <DailyShapeRule style={align === "top" ? { marginTop: "auto" } : undefined} />
    )}
  </div>
  );
};

export default DailyFrame;
