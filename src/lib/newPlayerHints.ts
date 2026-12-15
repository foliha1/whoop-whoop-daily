// ============================================================================
// Ghost hints for new players (Felix, 15 Dec 2026, from the xando.space study:
// show, don't tell; a ghost shows a move you could make and never makes it).
//
// - Who: players with fewer than NEW_PLAYER_GAMES finished Solo/Together games
//   on this device (the same local match history as Your Stats).
// - When: only when they stall on their own turn. A ghost replaces the old
//   "Your turn to roll!" / "Tap a card to flip!" pill for them; everyone else
//   keeps the pill.
// - Each kind retires once the player has done that move HINT_RETIRE_AFTER
//   times on their own, before any hint showed.
// - Matches: only in a new player's FIRST Solo game, never Together, so no
//   one gets an edge over a real person (Felix's pick, 15 Dec 2026). The two
//   cards they have already seen that fit the rule shimmer softly.
// - Never in the Daily (this lives in the Solo/Together game view only).
// ?hints=new on the URL shows them as for a brand new player (for checks).
// ============================================================================

import { localMatchHistory } from "@/lib/playerStats";

export const NEW_PLAYER_GAMES = 3;
export const HINT_RETIRE_AFTER = 2;
/** New players: how long a stall lasts before a ghost shows. */
export const GHOST_HINT_MS = 4000;
/** First Solo game: how long a known match sits unclaimed before it shimmers. */
export const MATCH_HINT_MS = 3000;
/** One shimmer pass on the matching pair every this often. */
export const MATCH_SHIMMER_EVERY_MS = 2200;

export type GhostKind = "roll" | "flip";

const DID_KEY = "ww-hints-did-v1";

const forcedNew = (): boolean => {
  try { return new URLSearchParams(window.location.search).get("hints") === "new"; } catch { return false; }
};

export interface HintProfile {
  /** Ghosts replace the idle pill. */
  newPlayer: boolean;
  /** Matches may shimmer (Solo only, first Solo game only). */
  firstSolo: boolean;
}

export function hintProfile(soloMode: boolean): HintProfile {
  if (forcedNew()) return { newPlayer: true, firstSolo: soloMode };
  try {
    const games = localMatchHistory().games;
    return {
      newPlayer: games.length < NEW_PLAYER_GAMES,
      firstSolo: soloMode && !games.some((g) => g.mode === "solo"),
    };
  } catch {
    return { newPlayer: false, firstSolo: false };
  }
}

function readDid(): Record<GhostKind, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(DID_KEY) ?? "{}") as Partial<Record<GhostKind, number>>;
    return { roll: Number(raw.roll) || 0, flip: Number(raw.flip) || 0 };
  } catch {
    return { roll: 0, flip: 0 };
  }
}

/** True once the player has made this move on their own often enough. */
export function ghostRetired(kind: GhostKind): boolean {
  if (forcedNew()) return false;
  return readDid()[kind] >= HINT_RETIRE_AFTER;
}

/** The player made this move before any hint showed. */
export function noteDidOnOwn(kind: GhostKind): void {
  try {
    const did = readDid();
    did[kind] += 1;
    localStorage.setItem(DID_KEY, JSON.stringify(did));
  } catch { /* storage off: hints simply never retire early */ }
}

/**
 * The first pair of cards the player has seen face up that fits the rule and
 * that they can still call. `known` maps board slot to the face last seen
 * there; slots that were refilled since must already be dropped from it.
 */
export function knownMatch<C>(
  known: ReadonlyMap<number, C>,
  fits: (a: C, b: C) => boolean,
  skip: (idx: number) => boolean,
): [number, number] | null {
  const idx = [...known.keys()].filter((i) => !skip(i)).sort((a, b) => a - b);
  for (let x = 0; x < idx.length; x++) {
    for (let y = x + 1; y < idx.length; y++) {
      if (fits(known.get(idx[x]) as C, known.get(idx[y]) as C)) return [idx[x], idx[y]];
    }
  }
  return null;
}
