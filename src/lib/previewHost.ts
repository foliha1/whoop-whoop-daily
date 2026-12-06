/**
 * Lovable editor previews and preview builds are test traffic, not players.
 * Usage tracking skips them so admin reports only count the public game.
 * The published lovable.app address (whoop-whoop.lovable.app) is public and
 * still counts; local development and tests are unaffected.
 */
export function isPreviewHost(hostname: string = typeof window === "undefined" ? "" : window.location.hostname): boolean {
  const h = hostname.toLowerCase();
  if (h === "whoop-whoop.lovable.app") return false;
  return h.endsWith(".lovable.app") || h.endsWith(".lovableproject.com") || h === "lovable.dev" || h.endsWith(".lovable.dev");
}

/**
 * Whether `?debug=1` may do anything on this host. Debug can show a future
 * Daily board (`?debug=1&day=1`), so it works only on Lovable previews and
 * local development, never on the public game (whoop-whoop.com,
 * whoop-whoop.lovable.app). Read the URL flag through `debugQueryOn`.
 */
export function debugAllowedHost(hostname: string = typeof window === "undefined" ? "" : window.location.hostname): boolean {
  const h = hostname.toLowerCase();
  if (h === "" || h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".localhost")) return true;
  return isPreviewHost(h);
}

/** True when `search` carries `debug=1` AND this host allows debug. */
export function debugQueryOn(
  search: string = typeof window === "undefined" ? "" : window.location.search,
  hostname?: string,
): boolean {
  return new URLSearchParams(search).get("debug") === "1" && debugAllowedHost(hostname);
}

/** Debug URL flag (?debug=1), previews and local development only. Read live so it cannot be stale. */
export function debugFlagOn(): boolean {
  try {
    return debugQueryOn(window.location.search, window.location.hostname);
  } catch {
    return false;
  }
}
