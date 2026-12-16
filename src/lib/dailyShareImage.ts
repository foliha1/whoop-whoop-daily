// ============================================================================
// Daily share image — a 1080x1350 PNG drawn with the Canvas 2D API.
//
// Marks and counts only: never a card face, a grid position, the rule that was
// rolled, or anything else that could spoil the day's puzzle.
// ============================================================================

import { studyLevelLabel } from "@/lib/studyLevels";
import { STUDY_LEVELS_ENABLED } from "@/lib/featureFlags";
import { DAILY_ROUNDS } from "@/lib/dailyEngine";
import type { DailyResult } from "@/lib/daily";
import { RAW, FONT_FAMILY } from "@/lib/tokens";
import { DAILY_100_NUMBER } from "@/lib/daily100";
import { SPOOK_AT_LOAD } from "@/lib/skin";
import patternUrl from "@/assets/lovable-hosted-backup/WhoopWhoop_Daily_Pattern_Seamless.svg?url";
import lockupUrl from "@/assets/lovable-hosted-backup/WhoopWhoop_Daily_Lockup.svg?url";
import lockupCreamUrl from "@/assets/lovable-hosted-backup/WhoopWhoop_Daily_Lockup_Cream.svg?url";
import spookLogoLight from "@/assets/spook/spook-logo-light.svg?url";
import spookLogoNight from "@/assets/spook/spook-logo-night.svg?url";
import { tr, trn } from "@/lib/i18n";
import { loadBadgeImage } from "@/lib/badgeImages";
import { badgeName } from "@/lib/badgeCatalog";
import { isStreakBadge } from "@/lib/streakBadges";
// Brand art served from the repo (Punch palette, 17 Dec 2026), not Lovable storage.
const lockupAsset = { url: lockupUrl };
const lockupCreamAsset = { url: lockupCreamUrl };
const patternAsset = { url: patternUrl };

/**
 * Blue/red as TEXT on the cream card. Under Spook the brand fills shift with
 * RAW, but text drawn on cream needs the readable light shades — the same
 * values --ww-blue-text / --ww-red-text use in the light theme.
 */
const TEXT_BLUE = SPOOK_AT_LOAD ? "#557202" : RAW.blue;
const TEXT_RED = SPOOK_AT_LOAD ? "#9400BD" : RAW.red;

/** The Spook logo's own box (src/assets/spook/spook-logo-*.svg): 147x133. */
const SPOOK_LOGO_W = 147;
const SPOOK_LOGO_H = 133;

/** Which surface the card is drawn on. Light is the original composition. */
export type ShareImageTheme = "light" | "night";

/**
 * Per-theme surface/ink only. Brand red, blue and orange — and therefore the
 * result marks — are identical in both, exactly as they are in the app.
 */
const THEME = {
  light: {
    surface: RAW.cream,
    ink: RAW.warmBlack,
    panel: RAW.khaki,
    lockup: SPOOK_AT_LOAD ? spookLogoLight : lockupAsset.url,
    pattern: SPOOK_AT_LOAD
      ? "/WhoopWhoop_Daily_Pattern_Seamless_Spook.svg"
      : patternAsset.url,
  },
  night: {
    surface: RAW.warmBlack,
    ink: RAW.cream,
    // The night equivalent of the khaki panel (--ww-panel in night mode).
    panel: "#3A3335",
    lockup: SPOOK_AT_LOAD ? spookLogoNight : lockupCreamAsset.url,
    pattern: SPOOK_AT_LOAD
      ? "/WhoopWhoop_Daily_Pattern_Seamless_Night_Spook.svg"
      : "/WhoopWhoop_Daily_Pattern_Seamless_Night.svg",
  },
} as const;

export const SHARE_IMAGE_W = 1080;
export const SHARE_IMAGE_H = 1350;

const PAD = 80;

/** Canvas has no emoji font of its own: name the system ones. */
const EMOJI_FONT = `"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ${FONT_FAMILY}, sans-serif`;

/** Streaks only make the card at 3+ days — below that it's clutter. */
const SHARE_STREAK_MIN = 3;

// --- Shape rule geometry ----------------------------------------------------
// The same seamless brand tile `DailyShapeRule` paints on screen.
const RULE_W = 920;
const RULE_H = 49.24;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });

const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
};

