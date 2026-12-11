// ============================================================================
// BadgeUnlockMoment — the fanfare when today's Daily earns a badge.
//
// Plays between the end of the run and the results screen, one badge at a
// time (rarest first). A dark stage in both themes, so the badge art is the
// only bright thing: orange rays turn behind it, the badge spins in like a
// coin, lands with a flash ring, a confetti burst and a marimba fanfare, then
// "NEW BADGE!" stamps in above it.
//
// Reduced motion: no spin, rays or confetti; the badge and words fade in.
// The results screen then shows the same badges in the score panel (the
// "New badge!" row) and on the share image.
// ============================================================================

import React from "react";
import { createPortal } from "react-dom";
import DailyMilestoneConfetti from "@/components/DailyMilestoneConfetti";
import { usePortalHost } from "@/hooks/usePortalHost";
import { badgeCriteria, badgeName } from "@/lib/badgeCatalog";
import { loadBadgeImage } from "@/lib/badgeImages";
import { badgeArt } from "@/lib/whoopTiers";
import { playBadge } from "@/lib/sounds";
import { hapticSuccess } from "@/lib/haptics";
import { RAW, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

/** When the spinning badge lands; the flash, burst and sound hang off this. */
export const BADGE_LAND_MS = 650;

const BadgeUnlockMoment: React.FC<{
  badges: string[];
  mobile: boolean;
  onDone: () => void;
}> = ({ badges, mobile, onDone }) => {
  const host = usePortalHost("badge-unlock");
  const [index, setIndex] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const key = badges[index];
  const last = index >= badges.length - 1;

  // Decode the art before the stage plays, so the spin never starts on an
  // empty frame. A failed image skips straight past that badge.
  React.useEffect(() => {
    let live = true;
    setReady(false);
    void loadBadgeImage(key).then((img) => {
      if (!live) return;
      if (img === null) {
        if (last) onDone();
        else setIndex((i) => i + 1);
        return;
      }
      setReady(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Sound and haptic land with the badge.
  React.useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      playBadge();
      hapticSuccess();
    }, reduced ? 0 : BADGE_LAND_MS);
    buttonRef.current?.focus();
    return () => window.clearTimeout(t);
  }, [ready, reduced]);

  const next = React.useCallback(() => {
    if (leaving) return;
    if (!last) {
      setIndex((i) => i + 1);
      return;
    }
    setLeaving(true);
    window.setTimeout(onDone, reduced ? 0 : 260);
  }, [last, leaving, onDone, reduced]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next]);

  if (!host || !key) return null;
  const art = badgeArt(key);
  const size = mobile ? "min(62vw, 232px)" : "min(48vw, 264px)";
  const title = badges.length > 1 ? tr("New badge {n} of {total}", { n: index + 1, total: badges.length }) : tr("New Badge!");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} ${badgeName(key)}`}
      data-testid="badge-unlock"
      data-badge={key}
      className={`ww-unlock${leaving ? " ww-unlock-leave" : ""}${reduced ? " ww-unlock-reduced" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && ready) next();
      }}
      style={{
        position: "fixed",
        inset: 0,
        height: "var(--ww-vh, 100vh)",
        zIndex: 1000,
        background: RAW.warmBlack,
        color: RAW.cream,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: SPACE[6],
        boxSizing: "border-box",
        overflow: "hidden",
        textAlign: "center",
      }}
    >
      {/* Rays sit behind everything and never take taps. */}
      <div aria-hidden="true" className="ww-unlock-rays" />

      {ready && (
        <React.Fragment key={key}>
          {!reduced && (
            <DailyMilestoneConfetti delayMs={BADGE_LAND_MS} originY={0.42} particleCount={140} />
          )}
          <p
            className="ww-unlock-stamp"
            style={{
              ...textStyle("hero", mobile),
              color: RAW.orange,
              margin: 0,
              marginBottom: SPACE[6],
              position: "relative",
              textTransform: "uppercase",
            }}
          >
            {title}
          </p>
          <div
            className="ww-unlock-badge"
            style={{ position: "relative", width: size, height: size, flex: "0 0 auto" }}
          >
            <span aria-hidden="true" className="ww-unlock-ring" />
            {art && (
              <img
                src={art}
                alt=""
                draggable={false}
                style={{ display: "block", width: "100%", height: "100%", position: "relative" }}
              />
            )}
            <span aria-hidden="true" className="ww-unlock-shine" />
          </div>
          <h2
            className="ww-unlock-words"
            style={{ ...textStyle("heading", mobile), color: RAW.cream, margin: 0, marginTop: SPACE[8], position: "relative" }}
          >
            {badgeName(key)}
          </h2>
          <p
            className="ww-unlock-words"
            style={{
              ...textStyle("body", mobile),
              color: RAW.cream,
              opacity: 0.75,
              margin: 0,
              marginTop: SPACE[2],
              maxWidth: 320,
              position: "relative",
            }}
          >
            {badgeCriteria(key)}
          </p>
          <button
            ref={buttonRef}
            type="button"
            data-testid="badge-unlock-next"
            className="ww-press ww-unlock-words ww-unlock-button"
            onClick={next}
            style={{
              ...buttonStyle("accent", "lg", { mobile }),
              marginTop: SPACE[10],
              minWidth: 200,
              position: "relative",
            }}
          >
            {last ? tr("Nice!") : tr("Next badge")}
          </button>
        </React.Fragment>
      )}
    </div>,
    host,
  );
};

export default BadgeUnlockMoment;
