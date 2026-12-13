// ============================================================================
// SignInPrompt (Felix, 13 Dec 2026): the full-page sign-in moment shown to
// signed-out players on You and the Daily Archive, modelled on the NYT Games
// app's Friends / Me tabs: page title, an illustration, a big headline, one
// line of body, "Create a Free Account" and a "Log In" link. Both open the same
// email-code sign-in (one flow creates or restores an account).
// ============================================================================

import React from "react";
import DailyEmailModal from "@/components/DailyEmailModal";
import { hapticTap } from "@/lib/haptics";
import { COLORS, SPACE, buttonStyle, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

const SignInPrompt: React.FC<{
  testId: string;
  /** Page title, top left (NYT style). */
  title: string;
  art: React.ReactNode;
  headline: string;
  body: string;
  mobile: boolean;
  onSignedIn?: (email: string) => void;
}> = ({ testId, title, art, headline, body, mobile, onSignedIn }) => {
  const [open, setOpen] = React.useState(false);
  const openSignIn = () => { hapticTap(); setOpen(true); };
  return (
    <section data-testid={testId} style={{ width: "100%", display: "flex", flexDirection: "column", gap: SPACE[12] }}>
      <h1 style={{ ...textStyle("hero", mobile), color: COLORS.ink, margin: 0, textAlign: "left" }}>{title}</h1>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[12], textAlign: "center" }}>
        <div aria-hidden="true" style={{ width: "100%", display: "flex", justifyContent: "center" }}>{art}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE[6], alignItems: "center" }}>
          <h2 style={{ ...textStyle("hero", mobile), color: COLORS.ink, margin: 0, maxWidth: 360 }}>{headline}</h2>
          <p style={{ ...textStyle("body", mobile), color: COLORS.inkMuted, margin: 0, maxWidth: 340 }}>{body}</p>
        </div>
        <div style={{ width: "100%", maxWidth: 320, display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE[6] }}>
          <button
            type="button"
            className="ww-press"
            data-testid={`${testId}-create`}
            onClick={openSignIn}
            style={{ ...buttonStyle("ink", "lg", { mobile, fullWidth: true }), width: "100%" }}
          >
            {tr("Create a Free Account")}
          </button>
          <button
            type="button"
            data-testid={`${testId}-login`}
            onClick={openSignIn}
            style={{ ...textStyle("control", mobile), color: COLORS.ink, background: "transparent", border: "none", padding: SPACE[2], textDecoration: "underline", cursor: "pointer" }}
          >
            {tr("Log In")}
          </button>
        </div>
      </div>
      {open ? (
        <DailyEmailModal
          mode="restore"
          floating
          heading={tr("Sign in or create a free account.")}
          onClose={() => setOpen(false)}
          onSubscribed={(email) => onSignedIn?.(email)}
        />
      ) : null}
    </section>
  );
};

export default SignInPrompt;
