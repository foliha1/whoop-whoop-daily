// Single source of truth for animation timings that BOTH CSS and JS need.
//
// The CSS rules in index.css read these through custom properties
// (`--ww-great-delay`, `--ww-deal-stagger`, `--ww-deal-move`) with the same
// literals as fallbacks; `applyAnimationTimingVars()` writes the authoritative
// values onto :root at startup so the two can never drift.

import { applyMotionVars } from "./motion";

/** Delay before the great-match ghost animation starts (`.ww-great*`). */
export const GREAT_MATCH_DELAY_MS = 300;
/** Per-card stagger of the deal-in animation (`--ww-deal-i * stagger`). */
export const DEAL_STAGGER_MS = 60;
/** Duration of the deal-in move (drop, touch down, small bounce, settle). */
export const DEAL_MOVE_MS = 900;

// ---- the die ---------------------------------------------------------------
/**
 * When the tumbling die LOOKS still, measured from the start of its tumble.
 * Both tumbles (Daily round intro, Together/Solo roll hero) run 800 ms on
 * cubic-bezier(0.16, 1, 0.3, 1), which front-loads the spin: a third of it in
 * the first 50 ms, 99% by 500 ms, and the last ~1% creeps on unseen to 800.
 * The landing pat plays here, not at 800, so it lands with what you see.
 */
export const DIE_SETTLE_MS = 500;

// ---- music between screens (Solo and Together) -----------------------------
// The story of a game; see MultiplayerGameView's music effect.
/** Curtain up: the lobby theme fades out over this. */
export const MUSIC_LOBBY_OUT_MS = 600;
/** The play loop starts once the opening deal has settled (8 x 60 + 900 ms)... */
export const MUSIC_PLAY_IN_MS = 1400;
/** ...and fades in over two bars. */
export const MUSIC_PLAY_FADE_MS = 2000;
/** Game over: the play loop fades out under the closing chord. */
export const MUSIC_PLAY_OUT_MS = 1000;
/** The results theme comes in as the closing chord opens out... */
export const MUSIC_RESULTS_IN_MS = 1400;
/** ...and fades in over this. */
export const MUSIC_RESULTS_FADE_MS = 1000;
/**
 * When a dealt card touches the table: 44.44% into the move, where
 * `ww-deal-move` reaches translateY(0). Card i touches down at
 * i * DEAL_STAGGER_MS + DEAL_LAND_MS, and that is when its click plays.
 */
export const DEAL_LAND_MS = Math.round(DEAL_MOVE_MS * 0.4444);

// ---- card treatments shared by the board and How to Play -------------------
// These mirror the values in index.css / GameCard so a sequence can be timed
// against them instead of re-guessing durations.
/** Card flip (`rotateY`) in GameCard and the ghost layer. */
export const CARD_FLIP_MS = 500;
/** Selection wash + ring one-shot (`.ww-select-*`). */
export const SELECT_ANIM_MS = 120;
/**
 * One full cycle of the board-wide breathing pulse during an active claim
 * (`.ww-select-pulse`): stroke width 0 → 2px → 0 and glow blur
 * 0 → 2.5px → 0, both reversing at the 50% midpoint with
 * cubic-bezier(0.5, 0, 0.5, 1) on both halves. The card scales 1 → 0.96 → 1
 * about its centre on the same element, so the glow never drifts.
 */
export const SELECT_PULSE_MS = 1000;
/** Wrong-claim shake + red wash + ring one-shot (`.ww-wrong*`). */
export const WRONG_ANIM_MS = 1000;
/** Programmatic press treatment (`.ww-press` / `.ww-press-on`). */
export const PRESS_ANIM_MS = 200;


// ---- daily-specific match sequence ----------------------------------------
// The daily needs two beats the multiplayer settle does not have: the pair is
// face down when it resolves, so it must flip up and then be held long enough
// to read before the shared ghost treatment plays.
/** Flip-up of the solved pair on the daily board (matches GameCard's flip). */
export const DAILY_MATCH_REVEAL_MS = 500;
/** Beat on the revealed pair before the success animation starts. */
export const DAILY_MATCH_HOLD_MS = 100;
/** Ghost treatment window — the same beat as SETTLE_MATCH_MS in useGameState. */
export const DAILY_MATCH_GREAT_MS = 1300;
/** Whole daily correct-match sequence: reveal → hold → ghost lift and fade. */
export const DAILY_MATCH_SETTLE_MS =
  DAILY_MATCH_REVEAL_MS + DAILY_MATCH_HOLD_MS + DAILY_MATCH_GREAT_MS;

/**
 * Whole wrong-claim sequence on a board whose pair is face down when the claim
 * resolves: reveal → hold → the shared `.ww-wrong*` shake / red wash / ring.
 * Multiplayer's SETTLE_WRONG_MS is exactly this.
 */
export const WRONG_SETTLE_TOTAL_MS =
  DAILY_MATCH_REVEAL_MS + DAILY_MATCH_HOLD_MS + WRONG_ANIM_MS;