/** The score line, matching the wording used in the share text. */
export function scoreLine(result: DailyResult, streak?: number | null): string {
  return scoreSegments(result, streak)
    .map((s) => s.text)
    .join("");
}

type Segment = { text: string; color: string };

/**
 * The score line split into coloured runs. Concatenated, this is exactly the
 * string `scoreLine` returns.
 */
export function scoreSegments(
  result: DailyResult,
  streak?: number | null,
  ink: string = RAW.warmBlack,
  /** The image shows misses as red marks, so it leaves the written count out. */
  hideMisses = false
): Segment[] {
  const solved = result.roundsSolved ?? 0;
  const misses = result.totalMisses ?? 0;
  const dot: Segment = { text: " · ", color: ink };
  const segs: Segment[] = [];

  if (solved === 0) {
    segs.push({ text: tr("Whooped! Better luck tomorrow"), color: TEXT_RED });
  } else {
    segs.push({ text: tr("{n} of {total}", { n: solved, total: DAILY_ROUNDS }), color: TEXT_BLUE });
    if (!hideMisses) {
      segs.push(dot);
      segs.push(
        misses === 0
          ? { text: tr("Clean"), color: TEXT_BLUE }
          : {
              text: trn(misses, "{n} miss", "{n} misses"),
              color: TEXT_RED,
            }
      );
    }
  }

  if (STUDY_LEVELS_ENABLED) {
    segs.push(dot);
    segs.push({ text: studyLevelLabel(result.studyLevel), color: ink });
  }

  if (typeof streak === "number" && streak >= SHARE_STREAK_MIN) {
    segs.push(dot);
    segs.push({ text: tr("{n} day streak", { n: streak }), color: ink });
  }

  return segs;
}

/** Draw the score line as one centred string with per-segment colours. */
function drawScoreLine(
  ctx: CanvasRenderingContext2D,
  result: DailyResult,
  streak: number | null | undefined,
  cy: number,
  ink: string
) {
  const segs = scoreSegments(result, streak, ink, true);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  // Shrink to fit with the study level and a streak on the same line.
  let size = 72;
  let widths: number[] = [];
  for (; size >= 44; size -= 4) {
    ctx.font = `${size}px ${FONT_FAMILY}`;
    widths = segs.map((s) => ctx.measureText(s.text).width);
    if (widths.reduce((a, b) => a + b, 0) <= SHARE_IMAGE_W - 96) break;
  }
  const total = widths.reduce((a, b) => a + b, 0);
  let x = (SHARE_IMAGE_W - total) / 2;
  segs.forEach((s, i) => {
    ctx.fillStyle = s.color;
    ctx.fillText(s.text, x, cy);
    x += widths[i];
  });
}

/**
 * Render the day's result as a shareable PNG. Rejects if the canvas or the
 * artwork is unavailable — callers fall back to the text-only share path.
 */
/**
 * Daily #100: the holographic "DAY 100" sticker from the Home logo, drawn in
 * place of the orange #N badge. Same build as the CSS sticker: tilted, foil
 * face with a white sheen, bottom-right edge folded back (fold line u+v = 0.6D
 * in centred coords; the flap is the cut cap mirrored across it). Words are
 * solid warm black: DAY in Geist caps, 100 in the display face.
 */
