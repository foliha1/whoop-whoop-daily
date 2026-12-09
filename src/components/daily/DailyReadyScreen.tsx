import React, { useState } from "react";
import { HelpCircle, Settings } from "lucide-react";
import DailyFrame from "@/components/DailyFrame";
import DailyLogoLockup from "@/components/DailyLogoLockup";
import SettingsSheet from "@/components/SettingsSheet";
import DailyLegalFooter from "@/components/DailyLegalFooter";
import DailyRecognition from "@/components/DailyRecognition";
import { useViewportHeight, compressionFactor, lerpCompress } from "@/hooks/useViewportHeight";
import { DAILY_LAUNCH_LABEL } from "@/lib/daily";
import { formatStreakLine } from "@/lib/dailyResults";
import { hapticTap } from "@/lib/haptics";
import { BORDER, COLORS, RAW, RADIUS, SPACE, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

/**
 * Shared visual base for the small icon/text chips on the ready screen.
 * `boxSizing: border-box` keeps the explicit minHeight inclusive of padding.
 */
export const chipButtonBase = (mobile: boolean): React.CSSProperties => ({
  ...textStyle("chip", mobile),
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  boxSizing: "border-box",
  minHeight: 36,
  padding: "8px 16px",
  border: "none",
  borderRadius: RADIUS.sm,
});

/**
 * One gear opens the shared SettingsSheet, which holds Appearance, Sound
 * effects, Music and How to Play. Two icon buttons for two settings did not
 * scale; multiplayer carries the identical control.
 */
export const DailySettingsButton: React.FC<{ mobile?: boolean; onHowTo?: () => void }> = ({
  mobile = false,
  onHowTo,
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="ww-press daily-btn-howto"
        onClick={() => {
          hapticTap();
          setOpen(true);
        }}
        aria-label={tr("Settings")}
        title={tr("Settings")}
        style={chipButtonBase(mobile)}
      >
        <Settings size={16} aria-hidden="true" />
      </button>
      {open && (
        <SettingsSheet
          product="daily"
          onClose={() => setOpen(false)}
          onHowTo={
            onHowTo
              ? () => {
                  setOpen(false);
                  onHowTo();
                }
              : undefined
          }
        />
      )}
    </>
  );
};


/** Ready screen — logo + daily badge, date, how-to-play chip, play CTA. */
export const DailyReadyScreen: React.FC<{
  today: string;
  /** Null hides the streak line — never show a zero. */
  streak: number | null;
  /** True when today's run is already complete. */
  played?: boolean;
  /** Pre-launch gate: no playable puzzle, the CTA opens the signup overlay. */
  gated?: boolean;
  /** Already on the list — the CTA goes quiet and the date line drops. */
  subscribed?: boolean;
  /** Opens the pre-launch signup overlay. */
  onNotify?: () => void;
  /** So focus can return to the CTA when the overlay closes. */
  notifyRef?: React.Ref<HTMLButtonElement>;
  /** The address this browser remembers, or null. Drives the recognition line. */
  knownEmail?: string | null;
  /** "Not you?" — clears the local email + flag only. */
  onForgetEmail?: () => void;
  /** After a successful restore, so the streak can be re-read. */
  onRestored?: (email: string, restored: boolean) => void;
  mobile?: boolean;
  onPlay: () => void;
  onHowToPlay: () => void;
  umbrella?: boolean;
  onboardingComplete?: boolean;
  showLogo?: boolean;
  /** True while a Play tap is waiting on board art (bounded by the ceiling). */
  playLoading?: boolean;
}> = ({
  today,
  streak,
  played = false,
  gated = false,
  subscribed = false,
  onNotify,
  notifyRef,
  knownEmail = null,
  onForgetEmail,
  onRestored,
  mobile = false,
  onPlay,
  onHowToPlay,
  playLoading = false,
  umbrella = false,
  onboardingComplete = true,
  showLogo = true,
}) => {
  // Vertical compression for short viewports (Instagram in-app browser lands
  // around 480–560px). t === 1 at 700px and above, so tall phones are
  // pixel-identical to before. Everything scales before the CTA/chip do.
  const vh = useViewportHeight();
  const t = compressionFactor(vh);
  const colGap = lerpCompress(t, 12, 40);
  const pad = lerpCompress(t, 12, 24);
  const lockupMax = lerpCompress(t, 132, 251);
  // Never below the 44px minimum tap target.
  const ctaHeight = Math.max(56, lerpCompress(t, 56, 80));

  return (
  <DailyFrame gap={colGap} pad={pad} railGap={0} noRails contentMaxWidth={420}>
      {showLogo ? <DailyLogoLockup style={{ maxWidth: lockupMax }} /> : null}


      <div
        className="daily-intro"
        style={{
          ...textStyle("hero", mobile),
          textAlign: "center",
          color: COLORS.ink,
        }}
      >
        {today}
        {gated && !subscribed && (
          <div
            style={{
              ...textStyle("pill", mobile),
              marginTop: 8,
              color: COLORS.inkMuted,
            }}
          >
            {`Coming ${DAILY_LAUNCH_LABEL}`}
          </div>
        )}
        {played && (
          <div style={{ marginTop: 8 }}>
            <span
              style={{
                ...textStyle("pill", mobile),
                display: "inline-block",
                padding: "8px 16px",
                borderRadius: 999,
                background: COLORS.orange,
                border: BORDER.heavy,
                // Fixed orange fill: the ink token flips cream in night mode.
                color: RAW.warmBlack,
              }}
            >
              {tr("Played today")}
            </span>
          </div>
        )}

        {streak !== null && streak >= 1 && (
          <div
            style={{
              ...textStyle("pill", mobile),
              marginTop: 8,
              color: COLORS.inkMuted,
            }}
          >
            {formatStreakLine(streak)}
          </div>
        )}
      </div>

      <div
        className="daily-intro"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: SPACE[3],
          animationDelay: "120ms",
        }}
      >
        <button
          type="button"
          className="ww-press daily-btn-howto"
          onClick={onHowToPlay}
          style={chipButtonBase(mobile)}
        >
          <HelpCircle size={16} aria-hidden="true" />
          {tr("How to Play")}
        </button>
        {/* HIDDEN: Groups chip lived here; restore when Groups ships. */}
        <DailySettingsButton mobile={mobile} onHowTo={onHowToPlay} />
      </div>

      <div className="daily-intro" style={{ width: "100%", animationDelay: "240ms" }}>
        <button
          type="button"
          ref={notifyRef}
          data-testid="daily-cta"
          className={gated && subscribed ? "daily-btn-play" : "ww-press daily-btn-play"}
          onClick={gated ? (subscribed ? undefined : onNotify) : onPlay}
          disabled={(gated && subscribed) || playLoading}
          aria-disabled={(gated && subscribed) || playLoading || undefined}
          aria-busy={playLoading || undefined}
          style={{
            ...textStyle("action", mobile),
            width: "100%",
            height: ctaHeight,
            boxSizing: "border-box",
            border: BORDER.heavy,
            borderRadius: RADIUS.sm,
            // Existing disabled treatment, same as every other gated control.
            ...(gated && subscribed ? { opacity: 0.5, cursor: "default" } : null),
          }}

        >
          {playLoading
            ? tr("Dealing…")
            : gated
              ? subscribed
                ? `Coming ${DAILY_LAUNCH_LABEL}`
                : tr("Get the First Daily")
              : played
                ? tr("See Today's Result")
                : umbrella && onboardingComplete
                  ? tr("Tap to Start")
                : tr("Play Today's Daily")}
        </button>
      </div>

      {/* Recognition + legal share one wrapper so the new line costs a small
          inner gap rather than a whole column gap on short viewports. It is
          hidden pre-launch: there is no streak to restore yet. */}
      <div
        className="daily-intro"
        style={{
          width: "100%",
          animationDelay: "320ms",
          display: "flex",
          flexDirection: "column",
          gap: lerpCompress(t, 6, 12),
        }}
      >
        {!gated && !umbrella && (
          <DailyRecognition
            email={knownEmail}
            scale={t}
            onForget={() => onForgetEmail?.()}
            onRestored={(email, restored) => onRestored?.(email, restored)}
          />
        )}
        <DailyLegalFooter />
      </div>


  </DailyFrame>
  );
};
