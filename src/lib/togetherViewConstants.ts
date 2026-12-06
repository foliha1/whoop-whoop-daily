import { motion } from "motion/react";
import { COLORS, RAW } from "@/lib/tokens";

export const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};


// -------- Figma-transcribed constants --------
export const INK = COLORS.ink;               // #231F20
export const SURFACE = COLORS.surface;       // #F8F2E9
export const PANEL = COLORS.panel;           // #D0C3AF
export const IDLE_HINT_MS = 6000;           // ON-only idle nudge delay
export const MUTED = COLORS.inkMuted;        // #544C4A
export const RED = COLORS.red;               // #D72229
export const BLUE = COLORS.blue;             // #0072B2
export const ORANGE = COLORS.orange;         // #E79024
export const GREEN = COLORS.success;         // #59CD90

export const SEAT_COLORS = [RED, BLUE, ORANGE, RAW.seat4, RAW.seat5, RAW.seat6];

export const R_CARD = 6.33043;

export const R_BOX = 4;
export const R_STRIP = 6.33043;
export const BORDER_HEAVY = `2px solid ${INK}`;
export const CARD_SHADOW = "0px 4px 4px rgba(0,0,0,0.25)";