function drawDay100Sticker(ctx: CanvasRenderingContext2D, cx: number, cy: number, d: number) {
  const r = d / 2;
  const k = 0.6 * d; // fold line: u + v = k
  const foilStops = ["#FF9AD5", "#C6A4FF", "#8FD8FF", "#A8FFD8", "#FFE59A", "#FFB8A0", "#FF9AD5"];
  const halfPlane = () => {
    // Everything on the near side of the fold line (u + v < k), as a big polygon.
    ctx.beginPath();
    ctx.moveTo(-d * 2, -d * 2);
    ctx.lineTo(k + d * 2, -d * 2);
    ctx.lineTo(-d * 2, k + d * 2);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-9 * Math.PI) / 180);

  // --- face -------------------------------------------------------------
  ctx.save();
  halfPlane();
  ctx.clip();
  ctx.shadowColor = "rgba(35, 31, 32, 0.25)";
  ctx.shadowBlur = d * 0.06;
  ctx.shadowOffsetY = d * 0.025;
  let foil: CanvasGradient;
  if (typeof (ctx as CanvasRenderingContext2D & { createConicGradient?: unknown }).createConicGradient === "function") {
    foil = ctx.createConicGradient(-Math.PI / 2, 0, 0);
  } else {
    foil = ctx.createLinearGradient(-r, -r, r, r);
  }
  foilStops.forEach((c, i) => foil.addColorStop(i / (foilStops.length - 1), c));
  ctx.fillStyle = foil;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  const sheen = ctx.createRadialGradient(-r * 0.4, -r * 0.56, 0, -r * 0.4, -r * 0.56, r * 0.84);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.9)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
  ctx.lineWidth = d * 0.03;
  ctx.beginPath();
  ctx.arc(0, 0, r - ctx.lineWidth / 2, 0, Math.PI * 2);
  ctx.stroke();

  // words, nudged up-left away from the fold
  const ox = -d * 0.02;
  ctx.fillStyle = RAW.warmBlack;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 ${Math.round(d * 0.12)}px Geist, system-ui, sans-serif`;
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(d * 0.01)}px`;
  ctx.fillText("DAY", ox, -d * 0.14);
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-Math.round(d * 0.02)}px`;
  ctx.font = `${Math.round(d * 0.5)}px ${FONT_FAMILY}`;
  ctx.fillText("100", ox, d * 0.26);
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
  ctx.restore();

  // --- folded flap: the paper back, casting a little shadow onto the foil -
  ctx.save();
  halfPlane();
  ctx.clip();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.shadowColor = "rgba(35, 31, 32, 0.3)";
  ctx.shadowBlur = d * 0.04;
  ctx.shadowOffsetX = -d * 0.012;
  ctx.shadowOffsetY = -d * 0.012;
  const fx = k; // the sticker centre mirrored across u + v = k
  const paper = ctx.createLinearGradient(k / 2, k / 2, k / 2 - d * 0.15, k / 2 - d * 0.15);
  paper.addColorStop(0, "#EDE9F3");
  paper.addColorStop(0.3, "#FFFFFF");
  paper.addColorStop(1, "#DCD6E6");
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.arc(fx, fx, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Badge-day rounds: the three rounds in one khaki strip (label, peek pill,
 * marks), so the badge can be the hero without a second panel beside it.
 */
function drawRoundsStrip(
  ctx: CanvasRenderingContext2D,
  result: DailyResult,
  top: number,
  w: number,
  h: number,
  T: (typeof THEME)[ShareImageTheme]
) {
  const x0 = (SHARE_IMAGE_W - w) / 2;
  ctx.fillStyle = T.panel;
  roundRect(ctx, x0, top, w, h, 16);
  const cellW = w / DAILY_ROUNDS;
  const midY = top + h / 2;
  const MARK = 44;
  const MARK_GAP = 12;
  const events = result.roundEvents ?? [];
  for (let i = 0; i < DAILY_ROUNDS; i++) {
    const marks = (events[i] ?? []).slice(-2);
    const peek = result.peekUsed && result.peekRound === i + 1;
    ctx.font = `56px ${FONT_FAMILY}`;
    const label = `R${i + 1}`;
    const labelW = ctx.measureText(label).width;
    const PILL_W = 56;
    const marksW = marks.length * MARK + Math.max(0, marks.length - 1) * MARK_GAP;
    const groupW = labelW + 18 + (peek ? PILL_W + 12 : 0) + marksW;
    let x = x0 + i * cellW + (cellW - groupW) / 2;
    ctx.fillStyle = T.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, midY - 2);
    x += labelW + 18;
    if (peek) {
      // The eyes, like the results screen's peek marker.
      ctx.font = `44px ${EMOJI_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("👀", x + PILL_W / 2, midY + 2);
      x += PILL_W + 12;
    }
    for (const ev of marks) {
      ctx.fillStyle = ev === "SOLVE" ? RAW.blue : RAW.red;
      ctx.beginPath();
      ctx.arc(x + MARK / 2, midY, MARK / 2, 0, Math.PI * 2);
      ctx.fill();
      x += MARK + MARK_GAP;
    }
    if (i > 0) {
      ctx.strokeStyle = T.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0 + i * cellW, top + 24);
      ctx.lineTo(x0 + i * cellW, top + h - 24);
      ctx.stroke();
    }
  }
}

