import { describe, it, expect, beforeEach } from "vitest";
import {
  BOT_LEVELS,
  CORRUPT_CHANCE,
  CONFIDENCE_THRESHOLD,
  DECAY_RATE,
  REACTION_MAX_MS,
  REACTION_MIN_MS,
  createBrain,
  decay,
  observe,
  pickReactionDelay,
} from "@/lib/whoopBrain";
import { DEFAULT_SOLO_LEVEL, SOLO_LEVEL_KEY, getSoloLevel, setSoloLevel } from "@/lib/soloLevel";
import { createDeck } from "@/cardData";

describe("Solo difficulty levels", () => {
  it("normal is exactly the tuning FELIX shipped with", () => {
    expect(BOT_LEVELS.normal).toEqual({
      decayRate: DECAY_RATE,
      corruptChance: CORRUPT_CHANCE,
      threshold: CONFIDENCE_THRESHOLD,
      reactionMinMs: REACTION_MIN_MS,
      reactionMaxMs: REACTION_MAX_MS,
    });
  });

  it("easy is slower, more forgetful and more error-prone than hard", () => {
    const { easy, normal, hard } = BOT_LEVELS;
    expect(easy.reactionMinMs).toBeGreaterThan(normal.reactionMinMs);
    expect(hard.reactionMaxMs).toBeLessThan(normal.reactionMaxMs);
    expect(easy.decayRate).toBeLessThan(normal.decayRate);
    expect(hard.decayRate).toBeGreaterThan(normal.decayRate);
    expect(easy.corruptChance).toBeGreaterThan(normal.corruptChance);
    expect(hard.corruptChance).toBeLessThan(normal.corruptChance);
  });

  it("reaction delay stays inside the level's band", () => {
    for (const t of Object.values(BOT_LEVELS)) {
      expect(pickReactionDelay(() => 0, t)).toBe(t.reactionMinMs);
      expect(pickReactionDelay(() => 0.999999, t)).toBeCloseTo(t.reactionMaxMs, 0);
    }
  });

  it("decay and corruption follow the level", () => {
    const card = createDeck()[0];
    const kept = observe(createBrain(), 0, card, () => 0.99, BOT_LEVELS.hard);
    expect(kept.entries.get(0)?.card.id).toBe(card.id);
    // rng 0.2 is under easy's corrupt chance but over hard's.
    const easySeen = observe(createBrain(), 0, card, () => 0.2, BOT_LEVELS.easy);
    expect(easySeen.entries.get(0)?.card.id).not.toBe(card.id);
    expect(decay(kept, BOT_LEVELS.easy).entries.get(0)?.confidence).toBeCloseTo(BOT_LEVELS.easy.decayRate);
  });
});

describe("Solo level storage", () => {
  beforeEach(() => localStorage.clear());
  it("defaults to normal and remembers the choice", () => {
    expect(getSoloLevel()).toBe(DEFAULT_SOLO_LEVEL);
    setSoloLevel("hard");
    expect(getSoloLevel()).toBe("hard");
  });
  it("ignores junk in storage", () => {
    localStorage.setItem(SOLO_LEVEL_KEY, "impossible");
    expect(getSoloLevel()).toBe("normal");
  });
});
