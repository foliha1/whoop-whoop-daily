import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, type RoomRow } from "@/lib/rooms";

/** The only grid the digital rules are calibrated for. */
export const FIXED_GRID = "3x3" as const;

export const ROOM_CAPACITY = 6;

export type PendingAction =
  | { kind: "create" }
  | { kind: "join-code"; code: string }
  | { kind: "join-link"; code: string };

export type View =
  | { kind: "idle"; error?: string }
  | { kind: "solo" }
  | { kind: "peeps-chooser" }
  /** Display name screen. The table-code field appears on the peeps path only. */
  | { kind: "name-prompt"; intent: "solo" | "peeps"; action?: "create" | "join"; via?: "link"; error?: string }
  | { kind: "host"; room: RoomRow }
  | { kind: "joiner"; room: RoomRow }
  | { kind: "full"; code: string }
  | { kind: "host-left" };

export const sanitizeCodeInput = (raw: string): string => {
  const upper = raw.toUpperCase();
  let out = "";
  for (const ch of upper) {
    if (ROOM_CODE_ALPHABET.includes(ch)) out += ch;
    if (out.length >= ROOM_CODE_LENGTH) break;
  }
  return out;
};
