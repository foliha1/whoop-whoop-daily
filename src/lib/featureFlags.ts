// ============================================================================
// Feature flags. Flip a value here — one line — to change behaviour.
// ============================================================================

/**
 * Optional sign-in by email code. Off until the sender domain delivers codes.
 * Off: the results email box is a plain daily-reminder signup, and the account
 * items in Settings and the lobby "Restore your streak" link are hidden.
 */
export const SIGN_IN_ENABLED = true;

/**
 * Daily study levels: the Relaxed 15s / Focused 10s / Intense 5s picker on the
 * Daily start screen (same mood rows as Solo's FELIX picker), the level line on the results screen, and the level in
 * the share image and share text.
 * Off: the start screen shows the welcome line again, every run studies for
 * 10s (Look), and no level is shown to players. The level is still saved with
 * each result and event, so switching this back on needs no other change.
 */
export const STUDY_LEVELS_ENABLED = true;

/**
 * Together on the table server (PartyKit plan, step 5).
 * "off":      every table runs on the host's phone, as before.
 * "admins":   tables HOSTED by a signed-in admin run on the table server.
 * "everyone": every table runs on the table server.
 * The host decides for the whole table; other phones follow the host.
 */
export const TABLE_SERVER_MODE: "off" | "admins" | "everyone" = "everyone";

/**
 * Public leaderboards (/leaderboard): Today for the Daily and This week for
 * Whoop Points. Off: the page, the Home chip and the results link are hidden.
 */
export const LEADERBOARDS_ENABLED = true;
