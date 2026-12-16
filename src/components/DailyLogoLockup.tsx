import React, { useEffect, useRef, useState } from "react";
import type { LottieRefCurrentProps } from "lottie-react";
import lockupAsset from "@/assets/WhoopWhoop_Daily_Lockup.svg.asset.json";
import lockupCreamAsset from "@/assets/WhoopWhoop_Daily_Lockup_Cream.svg.asset.json";
import animationAsset from "@/assets/whoop-daily-logo.json.asset.json";
import { useThemeMode } from "@/lib/nightMode";
import { afterPaintIdleOrInteraction } from "@/lib/deferredWork";
import { HOLO_AT_LOAD } from "@/lib/holoSkin";
import { loadLottieComponent, needsFullLottie } from "@/lib/lottieLoader";
import { CLASSIC_BRAND, PUNCH, PUNCH_AT_LOAD, hexRgb } from "@/lib/palette";

// A failed chunk fetch (stale build, flaky network) must never blank the page:
// resolve to a no-op so the static lockup stays on screen.
const Lottie = React.lazy(loadLottieComponent);

const dataPromises = new Map<string, Promise<unknown>>();
const loadData = (url: string) => {
  let p = dataPromises.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    dataPromises.set(url, p);
  }
  return p;
};

/** Animation + static art for each wordmark variant. */
const VARIANTS = {
  daily: {
    animation: animationAsset.url,
    still: lockupAsset.url,
    stillCream: lockupCreamAsset.url,
    alt: "Whoop! Whoop! Daily",
  },
  classic: {
    animation: "/whoop-classic-logo.json",
    still: "/WhoopWhoop_Classic_Lockup.svg",
    stillCream: "/WhoopWhoop_Classic_Lockup_Cream.svg",
    alt: "Whoop! Whoop! Classic",
  },
  plain: {
    animation: "/whoop-plain-logo.json",
    still: "/WhoopWhoop_Dark_Logo.svg",
    stillCream: "/WhoopWhoop_Stacked_Logo.svg",
    alt: "Whoop! Whoop!",
  },
} as const;

export type LockupVariant = keyof typeof VARIANTS;

/** Still art for a variant (both themes) — used by the shared entry gate. */
export const lockupStills = (variant: LockupVariant): readonly string[] => [
  VARIANTS[variant].still,
  VARIANTS[variant].stillCream,
];

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// The Lottie paints the wordmark in warm black (#231F20). In night mode that
// disappears against the dark surface, so swap just that colour for cream —
// brand red / blue / orange are left untouched.
const DARK_RGB = [0.137, 0.122, 0.125];
const CREAM_RGB = [0.9725, 0.9490, 0.9137];
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

// Punch palette preview (src/lib/palette.ts): the brand red / blue / orange in
// the Lottie follow the brighter Punch tones too. The static still stays classic.
const unit = (hex: string) => hexRgb(hex).map((v) => v / 255);
const PUNCH_SWAPS: [number[], number[]][] = (["red", "blue", "orange"] as const).map((k) => [
  unit(CLASSIC_BRAND[k]),
  unit(PUNCH[k]),
]);

const recolorLottie = (input: unknown, swaps: [number[], number[]][]): unknown => {
  const clone = JSON.parse(JSON.stringify(input));
  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!node || typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    for (const [key, value] of Object.entries(obj)) {
      if (key === "c" && value && typeof value === "object") {
        const k = (value as { k?: unknown }).k;
        if (Array.isArray(k) && k.length >= 3 && k.every((v) => typeof v === "number")) {
          const hit = swaps.find(([from]) => from.every((v, i) => near(v, k[i] as number)));
          if (hit) {
            (value as { k: number[] }).k = [...hit[1], ...(k.slice(3) as number[])];
            continue;
          }
        }
      }
      walk(value);
    }
  };
  walk(clone);
  return clone;
};

const recolorToCream = (input: unknown): unknown => recolorLottie(input, [[DARK_RGB, CREAM_RGB]]);

// The Classic animation's first top-level precomp is only the handwritten
// “Classic” suffix. The Home uses the same drawing animation without that
// layer, cropped to the existing plain stacked-mark artboard.

/**
 * The daily logo lockup. The static SVG is painted first and stays visible
 * until the Lottie has mounted and rendered its first frame, then the two
 * cross-fade in place — no gap, no layout shift, no flicker. If the JSON fetch
 * fails, the player fails, or the visitor prefers reduced motion, the static
 * lockup simply remains.
 */
const DailyLogoLockup: React.FC<{ style?: React.CSSProperties; variant?: LockupVariant }> = ({
  style,
  variant = "daily",
}) => {
  const [json, setJson] = useState<unknown | null>(null);
  const [ready, setReady] = useState(false);
  const lottieRef = useRef<LottieRefCurrentProps | null>(null);
  const { theme } = useThemeMode();
  const art = VARIANTS[variant];
  const lockupSrc = theme === "night" ? art.stillCream : art.still;

  useEffect(() => {
    if (prefersReducedMotion()) return;
    if (!art.animation) return;
    let live = true;
    setJson(null);
    setReady(false);
    const cancel = afterPaintIdleOrInteraction(() => {
      void Promise.all([import("lottie-react"), loadData(art.animation)])
        .then(([, data]) => { if (live && !needsFullLottie(data)) setJson(data); })
        .catch(() => { /* keep the static fallback */ });
    });
    return () => {
      live = false;
      cancel();
    };
  }, [art.animation]);

  const animationData = React.useMemo(() => {
    if (!json) return json;
    const brand = PUNCH_AT_LOAD && !HOLO_AT_LOAD ? recolorLottie(json, PUNCH_SWAPS) : json;
    return theme === "night" ? recolorToCream(brand) : brand;
  }, [json, theme]);

  const layer: React.CSSProperties = {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    transition: "opacity 200ms ease",
  };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        maxWidth: 251,
        aspectRatio: variant === "plain" ? "166.15 / 131.24" : "251 / 211",
        // Query container for the DAY 100 sticker, so its drop shadow scales
        // with the lockup instead of staying at fixed phone-size pixels.
        containerType: "inline-size",
        ...style,
      }}
    >
      <img
        src={lockupSrc}
        alt={art.alt}
        style={{ ...layer, objectFit: "contain", opacity: ready ? 0 : 1 }}
      />

      {animationData && (
        <React.Suspense fallback={null}>
          <div style={{ ...layer, opacity: ready ? 1 : 0 }}>
            <Lottie
              key={theme}
              lottieRef={lottieRef}
              animationData={animationData}

              loop={false}
              autoplay
              aria-hidden="true"
              onDOMLoaded={() => setReady(true)}
              rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
              style={{ width: "100%", height: "100%" }}
            />
          </div>
        </React.Suspense>
      )}

      {/* Holo Day (Daily #100): a "DAY 100" holographic sticker, Home logo only. */}
      {HOLO_AT_LOAD && variant === "plain" && (
        <div className="ww-day100-sticker" aria-hidden="true">
          <div className="ww-day100-sticker__face">
            <span className="ww-day100-sticker__day">DAY</span>
            <span className="ww-day100-sticker__num">100</span>
          </div>
          <div className="ww-day100-sticker__flap">
            <div className="ww-day100-sticker__paper" />
          </div>
        </div>
      )}
    </div>
  );
};

export default DailyLogoLockup;
