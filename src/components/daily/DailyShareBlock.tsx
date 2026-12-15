import React, { useState } from "react";
import { Share } from "lucide-react";
import { type DailyMark } from "@/lib/dailyEngine";
import { formatDailyShareCaption, type DailyResult } from "@/lib/daily";
import { renderDailyShareImage } from "@/lib/dailyShareImage";
import { type DailyShareImage } from "@/hooks/useDailyShareImage";
import DailySharePreview from "@/components/DailySharePreview";
import { trackDaily } from "@/lib/dailyEvents";
import { hapticTap } from "@/lib/haptics";
import { BORDER, COLORS, RADIUS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { MARK_STAGGER_MS } from "@/lib/dailyPageConstants";
import { tr } from "@/lib/i18n";

/** One marker per resolved call in a round, in the order they happened. */
export const RoundMarks: React.FC<{
  events: DailyMark[];
  /** When set, each mark animates in with this running index as its offset. */
  animateFrom?: number;
  /** Delay of the first mark in the whole sequence. */
  baseDelayMs?: number;
}> = ({ events, animateFrom, baseDelayMs = 0 }) => {
  const anim = (i: number): React.CSSProperties =>
    animateFrom === undefined
      ? {}
      : ({
          "--ww-mark-delay": `${baseDelayMs + (animateFrom + i) * MARK_STAGGER_MS}ms`,
        } as React.CSSProperties);
  const cls = animateFrom === undefined ? undefined : "ww-mark-in";
  return (
    <div style={{ display: "flex", gap: SPACE[2], alignItems: "center" }}>
      {events.length === 0 ? (
        <span className={cls} style={{ display: "inline-flex", ...anim(0) }}>
          <span
            style={{
              width: SPACE[6],
              height: SPACE[6],
              opacity: 0.3,
              border: BORDER.heavy,
              borderRadius: 999,
            }}
          />
        </span>
      ) : (
        events.map((m, i) => (
          <span
            key={i}
            className={cls}
            title={m === "SOLVE" ? tr("Solved") : tr("Miss")}
            style={{
              width: SPACE[6],
              height: SPACE[6],
              borderRadius: 999,
              background: m === "SOLVE" ? COLORS.blue : COLORS.red,
              ...anim(i),
            }}
          />
        ))
      )}
    </div>
  );
};

/**
 * Share block — SHARE opens the preview modal (see it before you post it), and
 * the modal's Send runs the OS share sheet with the already-rendered PNG
 * attached. Every failure path degrades to text, silently, and a render that
 * failed outright skips the modal entirely.
 */
export const ShareBlock: React.FC<{
  text: string;
  result: DailyResult;
  streak: number | null;
  mobile: boolean;
  /** When set, the multiplayer shine sweep runs once after this delay. */
  sweepDelayMs?: number;
  /** Already-rendered share image, reused instead of rendering a second time. */
  image?: DailyShareImage;
  /** A badge earned today, drawn on the share image. */
  badge?: string | null;
  /** "lg" when Share is the page's main action (Daily results). */
  size?: "md" | "lg";
}> = ({ text, result, streak, mobile, sweepDelayMs, image, badge = null, size = "md" }) => {
  const [copied, setCopied] = useState(false);
  const [working, setWorking] = useState(false);
  /** The preview modal, opened by SHARE and dismissed by Escape/CLOSE. */
  const [previewOpen, setPreviewOpen] = useState(false);
  const shareBtnRef = React.useRef<HTMLButtonElement | null>(null);
  /** Set when the clipboard write was refused: we show the text to copy by hand. */
  const [manual, setManual] = useState(false);
  const manualRef = React.useRef<HTMLTextAreaElement | null>(null);


  const flashCopied = () => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  /**
   * Clipboard write, started while the user's tap is still an active gesture.
   * Firefox (and Safari) revoke gesture status across an await, so this must be
   * kicked off before the share image renders — never after.
   */
  const beginClipboardWrite = (): Promise<boolean> => {
    try {
      const write = navigator?.clipboard?.writeText?.(text);
      if (!write) return Promise.resolve(false);
      return write.then(
        () => true,
        () => false
      );
    } catch {
      return Promise.resolve(false);
    }
  };

  /** Honest ending for the clipboard path: only claim "COPIED" if it copied. */
  const settleClipboard = async (copyPromise: Promise<boolean>) => {
    const ok = await copyPromise;
    if (ok) {
      setManual(false);
      trackDaily("share_clicked", {
        puzzleNumber: result.puzzleNumber,
        props: { method: "clipboard" },
      });
      flashCopied();
    } else {
      setManual(true);
      window.setTimeout(() => {
        manualRef.current?.focus();
        manualRef.current?.select();
      }, 0);
    }
  };

  const shareTextOnly = async (copyPromise: Promise<boolean>) => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ text });
        trackDaily("share_clicked", {
          puzzleNumber: result.puzzleNumber,
          props: { method: "text" },
        });
        return;
      }
    } catch {
      /* dismissed or unsupported — fall through to clipboard */
    }
    await settleClipboard(copyPromise);
  };

  const share = async () => {
    hapticTap();
    // Started first, inside the live gesture. If a native share succeeds we
    // simply never surface the result.
    const copyPromise = beginClipboardWrite();
    setManual(false);
    setWorking(true);
    // The modal preview already rendered this exact artifact — reuse it and
    // only render on demand when it never arrived.
    let blob: Blob | null = image?.blob ?? null;
    if (!blob) {
      try {
        blob = await renderDailyShareImage(result, streak, image?.theme ?? "light", badge);
      } catch {
        blob = null;
      }
    }
    setWorking(false);

    if (blob) {
      try {
        // The File constructor is unavailable/throwing on some older Safari
        // builds — constructing it here means that failure falls through to
        // the text share instead of aborting the whole thing.
        const file = new File([blob], `whoop-whoop-${result.puzzleNumber}.png`, {
          type: "image/png",
        });
        if (
          typeof navigator !== "undefined" &&
          typeof navigator.share === "function" &&
          navigator.canShare?.({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            // The image carries the score, so the caption is a short
            // invitation. Text-only paths keep the scoreboard string.
            text: formatDailyShareCaption(result.puzzleNumber),
          });
          trackDaily("share_clicked", {
            puzzleNumber: result.puzzleNumber,
            props: { method: "image" },
          });
          return;
        }
      } catch {
        /* no File support, dismissed, or file share refused — fall back below */
      }
    }

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await shareTextOnly(copyPromise);
      return;
    }

    // No web share at all — download the image and copy the text.
    if (blob) {
      try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `whoop-whoop-${result.puzzleNumber}.png`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        trackDaily("share_clicked", {
          puzzleNumber: result.puzzleNumber,
          props: { method: "download" },
        });
      } catch {
        /* download blocked — the text copy below is still useful */
      }
    }

    await settleClipboard(copyPromise);
  };

  /** "Copy as text" in the preview: the plain score text only, no image.
   *  Daily-game hubs such as Sussydle score a pasted result from this text. */
  const [textCopied, setTextCopied] = useState(false);
  const copyTextOnly = async () => {
    hapticTap();
    const ok = await beginClipboardWrite();
    if (ok) {
      trackDaily("share_clicked", {
        puzzleNumber: result.puzzleNumber,
        props: { method: "copy_text" },
      });
      setTextCopied(true);
      window.setTimeout(() => setTextCopied(false), 2000);
      return;
    }
    // Copy refused: close the card and show the text to copy by hand.
    closePreview();
    setManual(true);
    window.setTimeout(() => {
      manualRef.current?.focus();
      manualRef.current?.select();
    }, 0);
  };

  /** Close the modal and hand focus back to the button that opened it. */
  const closePreview = () => {
    setPreviewOpen(false);
    window.setTimeout(() => shareBtnRef.current?.focus(), 0);
  };

  /** Send from inside the modal: the full share chain, then dismiss. */
  const sendFromPreview = async () => {
    await share();
    closePreview();
  };


  /**
   * SHARE shows the card first. When the render failed outright there is
   * nothing to show, so it goes straight down the existing text path.
   */
  const openPreview = () => {
    if (image?.status === "failed") {
      void share();
      return;
    }
    hapticTap();
    setPreviewOpen(true);
  };

  // Arrival delay for the Share button's one-shot shine, so it lands after
  // the result marks finish arriving rather than underneath them.
  const sweep: React.CSSProperties | null =
    sweepDelayMs === undefined
      ? null
      : ({ "--ww-sweep-delay": `${sweepDelayMs}ms` } as React.CSSProperties);

  return (
    <div style={{ display: "contents" }}>
      <button
        type="button"
        ref={shareBtnRef}
        className="ww-press ww-shine-once"
        onClick={openPreview}
        disabled={working}
        data-testid="result-share"
        style={{
          ...buttonStyle("accent", size, { mobile, fullWidth: true }),
          minWidth: 0,
          gap: SPACE[2],
          paddingInline: SPACE[2],
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Play Solo's glint pair, but a single pass. The delay the previous
            one-shot sweep used is kept, so the shine still lands after the
            result marks finish arriving. */}
        <span className="ww-shine-thin" aria-hidden="true" style={{ pointerEvents: "none", background: "#F8F2E9", transformOrigin: "0 0", ...(sweep || {}) }} />
        <span className="ww-shine-wide" aria-hidden="true" style={{ pointerEvents: "none", background: "#F8F2E9", transformOrigin: "0 0", ...(sweep || {}) }} />
        <Share size={size === "lg" ? 20 : 16} strokeWidth={2.25} aria-hidden="true" />
        {working ? tr("Making Image…") : copied ? tr("Copied") : tr("Share")}
      </button>


      {previewOpen && (
        <DailySharePreview
          imageUrl={image?.url ?? null}
          puzzleNumber={result.puzzleNumber}
          imageTheme={image?.theme ?? "light"}
          onSetTheme={(theme) => image?.setTheme(theme)}
          working={working}
          mobile={mobile}
          onSend={() => void sendFromPreview()}
          onCopyText={() => void copyTextOnly()}
          textCopied={textCopied}
          onClose={closePreview}

        />
      )}

      {manual && (
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[2], gridColumn: "1 / -1" }}>
          <label
            htmlFor="ww-share-manual"
            style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted }}
          >
            Your browser blocked the copy — select and copy this:
          </label>
          <textarea
            id="ww-share-manual"
            ref={manualRef}
            readOnly
            rows={4}
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            style={{
              ...textStyle("body", mobile),
              width: "100%",
              resize: "none",
              padding: SPACE[3],
              borderRadius: RADIUS.sm,
              border: `1px solid ${COLORS.ink}`,
              background: COLORS.panel,
              color: COLORS.ink,
            }}
          />
        </div>
      )}
    </div>
  );
};
