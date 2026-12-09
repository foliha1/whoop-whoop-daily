import React, { useEffect, useRef, useState } from "react";
import { getLocalDateString } from "@/lib/daily";
import { MOTION } from "@/lib/tokens";
import { useUmbrella } from "@/lib/launch";
import { useThemeMode } from "@/lib/nightMode";
import { SPOOK_AT_LOAD } from "@/lib/skin";

/** Natural tile geometry — 15 shapes on a 24px pitch, 19px tall. */
const TILE_W = 360;
const TILE_H = 19;
const PITCH = 24;
const SHAPES_PER_TILE = TILE_W / PITCH; // 15

/**
 * One tile for both themes. Every shape colour is a frozen brand literal
 * (RAW.blue / RAW.red / RAW.orange / RAW.khaki) so no shape can ever dissolve
 * into the ground: khaki reads on cream and on warm black alike.
 */
export const PATTERN_URL = "/WhoopWhoop_Daily_Pattern_Seamless.svg";
/** ON only: triangles in brand black (light) / brand off-white (night). */
export const PATTERN_URL_INK = "/WhoopWhoop_Daily_Pattern_Seamless_Ink.svg";
export const PATTERN_URL_NIGHT = "/WhoopWhoop_Daily_Pattern_Seamless_Night.svg";
/** Spook Spook recolours of the three tiles, chosen once at page load. */
export const PATTERN_URL_SPOOK = "/WhoopWhoop_Daily_Pattern_Seamless_Spook.svg";
export const PATTERN_URL_INK_SPOOK = "/WhoopWhoop_Daily_Pattern_Seamless_Ink_Spook.svg";
export const PATTERN_URL_NIGHT_SPOOK = "/WhoopWhoop_Daily_Pattern_Seamless_Night_Spook.svg";

/**
 * Deterministic per-day shift, in shape cells. Keyed off the same LOCAL
 * calendar date the puzzle uses, so the pattern and the puzzle roll over
 * together at the player's own midnight. Always a whole cell, so the seamless
 * loop is never broken.
 */
/**
 * The strip eases in once per page load: the first time any strip has a
 * measured band and its tile has decoded, it opens from the centre out while
 * fading up, so it no longer lands all at once. Every later mount (moving
 * between screens) shows it at rest, so the frame never re-plays.
 */
let revealSpent = false;
const decoded = new Map<string, Promise<void>>();
const decodeTile = (src: string): Promise<void> => {
  let p = decoded.get(src);
  if (!p) {
    p = new Promise<void>((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const d = img.decode?.();
        if (d) d.then(() => resolve()).catch(() => resolve());
        else resolve();
      };
      img.onerror = () => resolve();
      img.src = src;
    });
    decoded.set(src, p);
  }
  return p;
};
/** Longest the strip waits for its tile before easing in anyway. */
const REVEAL_WAIT_MS = 700;

const dayCellOffset = (now = new Date()) => {
  const [y, m, d] = getLocalDateString(now).split("-").map(Number);
  const days = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return ((days % SHAPES_PER_TILE) + SHAPES_PER_TILE) % SHAPES_PER_TILE;
};

/**
 * The brand pattern strip that tops and tails the daily screens.
 *
 * The painted band is snapped to an odd whole number of shape cells and
 * centred, so a shape always sits dead-centre and no shape is ever clipped at
 * either edge. Each day the tile slides by a whole number of cells.
 *
 * The tile is theme-agnostic: shape colours are frozen brand literals.
 */
const DailyShapeRule: React.FC<{ style?: React.CSSProperties; clearStart?: number }> = ({ style, clearStart = 0 }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const umbrella = useUmbrella();
  const { theme } = useThemeMode();
  const patternUrl = SPOOK_AT_LOAD
    ? (umbrella ? (theme === "night" ? PATTERN_URL_NIGHT_SPOOK : PATTERN_URL_INK_SPOOK) : PATTERN_URL_SPOOK)
    : (umbrella ? (theme === "night" ? PATTERN_URL_NIGHT : PATTERN_URL_INK) : PATTERN_URL);
  const [box, setBox] = useState({ width: 0, height: 0 });
  // "rest" = visible, no animation. "wait" = hidden until the tile is ready.
  // "in" = playing the one-time ease-in.
  const [reveal, setReveal] = useState<"rest" | "wait" | "in">(() => (revealSpent ? "rest" : "wait"));

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () =>
      setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { width, height } = box;

  useEffect(() => {
    if (reveal !== "wait" || width <= 0) return;
    if (revealSpent) {
      setReveal("rest");
      return;
    }
    let live = true;
    const go = () => {
      if (!live) return;
      live = false;
      // A second strip on the same screen (top and bottom) claims the same
      // load, so both ease in together; only later mounts rest.
      queueMicrotask(() => {
        revealSpent = true;
      });
      setReveal("in");
    };
    decodeTile(patternUrl).then(go);
    const cap = window.setTimeout(go, REVEAL_WAIT_MS);
    return () => {
      live = false;
      window.clearTimeout(cap);
    };
  }, [reveal, width, patternUrl]);
  const scale = height > 0 ? height / TILE_H : 1;
  const pitch = PITCH * scale;

  let baseBand: React.CSSProperties = { width: 0 };
  if (width > 0 && pitch > 0) {
    if (width < TILE_W * scale) {
      // Narrow (mobile): scale one whole tile down to fit — nothing to clip.
      baseBand = {
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "center",
        backgroundSize: "contain",
      };
    } else {
      let cells = Math.floor(width / pitch);
      if (cells % 2 === 0) cells -= 1; // odd → a shape lands dead-centre
      baseBand = {
        position: "absolute",
        left: "50%",
        top: 0,
        transform: "translateX(-50%)",
        width: cells * pitch,
        height: "100%",
        backgroundRepeat: "repeat-x",
        backgroundSize: `auto 100%`,
        backgroundPosition: `calc(50% + ${dayCellOffset() * pitch}px) center`,
      };
    }
  }

  const layerStyle: React.CSSProperties = {
    ...baseBand,
    backgroundImage: `url(${patternUrl})`,
    transition: `opacity ${MOTION.slow}`,
    ...(reveal === "wait" ? { opacity: 0 } : {}),
  };
  const layerClass = reveal === "in" ? "daily-shape-rule-in" : undefined;

  if (clearStart <= 0) {
    return (
      <div
        ref={hostRef}
        className="daily-shape-rule"
        aria-hidden="true"
        style={{ ...style, position: "relative" }}
      >
        <div className={layerClass} style={layerStyle} />
      </div>
    );
  }

  return (
    <div
      className="daily-shape-rule"
      aria-hidden="true"
      data-clear-start={clearStart > 0 ? "true" : undefined}
      style={{ ...style, position: "relative", paddingLeft: clearStart, boxSizing: "border-box" }}
    >
      <div ref={hostRef} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
        <div className={layerClass} style={layerStyle} />
      </div>
    </div>
  );
};

export default DailyShapeRule;
