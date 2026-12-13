// ============================================================================
// SignInPrompt (Felix, 13 Dec 2026): the full-page sign-in moment shown to
// signed-out players on You and the Daily Archive, modelled on the NYT Games
// app's Friends / Me tabs: page title, an illustration, a big headline, one
// line of body and one "Sign In with Email" button. We never say "create an
// account": players just sign in with their email and a code (Felix, 13 Dec
// 2026); the same step works for new and returning players. Centred, with a
// big headline.
// ============================================================================

import React from "react";
import DailyEmailModal from "@/components/DailyEmailModal";
import MotionReveal from "@/components/MotionReveal";
import { hapticTap } from "@/lib/haptics";
import { COLORS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

/** The sign-in window names what signing in unlocks, the Daily Archive included (Felix, 13 Dec 2026). */
export const SIGN_IN_MODAL_BODY = () =>
  tr("Keep your streak, stats and badges on any device, and play every past Daily in the Daily Archive. We'll send you a code.");

const SignInPrompt: React.FC<{
  testId: string;
  /** Optional small page title (Felix dropped it on You and the archive, 13 Dec 2026). */
  title?: string;
  art: React.ReactNode;
  headline: string;
  body: string;
  mobile: boolean;
  onSignedIn?: (email: string) => void;
  /** Optional quiet link under the button. */
  footer?: React.ReactNode;
  /** Heading and line for the email window this prompt opens. */
  modalHeading?: string;
  modalBody?: string;
}> = ({ testId, title, art, headline, body, mobile, onSignedIn, footer, modalHeading, modalBody }) => {
  const [open, setOpen] = React.useState(false);
  const openSignIn = () => { hapticTap(); setOpen(true); };
  const headlineSize = mobile ? 36 : 44;
  return (
    <section data-testid={testId} style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[12], textAlign: "center" }}>
      {title ? <h1 style={{ ...textStyle("title", mobile), color: COLORS.ink, margin: 0 }}>{title}</h1> : null}
      {/* Staged entry (Felix, 13 Dec 2026): the art builds in, then headline, body and button rise in turn. */}
      <div aria-hidden="true" style={{ width: "100%", display: "flex", justifyContent: "center" }}>{art}</div>
      <MotionReveal index={3} style={{ display: "flex", flexDirection: "column", gap: SPACE[6], alignItems: "center" }}>
        <h2 aria-level={title ? 2 : 1} style={{ ...textStyle("hero", mobile), fontSize: headlineSize, lineHeight: 1.05, color: COLORS.ink, margin: 0, maxWidth: 380, whiteSpace: "pre-line" }}>{headline}</h2>
        <p style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, margin: 0, maxWidth: 340 }}>{body}</p>
      </MotionReveal>
      <MotionReveal index={5} style={{ width: "100%", maxWidth: 320, display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[4] }}>
        <button
          type="button"
          className="ww-press"
          data-testid={`${testId}-signin`}
          onClick={openSignIn}
          style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true }), width: "100%" }}
        >
          {tr("Sign In with Email")}
        </button>
        <p style={{ ...textStyle("caption", mobile), color: COLORS.inkMuted, margin: 0, whiteSpace: "pre-line" }}>
          {tr("New or coming back, it's the same step.\nNo password, just a code.")}
        </p>
        {footer}
      </MotionReveal>
      {open ? (
        <DailyEmailModal
          mode="restore"
          floating
          heading={modalHeading ?? tr("Sign in with your email.")}
          body={modalBody ?? SIGN_IN_MODAL_BODY()}
          onClose={() => setOpen(false)}
          onSubscribed={(email) => onSignedIn?.(email)}
        />
      ) : null}
    </section>
  );
};

export default SignInPrompt;
