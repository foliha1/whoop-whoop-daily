import { isBotLevel, type BotLevel } from "@/lib/whoopBrain";
import { tr } from "@/lib/i18n";

/** Where the player's chosen Solo difficulty is kept on this device. */
export const SOLO_LEVEL_KEY = "ww-solo-level";
export const DEFAULT_SOLO_LEVEL: BotLevel = "normal";

export function getSoloLevel(): BotLevel {
  try {
    const v = localStorage.getItem(SOLO_LEVEL_KEY);
    return isBotLevel(v) ? v : DEFAULT_SOLO_LEVEL;
  } catch {
    return DEFAULT_SOLO_LEVEL;
  }
}

export function setSoloLevel(level: BotLevel): void {
  try {
    localStorage.setItem(SOLO_LEVEL_KEY, level);
  } catch {
    // Private mode or storage full: the choice still applies to this game.
  }
}

/** Player-facing names: three moods of FELIX, the Solo opponent. */
export const SOLO_LEVEL_LABEL: Record<BotLevel, string> = {
  easy: tr("Relaxed FELIX"),
  normal: tr("Focused FELIX"),
  hard: tr("Intense FELIX"),
};
