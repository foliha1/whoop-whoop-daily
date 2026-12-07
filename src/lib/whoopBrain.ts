import { cardArt } from "@/lib/assetUrls";
// ============================================================================
// whoopBrain — pure, fallible memory model for the solo opponent WHOOP.
//
// Pure functions only. No React, no timers, no side effects. Every function
// takes an explicit rng so tests can stub randomness.
// ============================================================================

import {
  Card,
  Shape,
  Number as CardNumber,
  ColorName,
  SHAPES,
  NUMBERS,
  COLOR_NAMES,
} from "@/cardData";
import { cardsMatchRule } from "@/lib/gameEngine";

// Difficulty constants — tuned as a set, and only after the correctness bug in
// the solo claim scheduler was fixed (WHOOP's reaction timer used to be
// destroyed by the next card flip, so measured claim attempts were ~0.06 per
// game and it won 0% of 500 headless games). With the scheduler fixed, the
// reaction band is the dominant knob: measured over 500 headless games against
// a competent probe (5-position memory, 85% call accuracy, ~1.1s reaction),
// 1500-3400ms won 1.8% of games, 1100-2400ms won 3.0%, 800-1800ms won 4.5% and
// 600-1400ms won 33.6% while calling in 97.8% of games. 600-1400 puts WHOOP on
// roughly human reaction footing without perfect memory. CORRUPT_CHANCE stays
// at 0.15 so WHOOP still calls wrong in front of the player — measured 0.63
// mistaken calls per game, at least one in 44.6% of games.
export const DECAY_RATE = 0.97;
export const CORRUPT_CHANCE = 0.15;
export const CONFIDENCE_THRESHOLD = 0.55;
export const REACTION_MIN_MS = 600;
/** Minimum grace AFTER the roll animation finishes, so a person can read the die. */
export const POST_ROLL_BUFFER_MS = 1800;
export const REACTION_MAX_MS = 1400;

/**
 * Solo difficulty. "normal" is exactly the tuning above (the FELIX players
 * have met so far). Easy and Hard move every knob together so the levels feel
 * different in kind, not just speed: Easy reacts slowly, forgets fast and
 * misremembers often; Hard reacts at quick-human speed and rarely slips.
 * Measured with scripts/soloSim.ts (1,000 games each, LEVEL=easy|normal|hard),
 * FELIX's win rate against two probes:
 *   competent (5-position memory, 85% accurate)  easy 0.6%   normal 32%  hard 68%
 *   casual    (3-position memory, 70% accurate)  easy 29%    normal 81%  hard 94%
 * Easy also calls wrong about twice as often as Normal against a casual player
 * (1.45 vs 0.75 mistaken calls a game), so FELIX visibly slips up.
 */
export type BotLevel = "easy" | "normal" | "hard";
export const BOT_LEVEL_ORDER: readonly BotLevel[] = ["easy", "normal", "hard"];

export interface BotTuning {
  decayRate: number;
  corruptChance: number;
  threshold: number;
  reactionMinMs: number;
  reactionMaxMs: number;
  /**
   * Optional "the pair is right there" reflex. When set, FELIX reads a card
   * the moment it turns face up (not only after it turns back down), and when
   * that face-up card completes a pair he reacts within this faster band,
   * even while the card is still showing. Levels without it keep the old
   * behaviour exactly.
   */
  snapMinMs?: number;
  snapMaxMs?: number;
}

export const BOT_LEVELS: Record<BotLevel, BotTuning> = {
  easy: { decayRate: 0.92, corruptChance: 0.3, threshold: 0.65, reactionMinMs: 1100, reactionMaxMs: 2400 },
  normal: {
    decayRate: DECAY_RATE,
    corruptChance: CORRUPT_CHANCE,
    threshold: CONFIDENCE_THRESHOLD,
    reactionMinMs: REACTION_MIN_MS,
    reactionMaxMs: REACTION_MAX_MS,
  },
  // Intense FELIX, made harder 7 Dec 2026 (Felix): sharper memory, fewer
  // mix-ups, quicker hands. soloSim (1000 games): wins ~81% vs the default
  // human probe (was ~69%) and ~76% vs a sharp one, HUMAN_MEMORY=7
  // HUMAN_ACCURACY=0.95 (was ~57%), so a strong player can still beat it.
  // Later 7 Dec (Felix): Intense was too slow when a pair is obvious. He used
  // to learn a flipped card only after it turned back down (2s), could not
  // call while it showed, then waited 500-1150ms more: ~3s for a pair sitting
  // face up, while a player can call mid-flip. Now he reads the card as it
  // turns and calls a face-up pair in 650-1100ms, even mid-flip. soloSim
  // (600 games, probe calls mid-flip, 0.7-1.6s reactions): wins ~85% vs the
  // default probe, ~76% vs a sharp one (HUMAN_MEMORY=7 HUMAN_ACCURACY=0.95).
  // Without the snap that same probe beat him 99.5% of the time. 300-650ms
  // won 100%, so the band is kept at quick-human speed on purpose.
  hard: {
    decayRate: 0.985,
    corruptChance: 0.07,
    threshold: 0.5,
    reactionMinMs: 500,
    reactionMaxMs: 1150,
    snapMinMs: 650,
    snapMaxMs: 1100,
  },
};

export function isBotLevel(v: unknown): v is BotLevel {
  return v === "easy" || v === "normal" || v === "hard";
}


export interface Memory {
  card: Card;
  confidence: number;
}

export interface Brain {
  entries: Map<number, Memory>;
}

export function createBrain(): Brain {
  return { entries: new Map() };
}

