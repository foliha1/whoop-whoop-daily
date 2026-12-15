import { afterEach, describe, expect, it } from "vitest";
import { ghostRetired, hintProfile, knownMatch, noteDidOnOwn, HINT_RETIRE_AFTER, NEW_PLAYER_GAMES } from "@/lib/newPlayerHints";
import { rememberMatch } from "@/lib/playerStats";

afterEach(() => localStorage.clear());

describe("ghost hints for new players", () => {
  it("treats a fresh device as new, with the first Solo game open for match hints", () => {
    expect(hintProfile(true)).toEqual({ newPlayer: true, firstSolo: true });
    expect(hintProfile(false)).toEqual({ newPlayer: true, firstSolo: false });
  });

  it("stops after a few finished games, and match hints after the first Solo game", () => {
    rememberMatch({ id: "a", mode: "solo", won: false, correct: 1, wrong: 0, victoryMs: null });
    expect(hintProfile(true)).toEqual({ newPlayer: true, firstSolo: false });
    for (let i = 1; i < NEW_PLAYER_GAMES; i++) {
      rememberMatch({ id: `t${i}`, mode: "together", won: false, correct: 1, wrong: 0, victoryMs: null });
    }
    expect(hintProfile(true).newPlayer).toBe(false);
  });

  it("retires a ghost once the move was made on the player's own", () => {
    for (let i = 0; i < HINT_RETIRE_AFTER; i++) {
      expect(ghostRetired("flip")).toBe(false);
      noteDidOnOwn("flip");
    }
    expect(ghostRetired("flip")).toBe(true);
    expect(ghostRetired("roll")).toBe(false);
  });

  it("finds a pair the player has seen that fits, skipping cards they cannot call", () => {
    const known = new Map([[0, "red"], [3, "blue"], [5, "red"], [7, "blue"]]);
    const same = (a: string, b: string) => a === b;
    expect(knownMatch(known, same, () => false)).toEqual([0, 5]);
    expect(knownMatch(known, same, (i) => i === 0)).toEqual([3, 7]);
    expect(knownMatch(known, same, (i) => i === 0 || i === 7)).toBeNull();
  });
});
