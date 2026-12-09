import { COLORS, RAW } from "@/lib/tokens";
import type { PublicState } from "@/lib/publicState";
import type { TransientEvent } from "@/lib/multiplayer";
import { INK, SURFACE, PANEL, MUTED, RED, BLUE, ORANGE, GREEN } from "@/lib/togetherViewConstants";
import { tr } from "@/lib/i18n";

export type ChipKind =
  | "WHOOP"
  | "GREAT_MATCH"
  | "ROLLING"
  | "FLIPPING"
  | "PENALTY"
  | "GONE"
  | "DISCONNECTED"
  | "IDLE"
  | "EMPTY";

export interface ChipStyle {
  bg: string; border: string; nameBg: string; nameBorder: string;
  name: string; badgeBg: string; badgeText: string;
  label: string; labelText: string | null; italic: boolean;
}

export const CHIP: Record<ChipKind, ChipStyle> = {
  // Fixed brand fills always get a fixed foreground (Rule 1): red and blue
  // use onRed/onBlue, orange and green carry RAW.warmBlack — never themed
  // surface/ink, which flips in night mode. Spook purple supports large text at 3:1.
  IDLE:         { bg: PANEL,  border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: INK,     labelText: null,           italic: false },
  ROLLING:      { bg: ORANGE, border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: RAW.warmBlack, labelText: tr("ROLLING"),      italic: false },
  WHOOP:        { bg: RED,    border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: COLORS.onRed,     labelText: "WHOOP!", italic: true  },
  FLIPPING:     { bg: BLUE,   border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: COLORS.onBlue,     labelText: tr("FLIPPING"),     italic: false },
  GREAT_MATCH:  { bg: GREEN,  border: INK,   nameBg: SURFACE, nameBorder: INK,   name: INK,   badgeBg: INK,   badgeText: SURFACE, label: RAW.warmBlack, labelText: tr("GREAT MATCH!"), italic: true  },
  // Round-scoped wrong-claim lockout (v6.4).
  // Red-on-themed-surface text fails contrast (red on panel/surface drops
  // below 4.5:1, worst in night mode), so the name/label use theme ink and
  // the red survives as the border and badge cue — same pattern as the
  // destructive button correction.
  PENALTY:      { bg: RED,    border: RED,   nameBg: PANEL,   nameBorder: RED,   name: INK,   badgeBg: RED,   badgeText: COLORS.onRed, label: COLORS.onRed,  labelText: tr("PENALTY"),      italic: false },
  // GONE — heartbeat stale, seat presumed lost. Harsher than DISCONNECTED.
  GONE:         { bg: PANEL,  border: RED,   nameBg: SURFACE, nameBorder: RED,   name: INK,   badgeBg: RED,   badgeText: COLORS.onRed, label: INK,     labelText: tr("GONE"),         italic: false },
  // DISCONNECTED — self-reported backgrounded tab; gentler, takes precedence
  // over GONE so a reversible absence never reads as the harsher state.
  DISCONNECTED: { bg: MUTED,  border: MUTED, nameBg: PANEL,   nameBorder: MUTED, name: MUTED, badgeBg: MUTED, badgeText: PANEL,   label: PANEL,   labelText: tr("DISCONNECTED"), italic: false },
  EMPTY:        { bg: PANEL,  border: MUTED, nameBg: PANEL,   nameBorder: MUTED, name: MUTED, badgeBg: MUTED, badgeText: PANEL,   label: MUTED,   labelText: null,           italic: false },
};

export interface DerivedChip { kind: ChipKind; name: string; score: number | null; seat: number; }

// One chip per seat, in seat order, including the human seat (rendered as
// "YOU"). Seats the host reserved but nobody joined render as EMPTY.
export function deriveChips(
  s: PublicState,
  mySeat: number | null,
  events: TransientEvent[],
  penaltySeat: number | null,
): DerivedChip[] {
  const great = new Set<number>();
  for (const e of events) if (e.kind === "GREAT_MATCH") great.add(e.seat);

  const out: DerivedChip[] = [];
  for (let seat = 0; seat < s.seatCount; seat++) {
    const entry = s.seatMap.find((e) => e.seat === seat);
    if (!entry) {
      out.push({ kind: "EMPTY", name: "---", score: 0, seat });
      continue;

    }
    let kind: ChipKind = "IDLE";
    if (s.awaySeats?.includes(seat)) kind = "DISCONNECTED";
    else if (s.disconnectedSeats.includes(seat)) kind = "GONE";
    else if (s.claimBy === seat) kind = "WHOOP";
    else if (great.has(seat)) kind = "GREAT_MATCH";
    else if (penaltySeat === seat) kind = "PENALTY";
    else if ((s.phase === "AWAITING_ROLL" && s.roller === seat) || (s.rolling && s.roller === seat)) kind = "ROLLING";
    else if (s.phase === "FLIPPING" && s.flipper === seat) kind = "FLIPPING";
    out.push({
      kind,
      name: seat === mySeat ? tr("YOU") : entry.display_name,
      score: s.scores[seat] ?? 0,
      seat,
    });

  }
  return out;
}