function pickDifferent<T>(pool: readonly T[], current: T, rng: () => number): T {
  const others = pool.filter((v) => v !== current);
  if (others.length === 0) return current;
  return others[Math.floor(rng() * others.length)];
}

/** Returns the same card with exactly one attribute swapped for a wrong value. */
export function corruptCard(card: Card, rng: () => number = Math.random): Card {
  const attrs = ["shape", "number", "color"] as const;
  const attr = attrs[Math.floor(rng() * attrs.length)];
  let shape: Shape = card.shape;
  let number: CardNumber = card.number;
  let color: ColorName = card.color;
  if (attr === "shape") shape = pickDifferent(SHAPES, card.shape, rng);
  else if (attr === "number") number = pickDifferent(NUMBERS, card.number, rng);
  else color = pickDifferent(COLOR_NAMES, card.color, rng);
  return {
    id: `${shape}-${number}-${color}`,
    shape,
    number,
    color,
    svgPath: cardArt(`${number}-${shape}-${color}`),
  };
}

/**
 * Store an observation for a position. Confidence resets to 1.
 * With CORRUPT_CHANCE probability the stored card has one attribute swapped
 * (fallible memory — WHOOP thinks it saw a red square, but it was blue).
 */
export function observe(
  brain: Brain,
  position: number,
  card: Card,
  rng: () => number = Math.random,
  tuning: BotTuning = BOT_LEVELS.normal,
): Brain {
  const stored = rng() < tuning.corruptChance ? corruptCard(card, rng) : card;
  const entries = new Map(brain.entries);
  entries.set(position, { card: stored, confidence: 1 });
  return { entries };
}

/** Drop a remembered position (used when the card at that slot changes). */
export function forget(brain: Brain, position: number): Brain {
  if (!brain.entries.has(position)) return brain;
  const entries = new Map(brain.entries);
  entries.delete(position);
  return { entries };
}

/** Multiply every stored confidence by DECAY_RATE. Called once per flip observed. */
export function decay(brain: Brain, tuning: BotTuning = BOT_LEVELS.normal): Brain {
  const entries = new Map<number, Memory>();
  for (const [k, v] of brain.entries) {
    entries.set(k, { card: v.card, confidence: v.confidence * tuning.decayRate });
  }
  return { entries };
}

/**
 * Find the best pair of remembered positions that match the active rule.
 * Both positions must have confidence > threshold. Returns null when no
 * pair passes the threshold — WHOOP stays quiet.
 */
export function findClaim(
  brain: Brain,
  rule: string[],
  excluded: Set<number> = new Set(),
  threshold: number = CONFIDENCE_THRESHOLD,
): { a: number; b: number; confidence: number } | null {
  const entries = Array.from(brain.entries.entries()).filter(
    ([i, m]) => !excluded.has(i) && m.confidence > threshold,
  );
  let best: { a: number; b: number; confidence: number } | null = null;
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [ia, ea] = entries[i];
      const [ib, eb] = entries[j];
      if (!cardsMatchRule(ea.card, eb.card, rule)) continue;
      const conf = ea.confidence + eb.confidence;
      if (!best || conf > best.confidence) {
        best = { a: ia, b: ib, confidence: conf };
      }
    }
  }
  return best;
}

/**
 * Choose WHOOP's next flip target: prefer never-seen positions, else the
 * remembered position with the lowest confidence.
 */
export function pickFlipTarget(
  brain: Brain,
  candidates: number[],
  rng: () => number = Math.random,
): number | null {
  if (candidates.length === 0) return null;
  const unseen = candidates.filter((i) => !brain.entries.has(i));
  if (unseen.length > 0) return unseen[Math.floor(rng() * unseen.length)];
  let best = candidates[0];
  let bestConf = Infinity;
  for (const i of candidates) {
    const m = brain.entries.get(i);
    const c = m ? m.confidence : 0;
    if (c < bestConf) {
      bestConf = c;
      best = i;
    }
  }
  return best;
}

/** Random reaction delay before WHOOP fires a claim. */
export function pickReactionDelay(
  rng: () => number = Math.random,
  tuning: BotTuning = BOT_LEVELS.normal,
): number {
  return tuning.reactionMinMs + rng() * (tuning.reactionMaxMs - tuning.reactionMinMs);
}

/** True when this level has the face-up "snap" reflex. */
export function hasSnap(tuning: BotTuning): boolean {
  return tuning.snapMinMs !== undefined && tuning.snapMaxMs !== undefined;
}

/** Reaction delay for a pair that includes the card currently face up. */
export function pickSnapDelay(rng: () => number = Math.random, tuning: BotTuning): number {
  if (!hasSnap(tuning)) return pickReactionDelay(rng, tuning);
  const lo = tuning.snapMinMs!;
  const hi = tuning.snapMaxMs!;
  return lo + rng() * (hi - lo);
}

/**
 * Remember a card that is face up right now. Nothing to misread while it is
 * showing, so it is stored exactly (no corruption); memory still decays.
 */
export function observeFaceUp(brain: Brain, position: number, card: Card): Brain {
  const entries = new Map(brain.entries);
  entries.set(position, { card, confidence: 1 });
  return { entries };
}

/**
 * The face-up card just turned back down: from now on FELIX holds it in
 * memory, so it can be misremembered (corruptChance), like any other card.
 * Confidence is kept, not reset.
 */
export function settleFaceDown(
  brain: Brain,
  position: number,
  rng: () => number = Math.random,
  tuning: BotTuning = BOT_LEVELS.normal,
): Brain {
  const m = brain.entries.get(position);
  if (!m || rng() >= tuning.corruptChance) return brain;
  const entries = new Map(brain.entries);
  entries.set(position, { card: corruptCard(m.card, rng), confidence: m.confidence });
  return { entries };
}