export async function renderDailyShareImage(
  result: DailyResult,
  streak?: number | null,
  theme: ShareImageTheme = "light",
  /** A badge earned today: drawn beside the rounds when its art loads. */
  badge: string | null = null
): Promise<Blob> {
  const T = THEME[theme];
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_IMAGE_W;
  canvas.height = SHARE_IMAGE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* fonts API flaked — draw with whatever is loaded */
    }
  }

  const [lockup, pattern, badgeImg] = await Promise.all([
    loadImage(T.lockup),
    loadImage(T.pattern),
    badge ? loadBadgeImage(badge) : Promise.resolve(null),
  ]);

  ctx.fillStyle = T.surface;
  ctx.fillRect(0, 0, SHARE_IMAGE_W, SHARE_IMAGE_H);

  // --- Vertical rhythm: space-between between the stacked blocks -----------
  // A badge day is its own composition: a smaller header, the badge as the
  // hero with its name, and the rounds folded into one strip under it.
  const HS = badgeImg ? 0.66 : 1;
  const HEADER_H = 331.4 * HS;
  const PANEL_W = 484;
  const PANEL_H = 446;
  const SCORE_H = 50;
  const HERO_D = 380;
  const NAME_H = 120;
  const STRIP_W = 840;
  const STRIP_H = 108;
  const blocks = badgeImg
    ? [RULE_H, HEADER_H, HERO_D, NAME_H, STRIP_H, SCORE_H, RULE_H]
    : [RULE_H, HEADER_H, PANEL_H, SCORE_H, RULE_H];
  const free = SHARE_IMAGE_H - PAD * 2 - blocks.reduce((a, b) => a + b, 0);
  const gap = free / (blocks.length - 1);

  let y = PAD;
  const advance = (h: number) => {
    const top = y;
    y += h + gap;
    return top;
  };

  // --- 1. Top shape rule ----------------------------------------------------
  ctx.drawImage(pattern, PAD, advance(RULE_H), RULE_W, RULE_H);

  // --- 2. Header: the Daily lockup + puzzle-number badge --------------------
  const headerTop = advance(HEADER_H);
  const LOCKUP_W = 394.22 * HS;
  const BADGE_D = 204.56 * HS;
  const HEADER_GAP = 25.1 * HS;
  const rowW = LOCKUP_W + HEADER_GAP + BADGE_D;
  const rowX = (SHARE_IMAGE_W - rowW) / 2;

  // The Spook logo is squarer than the lockup slot: full slot height, width
  // from its own aspect ratio, centred inside the slot — never stretched.
  const lockupW = SPOOK_AT_LOAD
    ? (HEADER_H * SPOOK_LOGO_W) / SPOOK_LOGO_H
    : LOCKUP_W;
  ctx.drawImage(
    lockup,
    rowX + (LOCKUP_W - lockupW) / 2,
    headerTop,
    lockupW,
    HEADER_H
  );

  const badgeCx = rowX + LOCKUP_W + HEADER_GAP + BADGE_D / 2;
  const badgeCy = headerTop + HEADER_H / 2;
  if (result.puzzleNumber === DAILY_100_NUMBER) {
    drawDay100Sticker(ctx, badgeCx, badgeCy, BADGE_D);
  } else {
  ctx.save();
  ctx.translate(badgeCx, badgeCy);
  ctx.rotate((15.06 * Math.PI) / 180);
  ctx.fillStyle = RAW.orange;
  ctx.beginPath();
  ctx.arc(0, 0, BADGE_D / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = RAW.warmBlack;
  ctx.font = `${Math.round(100 * HS)}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`#${result.puzzleNumber}`, 0, 0);
  ctx.restore();
  }

  // Archive replay: an ink "ARCHIVE" ribbon across the foot of the number
  // badge, so a replay never passes for that day's real score.
  if (result.archive) {
    const label = tr("Archive").toUpperCase();
    ctx.save();
    ctx.translate(badgeCx, badgeCy + BADGE_D * 0.42);
    ctx.rotate((-4 * Math.PI) / 180);
    ctx.font = `${Math.round(38 * HS)}px ${FONT_FAMILY}`;
    const w = ctx.measureText(label).width + 44 * HS;
    const h = 58 * HS;
    ctx.fillStyle = T.ink;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 8 * HS);
    ctx.fill();
    ctx.fillStyle = T.surface;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 2 * HS);
    ctx.restore();
  }


  // --- 3. Rounds (or, on a badge day, the badge + a rounds strip) ----------
  if (badgeImg && badge) {
    const heroTop = advance(HERO_D);
    ctx.save();
    ctx.translate(SHARE_IMAGE_W / 2, heroTop + HERO_D / 2);
    ctx.rotate((-6 * Math.PI) / 180);
    ctx.shadowColor = "rgba(35, 31, 32, 0.28)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 14;
    ctx.drawImage(badgeImg, -HERO_D / 2, -HERO_D / 2, HERO_D, HERO_D);
    ctx.restore();

    const nameTop = advance(NAME_H);
    ctx.fillStyle = T.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 30px Geist, system-ui, sans-serif`;
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "4px";
    ctx.fillText(tr("New Badge!").toUpperCase(), SHARE_IMAGE_W / 2, nameTop + 18);
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
    let size = 76;
    const name = badgeName(badge);
    for (; size > 44; size -= 4) {
      ctx.font = `${size}px ${FONT_FAMILY}`;
      if (ctx.measureText(name).width <= SHARE_IMAGE_W - PAD * 2) break;
    }
    ctx.fillText(name, SHARE_IMAGE_W / 2, nameTop + 18 + 30 + size / 2);

    drawRoundsStrip(ctx, result, advance(STRIP_H), STRIP_W, STRIP_H, T);
  } else {
    const panelTop = advance(PANEL_H);
    const panelX = (SHARE_IMAGE_W - PANEL_W) / 2;
    ctx.fillStyle = T.panel;
    roundRect(ctx, panelX, panelTop, PANEL_W, PANEL_H, 16);

    const P_PAD = 48;
    const ROW_W = PANEL_W - P_PAD * 2; // 388
    const ROW_H = 96;
    const ROW_GAP = 31;
    const rowsX = panelX + P_PAD;

    const events = result.roundEvents ?? [];

    for (let i = 0; i < DAILY_ROUNDS; i++) {
      const rowY = panelTop + P_PAD + i * (ROW_H + ROW_GAP);
      const midY = rowY + ROW_H / 2;

      // Label.
      ctx.fillStyle = T.ink;
      ctx.font = `72px ${FONT_FAMILY}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`R${i + 1}`, rowsX, midY - 4);

      // Marks: two slots, flush right — unused slots sit on the left.
      const MARK = 64;
      const MARK_GAP = 20;
      const groupW = MARK * 2 + MARK_GAP; // 148
      const groupX = rowsX + ROW_W - groupW;
      const roundEvents = events[i] ?? [];
      const slots: (string | undefined)[] = [undefined, undefined];
      for (let k = 0; k < roundEvents.length && k < 2; k++) {
        // right-align: last event lands in the right slot
        slots[2 - Math.min(roundEvents.length, 2) + k] = roundEvents[k];
      }
      for (let s = 0; s < 2; s++) {
        const ev = slots[s];
        if (!ev) continue;
        ctx.fillStyle = ev === "SOLVE" ? RAW.blue : RAW.red;
        ctx.beginPath();
        ctx.arc(
          groupX + s * (MARK + MARK_GAP) + MARK / 2,
          midY,
          MARK / 2,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Peek marker: the eyes, like the results screen, between label and marks.
      if (result.peekUsed && result.peekRound === i + 1) {
        ctx.font = `56px ${EMOJI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("👀", groupX - 24 - 36, midY + 2);
      }

      // Bottom border.
      ctx.strokeStyle = T.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rowsX, rowY + ROW_H);
      ctx.lineTo(rowsX + ROW_W, rowY + ROW_H);
      ctx.stroke();
    }
  }

  // --- 4. Score line --------------------------------------------------------
  const scoreTop = advance(SCORE_H);
  // A streak badge already says the streak; don't say it twice.
  const lineStreak = badgeImg && badge && isStreakBadge(badge) ? null : streak;
  drawScoreLine(ctx, result, lineStreak, scoreTop + SCORE_H / 2, T.ink);

  // --- 5. Bottom shape rule -------------------------------------------------
  ctx.drawImage(pattern, PAD, advance(RULE_H), RULE_W, RULE_H);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("canvas toBlob failed"));
    }, "image/png");
  });
}
