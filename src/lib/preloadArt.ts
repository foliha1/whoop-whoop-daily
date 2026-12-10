import { ALL_CARDS, CARD_BACK_PATH } from "@/cardData";
import { MATCH_ART_SRC } from "@/components/MatchDie";
import { SPOOK_AT_LOAD, skinArt } from "@/lib/skin";
import spookCardBack from "@/assets/spook/card-back.svg?url";

const preloaded = new Map<string, Promise<void>>();
// The decoded images themselves. Holding a reference keeps each one in the
// page's list of available images, so when a card's face <img> switches to
// it mid-flip the browser paints it in the same frame. Without this the
// browser was free to drop the decoded art, and a flip then re-fetched and
// re-decoded the face: the card turned over still showing its back (the
// old picture stays up until the new one is ready) and the face popped in
// late, which read as a stutter or a card that "did not flip".
const kept: HTMLImageElement[] = [];

function preloadImage(src: string): Promise<void> {
  const existing = preloaded.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = "async";
    kept.push(img);
    img.onload = () => {
      if (typeof img.decode === "function") void img.decode().catch(() => undefined).then(() => resolve());
      else resolve();
    };
    img.onerror = () => resolve();
    img.src = src;
  });
  preloaded.set(src, promise);
  return promise;
}

const preload = (sources: readonly string[]) => Promise.all(sources.map((src) => preloadImage(skinArt(src)))).then(() => undefined);

/** Small shared art needed by the first game transition. */
export function preloadEssentialGameArt(): Promise<void> {
  return preload([CARD_BACK_PATH, ...(SPOOK_AT_LOAD ? [spookCardBack] : []), ...Object.values(MATCH_ART_SRC)]);
}

/** Today's fixed Daily board, decoded before its reveal begins. */
export function preloadDailyBoardArt(sources: readonly string[]): Promise<void> {
  return preload(sources);
}

/**
 * Preload every card face, the card back, and all die faces once per session.
 * Keeps the image elements alive so the browser cannot evict the decoded SVG
 * art; this prevents the first flip / die reveal from flickering.
 */
export function preloadGameArt(): void {
  void preload([
    CARD_BACK_PATH,
    ...(SPOOK_AT_LOAD ? [spookCardBack] : []),
    ...Object.values(MATCH_ART_SRC),
    ...ALL_CARDS.map((c) => c.svgPath),
  ]);
}
