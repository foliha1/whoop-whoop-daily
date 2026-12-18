import React from "react";
import AnimatedFelix from "@/components/AnimatedFelix";
import MoodLevelRow, { type Mood } from "@/components/MoodLevelRow";
import { COLORS, SPACE, textStyle } from "@/lib/tokens";
import { BOT_LEVEL_ORDER, type BotLevel } from "@/lib/whoopBrain";
import { SOLO_LEVEL_LABEL } from "@/lib/soloLevel";
import { newYearChallengeActive } from "@/lib/newYearChallenge";
import { tr } from "@/lib/i18n";

/** One line per mood, in FELIX's own voice. */
const LEVEL_LINE: Record<BotLevel, string> = {
  easy: tr("Here for a good time."),
  normal: tr("May the best memory win."),
  hard: tr("I don't miss."),
};
/** Solo levels are the three moods of FELIX (colours and pips in MoodLevelRow). */
const LEVEL_MOOD: Record<BotLevel, Mood> = { easy: "relaxed", normal: "focused", hard: "intense" };
/** FELIX portrait size range on the start card (px). */
const FELIX_MIN = 56;
const FELIX_MAX = 230;

/**
 * Solo's start card: which mood of FELIX you play (Relaxed / Focused / Intense =
 * easy / normal / hard). It fills the empty card area before the first roll of
 * every Solo game (rematches too), so the level can never change mid-game.
 * The board's own Play! button starts the game; `exiting` fades the card out.
 */
const SoloStartCard: React.FC<{
  level: BotLevel;
  onPick: (level: BotLevel) => void;
  exiting?: boolean;
  mobile?: boolean;
  /** Short screens: smaller portrait, tighter spacing. */
  compact?: boolean;
  /** Small "How to Play" link under the levels (the tutorial no longer gates Solo). */
  onHowTo?: () => void;
}> = ({ level, onPick, exiting = false, mobile = false, compact = false, onHowTo }) => {
  // FELIX takes whatever height is left once the title and mood rows fit, so the
  // whole card stays inside the card area with top/bottom padding equal to the
  // sides. He shrinks on short screens and caps out on tall ones.
  const pad = compact ? SPACE[5] : SPACE[8];
  const boxRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [felixSize, setFelixSize] = React.useState(compact ? 84 : 160);
  React.useLayoutEffect(() => {
    const box = boxRef.current, panel = panelRef.current;
    if (!box || !panel) return;
    const fit = () => {
      const felix = panel.querySelector<HTMLElement>('[data-testid="animated-felix"]');
      const current = felix ? felix.offsetHeight : 0;
      // Content height without FELIX.
      const kids = Array.from(panel.children) as HTMLElement[];
      const gap = parseFloat(getComputedStyle(panel).rowGap) || 0;
      const natural = kids.reduce((h, k) => h + k.offsetHeight, 0) + gap * Math.max(0, kids.length - 1);
      const rest = natural - current; // title, rows and gaps
      const avail = box.clientHeight - pad * 2;
      const next = Math.round(Math.max(FELIX_MIN, Math.min(FELIX_MAX, panel.clientWidth, avail - rest)));
      setFelixSize((s) => (Math.abs(s - next) > 1 ? next : s));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [pad, mobile, compact]);

  return (
  <div
    ref={boxRef}
    role="group"
    aria-labelledby="solo-start-title"
    data-testid="solo-start-card"
    className="ww-ui-modal-backdrop"
    data-motion-exit={exiting ? "true" : undefined}
    style={{
      // Fills the card area (its positioned parent) and covers the empty slots.
      position: "absolute",
      inset: 0,
      zIndex: 5,
      display: "flex",
      overflowY: "auto",
      // Same inset as the cards on the board (card area padding).
      padding: pad,
      background: "inherit",
      borderRadius: "inherit",
    }}
  >
      <div
        ref={panelRef}
        className="ww-ui-modal-panel"
        data-motion-exit={exiting ? "true" : undefined}
        style={{
          // Centred as one unit; the box padding only forces FELIX to shrink.
          margin: "auto",
          width: "100%",
          maxWidth: 360,
          display: "flex",
          flexDirection: "column",
          gap: compact ? SPACE[3] : mobile ? SPACE[5] : SPACE[6],
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[3] }}>
          <AnimatedFelix size={felixSize} mood={LEVEL_MOOD[level]} />
          <h1 id="solo-start-title" style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>
            {tr("Which FELIX are you up against?")}
          </h1>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="solo-start-title"
          style={{ display: "flex", flexDirection: "column", gap: SPACE[2] }}
        >
          {BOT_LEVEL_ORDER.map((key, i) => (
            <MoodLevelRow
              key={key}
              enterIndex={i}
              mood={LEVEL_MOOD[key]}
              label={SOLO_LEVEL_LABEL[key]}
              line={key === "hard" && newYearChallengeActive() ? tr("Beat me before 2027 for a limited badge.") : LEVEL_LINE[key]}
              active={level === key}
              onPick={() => onPick(key)}
              disabled={exiting}
              mobile={mobile}
              compact={compact}
              testId="solo-level"
              dataLevel={key}
            />
          ))}
        </div>

        {onHowTo ? (
          <button
            type="button"
            data-testid="solo-start-howto"
            disabled={exiting}
            onClick={onHowTo}
            className="ww-press"
            style={{
              ...textStyle("control", mobile),
              alignSelf: "center",
              background: "transparent",
              border: "none",
              padding: SPACE[2],
              color: COLORS.ink,
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            {tr("How to Play")}
          </button>
        ) : null}

      </div>
  </div>
  );
};

export default SoloStartCard;