/** Delay from a settle starting to the moment its treatment begins playing. */
export const SETTLE_REVEAL_HOLD_MS = DAILY_MATCH_REVEAL_MS + DAILY_MATCH_HOLD_MS;


/** Final beat after round 3: the remaining board is shown before the result. */
export const DAILY_FINAL_REVEAL_MS = 1500;

/**
 * Solo start: how long after Play! the cards start dealing in, while the
 * start card is still leaving (UI_EXIT_MS), so the two overlap and the board
 * is never empty in between.
 */
export const SOLO_DEAL_OVERLAP_MS = 30;

/** Cross-fade between daily screens (ready, gameplay, reveal, result). */
export const DAILY_SCREEN_FADE_MS = 250;

// ---- product UI motion ------------------------------------------------------
// Presentation-only timing shared by Daily, YOU, Groups, and Classic. Gameplay
// constants remain separate below because reducer windows must never depend on
// interface animation.
export const UI_ENTER_MS = 250;
export const UI_EXIT_MS = 150;
export const UI_REVISIT_MS = 200;
export const UI_SECTION_STAGGER_MS = 40;
export const UI_LIST_STAGGER_MS = 30;
/** Level rows (Daily + Solo start cards) rise in one after another, after the card's own fade. */
export const MOOD_ROW_ENTER_DELAY_MS = 120;
export const MOOD_ROW_STAGGER_MS = 70;
export const UI_LIST_STAGGER_LIMIT = 6;
export const UI_SMALL_ENTER_MS = 180;
export const UI_ENTER_DISTANCE_PX = 8;
export const UI_MODAL_START_SCALE = 0.96;
export const UI_SMALL_START_SCALE = 0.8;
export const UI_EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

// ---- editorial scroll reveal ------------------------------------------------
// Scroll-triggered section reveal used by the editorial pages (About). Slower
// and further-travelling than the in-app UI entry: a long read wants a settled,
// luxurious entrance, not the snappy beat the panels and modals use. The deep
// ease-out front-loads almost all of the motion, so each block arrives
// smoothly and glides to rest instead of stopping abruptly.
export const SCROLL_REVEAL_MS = 760;
export const SCROLL_REVEAL_DISTANCE_PX = 26;
export const SCROLL_REVEAL_STAGGER_MS = 90;
export const SCROLL_REVEAL_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Delay for an on-screen section of a scroll-revealed page. */
export const scrollEntryDelay = (index: number): number =>
  Math.max(0, index) * SCROLL_REVEAL_STAGGER_MS;

/** Delay for a section in a short, authored page sequence. */
export const sectionEntryDelay = (index: number): number =>
  Math.max(0, index) * UI_SECTION_STAGGER_MS;

/** Long lists stop accruing delay after the sixth row. */
export const listEntryDelay = (index: number): number =>
  Math.min(Math.max(0, index), UI_LIST_STAGGER_LIMIT - 1) * UI_LIST_STAGGER_MS;

export const motionDelayStyle = (
  delayMs: number,
  variable: "--ww-ui-delay" | "--ww-small-delay" | "--ww-scroll-reveal-delay" = "--ww-ui-delay",
): Record<string, string> => ({ [variable]: `${delayMs}ms` });

// ---- entry / ready screen reveal -------------------------------------------
// Shared by the Daily ready screen (`.daily-intro`) and the Classic entry
// screen, so the two products feel identical.
/** Rise + fade of a single entry element (`ww-ui-enter` in index.css). */
export const ENTRY_RISE_MS = UI_ENTER_MS;
/** Stagger delays, top to bottom, for the elements of an entry screen. */
export const ENTRY_STAGGER_DELAYS_MS = [0, 40, 80, 120] as const;
/** Ceiling on the font/asset gate before the screen shows regardless. */
export const ENTRY_ASSET_TIMEOUT_MS = 700;

/**
 * Longest the Play tap waits for today's board art before starting anyway.
 * The images are already requested by then, so the worst case is a card
 * finishing its decode a moment into the deal — never a stalled button.
 */
export const PLAY_ART_WAIT_CEILING_MS = 1500;

/** Longest a joiner's local "opening" tap treatment waits for the host's flip. */
export const JOINER_TAP_ACK_TIMEOUT_MS = 1000;

/**
 * On host resume, grants/intents that queued during suspension are collected
 * for this long, then applied in server-time order before overdue deadlines.
 */
export const RESUME_INBOX_FLUSH_MS = 150;



export function applyAnimationTimingVars(root: HTMLElement = document.documentElement): void {
  applyMotionVars(root);
  root.style.setProperty("--ww-great-delay", `${GREAT_MATCH_DELAY_MS}ms`);
  root.style.setProperty("--ww-deal-stagger", `${DEAL_STAGGER_MS}ms`);
  root.style.setProperty("--ww-deal-move", `${DEAL_MOVE_MS}ms`);
  root.style.setProperty("--ww-select-pulse", `${SELECT_PULSE_MS}ms`);
  root.style.setProperty("--ww-card-flip", `${CARD_FLIP_MS}ms`);
  root.style.setProperty("--ww-ui-enter", `${UI_ENTER_MS}ms`);
  root.style.setProperty("--ww-ui-exit", `${UI_EXIT_MS}ms`);
  root.style.setProperty("--ww-ui-revisit", `${UI_REVISIT_MS}ms`);
  root.style.setProperty("--ww-ui-section-stagger", `${UI_SECTION_STAGGER_MS}ms`);
  root.style.setProperty("--ww-ui-list-stagger", `${UI_LIST_STAGGER_MS}ms`);
  root.style.setProperty("--ww-ui-small-enter", `${UI_SMALL_ENTER_MS}ms`);
  root.style.setProperty("--ww-ui-distance", `${UI_ENTER_DISTANCE_PX}px`);
  root.style.setProperty("--ww-ui-modal-scale", String(UI_MODAL_START_SCALE));
  root.style.setProperty("--ww-ui-small-scale", String(UI_SMALL_START_SCALE));
  root.style.setProperty("--ww-ui-ease", UI_EASE);
  root.style.setProperty("--ww-scroll-reveal-ms", `${SCROLL_REVEAL_MS}ms`);
  root.style.setProperty("--ww-scroll-reveal-distance", `${SCROLL_REVEAL_DISTANCE_PX}px`);
  root.style.setProperty("--ww-scroll-reveal-stagger", `${SCROLL_REVEAL_STAGGER_MS}ms`);
  root.style.setProperty("--ww-scroll-reveal-ease", SCROLL_REVEAL_EASE);
}

// ---- rotation claim window --------------------------------------------------
/**
 * After the final flip of a rotation resolves with no correct claim, the board
 * settles and every seat gets this long to still call WHOOP! before the round
 * ends and the roll passes clockwise. Host-authoritative: the owner of the
 * reducer runs the single timer. A wrong claim inside the window does NOT
 * extend or restart it.
 */
export const ROTATION_CLAIM_WINDOW_MS = 2000;

// ---- abandoned claim expiry -------------------------------------------------
/**
 * A seat can win a claim window at the arbiter and then never select its two
 * cards — a disconnect, a crash, a dead tab, or a response that never arrived.
 * The host expires that claim after this long and returns the board to where it
 * was: no score change, no roll advance, no roller change, no penalty, and no
 * success sequence. Claiming reopens (claimBy goes back to null, which rotates
 * the claim window), so the round can still be won.
 */
export const CLAIM_ABANDON_MS = 9000;

// ---- arbiter retry ----------------------------------------------------------
/**
 * A transport failure is "unknown", never "lost". The claim_locks UNIQUE key
 * makes the insert idempotent per (room, game, window), so retrying the exact
 * same window and seat is safe: if the row already exists and belongs to this
 * seat, this player won. Total attempts = 1 + retries, spaced by the delay,
 * i.e. up to ~1.1s of retrying before the client gives up and waits for the
 * host's state instead.
 */
export const CLAIM_LOCK_RETRIES = 2;
export const CLAIM_LOCK_RETRY_DELAY_MS = 400;

// ---- Classic result headline chase ------------------------------------------
/**
 * One full pass of the brand-colour chase through the letters of "Great Game!".
 * Deliberately slow: the headline must stay comfortably readable, so this is a
 * gentle travel, not a strobe. Each letter runs the same cycle with a negative
 * delay of `HEADLINE_CHASE_MS / colours` per position, which is what makes the
 * cycle appear to advance along the string.
 */
export const HEADLINE_CHASE_MS = 2000;

// ---- Classic scripted demo (How to Play) ------------------------------------
// The demo plays a fixed game *to* the player with the real board pieces, so
// every treatment duration comes from the constants above. Only the dwell beats
// between scripted moments live here.
/** Pause between two scripted beats inside one step. */
export const DEMO_BEAT_MS = 500;
/** How long a revealed card is held before it flips back. */
export const DEMO_HOLD_MS = 1200;
/** The die's tumble on the demo's two rolls. */
export const DEMO_DIE_ROLL_MS = 900;
/** Easing of that tumble — a fast throw settling into its landing. */
export const DEMO_DIE_EASE = "cubic-bezier(0.2, 0.75, 0.2, 1)";
/** Beat between the two ticks of a score chip counting up. */
export const DEMO_SCORE_TICK_MS = 320;
/** Quiet pause after the final visible beat before instructional copy appears. */
export const DEMO_COPY_SETTLE_MS = 450;
/** Fade used when the fixed instructional bubble enters or leaves. */
export const DEMO_COPY_FADE_MS = 250;
/** Lead time for the rare tell-first step before its demonstration begins. */
export const DEMO_TELL_LEAD_MS = 2800;
