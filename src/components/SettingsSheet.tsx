// ============================================================================
// SettingsSheet — the one settings modal, shared by the site header and the
// multiplayer in-game view.
//
// Contents: Appearance (Light / Night / System), Sound effects, an optional
// Daily-only Music toggle, a How to Play link, and a close control. Escape and
// a backdrop click both close it.
//
// Note on type: Friend ships a single weight, so nothing here uses
// fontWeight: 700 — the browser would fake it and smear the letters. Contrast
// comes from size, letter-spacing and case instead.
// ============================================================================

import DailyLegalFooter from "@/components/DailyLegalFooter";
import { GAME_COLUMN_MAX_W } from "@/lib/layout";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePortalHost } from "@/hooks/usePortalHost";
import { BORDER, COLORS, FONT_FAMILY, MOTION, RADIUS, buttonStyle, textStyle } from "@/lib/tokens";
import { useThemeMode, type ThemeMode } from "@/lib/nightMode";
import { setSkinEnabled, skinSeasonOpen, useSkin } from "@/lib/skin";
import { holoDayOpen, setHoloSkinEnabled, useHoloSkin } from "@/lib/holoSkin";
import { snowSeasonOpen, setSnowSkinEnabled, useSnowSkin } from "@/lib/snowSkin";
import {
  getSfxEnabled,
  setSfxEnabled,
  getMusicEnabled,
  setMusicEnabled,
} from "@/lib/sounds";
import { ChevronRight, X } from "lucide-react";
import { SIGN_IN_MODAL_BODY } from "@/components/SignInPrompt";
import DailyEmailModal from "@/components/DailyEmailModal";
import { useMotionExit } from "@/hooks/useMotionExit";
import {
  deleteAccount,
  getReminderStatus,
  getSessionEmail,
  onAccountChange,
  setReminder,
  signOut,
} from "@/lib/account";
import { SIGN_IN_ENABLED } from "@/lib/featureFlags";
import DisplayNameEditor from "@/components/DisplayNameEditor";
import { formatStreakLine } from "@/lib/dailyResults";
import { useUmbrella } from "@/lib/launch";
import InstallAppButton from "@/components/InstallAppButton";
import { LANG, LANGS, setLang, tr } from "@/lib/i18n";

const TOUCH = 44;
const CONTACT_EMAIL = "hello@whoop-whoop.com";

const APPEARANCE_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "light", label: tr("Light") },
  { value: "night", label: tr("Night") },
  { value: "system", label: tr("System") },
];

const labelStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: FONT_FAMILY,
  fontSize: 13,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: COLORS.inkMuted,
};

const sectionStyle: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 8 };
const groupStyle: React.CSSProperties = { border: BORDER.heavy, borderRadius: RADIUS.sm, boxSizing: "border-box", overflow: "hidden" };
const rowLine = `1px solid ${COLORS.inkMuted}`;
const segStyle = (active: boolean): React.CSSProperties => ({
  flex: 1,
  minHeight: TOUCH,
  cursor: "pointer",
  fontFamily: FONT_FAMILY,
  fontSize: 15,
  letterSpacing: "0.03em",
  ...buttonStyle("quiet", "md", { selected: active }),
  boxSizing: "border-box",
});

const Toggle: React.FC<{
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  /** List-row look: label in the control face instead of the small caps label. */
  plain?: boolean;
}> = ({ label, checked, onChange, plain = false }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: TOUCH,
    }}
  >
    <span style={plain ? { ...textStyle("control"), color: COLORS.ink } : { ...labelStyle, color: COLORS.ink }}>{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="ww-press"
      style={{
        all: "unset",
        cursor: "pointer",
        boxSizing: "border-box",
        flex: "none",
        width: 56,
        height: 32,
        borderRadius: 16,
        border: BORDER.heavy,
        background: checked ? COLORS.ink : "transparent",
        position: "relative",
        // enlarge the hit area to 44px without growing the visible switch
        margin: "6px 0",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "50%",
          left: checked ? 28 : 4,
          transform: "translateY(-50%)",
          width: 20,
          height: 20,
          borderRadius: 10,
          background: checked ? COLORS.surface : COLORS.ink,
          transition: `left ${MOTION.fast}`,
        }}
      />
      {/* invisible 44px hit surface */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: "50%",
          transform: "translateY(-50%)",
          height: TOUCH,
        }}
      />
    </button>
  </div>
);

export interface SettingsSheetProps {
  onClose: () => void;
  /** Render inline as the /settings page (new nav) instead of a modal. */
  page?: boolean;
  /** Kept for callers; the Music toggle now shows in both products. */
  product: "classic" | "daily" | "home";
  /** When provided, How to Play opens the in-app stepper instead of /about. */
  onHowTo?: () => void;
  dailyHistory?: {
    streak: number | null;
    email: string | null;
    onForget: () => void;
    onRestored: (email: string, restored: boolean) => void;
  };
}

/** Shared by the link and the button form of the How to Play control. */
const howToStyle: React.CSSProperties = {
  minHeight: TOUCH,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: FONT_FAMILY,
  fontSize: 16,
  color: COLORS.ink,
  textDecoration: "none",
  border: BORDER.heavy,
  borderRadius: RADIUS.sm,
  boxSizing: "border-box",
};

const SettingsSheet: React.FC<SettingsSheetProps> = ({ onClose, page = false, product, onHowTo, dailyHistory }) => {
  const umbrella = useUmbrella();
  const { mode, setMode } = useThemeMode();
  const skin = useSkin();
  const holo = useHoloSkin();
  const snow = useSnowSkin();
  const portalHost = usePortalHost("settings-sheet");
  const [sfx, setSfx] = useState(() => getSfxEnabled());
  const [music, setMusic] = useState(() => getMusicEnabled());
  const { exiting, requestExit } = useMotionExit(onClose);
  const [account, setAccount] = useState<string | null>(() => getSessionEmail());
  const [reminder, setReminderState] = useState<boolean | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [contactNote, setContactNote] = useState<string | null>(null);
  const contactUs = () => {
    void navigator.clipboard?.writeText(CONTACT_EMAIL).then(
      () => setContactNote(tr("Email copied: {email}", { email: CONTACT_EMAIL })),
      () => setContactNote(tr("Write to us at {email}", { email: CONTACT_EMAIL })),
    );
    if (!navigator.clipboard) setContactNote(tr("Write to us at {email}", { email: CONTACT_EMAIL }));
    // Also try the mail app; a new tab escapes preview frames that block mailto.
    window.open(`mailto:${CONTACT_EMAIL}`, "_blank", "noopener");
  };

  useEffect(() => onAccountChange(setAccount), []);
  useEffect(() => {
    if (!account) return setReminderState(null);
    let live = true;
    void getReminderStatus().then((r) => live && setReminderState(r === true));
    return () => {
      live = false;
    };
  }, [account]);

  useEffect(() => {
    if (page) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestExit, page]);

  // Rendered through a portal: the callers sit inside scaled/faded columns
  // (FitColumn, DailyScreenFade), and a transformed ancestor turns
  // `position: fixed` into a container-relative box — which is what squeezed
  // and clipped this sheet inside the content column.
  const settingsBody = (
      <>
        {/* Cleaned-up layout (Felix, 13 Dec 2026): title + plain X, then Account,
            Look, Sound, Your name, Help, and the legal line. Same controls as before. */}
        {page ? (
          <h1 style={{ ...textStyle("title"), margin: "0 0 4px", color: COLORS.ink, textAlign: "center" }}>{tr("Settings")}</h1>
        ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h2 id="settings-sheet-title" style={{ ...textStyle("title"), margin: 0, color: COLORS.ink }}>
            {tr("Settings")}
          </h2>
          <button
            type="button"
            className="ww-press"
            onClick={requestExit}
            aria-label={tr("Close settings")}
            data-testid="settings-sheet-close"
            style={{ all: "unset", cursor: "pointer", width: TOUCH, height: TOUCH, display: "flex", alignItems: "center", justifyContent: "center", marginRight: -10, color: COLORS.ink }}
          >
            <X size={26} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>
        )}

        {/* Account */}
        {umbrella || (SIGN_IN_ENABLED && product === "daily" && account) ? (
          <section style={sectionStyle}>
            <p style={labelStyle}>{tr("Account")}</p>
            {SIGN_IN_ENABLED && account ? (
              <div data-testid="settings-account" style={{ ...groupStyle, padding: 12, gap: 10, display: "flex", flexDirection: "column" }}>
                <p style={{ ...textStyle("caption"), margin: 0, color: COLORS.ink, overflowWrap: "anywhere" }}>
                  {tr("Signed in as {email}", { email: account ?? "" })}
                </p>
                {reminder !== null && (
                  <Toggle
                    plain
                    label={tr("Daily email")}
                    checked={reminder}
                    onChange={(next) => {
                      setReminderState(next);
                      void setReminder(next, "settings");
                    }}
                  />
                )}
                {product === "daily" && (
                  <a href="/you" style={{ ...buttonStyle("secondary", "md", { fullWidth: true }), width: "100%" }} data-testid="settings-you-link">
                    {tr("Your Stats")}
                  </a>
                )}
                <button type="button" onClick={() => void signOut()} style={{ ...buttonStyle("ink", "md", { fullWidth: true }), width: "100%" }}>
                  {tr("Sign Out")}
                </button>
                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await deleteAccount();
                      setAccountMsg(ok ? tr("Your account was deleted.") : tr("Couldn't delete right now. Try again."));
                      setConfirmDelete(false);
                      if (ok) window.location.reload();
                    }}
                    style={{ ...buttonStyle("dangerConfirm", "md", { fullWidth: true }), width: "100%" }}
                  >
                    {tr("Tap Again to Delete Everything")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    style={{ all: "unset", cursor: "pointer", alignSelf: "center", ...textStyle("caption"), color: COLORS.redText, textDecoration: "underline", padding: 4 }}
                  >
                    {tr("Delete Account")}
                  </button>
                )}
                {accountMsg && <p role="status" style={{ ...textStyle("caption"), margin: 0 }}>{accountMsg}</p>}
              </div>
            ) : umbrella ? (
              <div data-testid="settings-signin" style={{ ...groupStyle, padding: 12, gap: 8, display: "flex", flexDirection: "column" }}>
                {dailyHistory?.streak != null && dailyHistory.streak >= 1 ? (
                  <p style={{ ...textStyle("caption"), margin: 0, color: COLORS.ink }}>{formatStreakLine(dailyHistory.streak)}</p>
                ) : null}
                <p style={{ ...textStyle("caption"), margin: 0, color: COLORS.inkMuted }}>
                  {tr("Sign in with your email to keep your streak and points on any device. No password, just a code.")}
                </p>
                <button type="button" className="ww-press" data-testid="settings-signin-button" onClick={() => setSignInOpen(true)} style={{ ...buttonStyle("ink", "md", { fullWidth: true }), width: "100%" }}>
                  {tr("Sign In with Email")}
                </button>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Look */}
        <section style={sectionStyle}>
          <p style={labelStyle}>{tr("Appearance")}</p>
          <div role="group" aria-label={tr("Appearance")} style={{ display: "flex", gap: 8 }}>
            {APPEARANCE_OPTIONS.map((opt) => (
              <button key={opt.value} type="button" aria-pressed={mode === opt.value} onClick={() => setMode(opt.value)} className="ww-press" style={segStyle(mode === opt.value)}>
                {opt.label}
              </button>
            ))}
          </div>
          {/* Language: saved per device; the page reloads so every screen switches together. */}
          <p style={{ ...labelStyle, marginTop: 6 }}>{tr("Language")}</p>
          <div role="group" aria-label={tr("Language")} style={{ display: "flex", gap: 8 }}>
            {LANGS.map((opt) => (
              <button key={opt.value} type="button" lang={opt.value} aria-pressed={LANG === opt.value} data-testid={`settings-lang-${opt.value}`} onClick={() => setLang(opt.value)} className="ww-press" style={segStyle(LANG === opt.value)}>
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Sound and seasonal looks, one list */}
        <section style={sectionStyle}>
          <p style={labelStyle}>{tr("Sound and Effects")}</p>
          <div style={groupStyle}>
            {[
              { key: "sfx", label: tr("Sound effects"), checked: sfx, on: (next: boolean) => { setSfxEnabled(next); setSfx(next); } },
              { key: "music", label: tr("Music"), checked: music, on: (next: boolean) => { setMusicEnabled(next); setMusic(next); } },
              ...(snowSeasonOpen() ? [{ key: "snow", label: tr("Holiday Snow"), checked: snow, on: (next: boolean) => setSnowSkinEnabled(next) }] : []),
              ...(skinSeasonOpen() ? [{ key: "spook", label: "Spook Spook", checked: skin, on: (next: boolean) => setSkinEnabled(next) }] : []),
              ...(holoDayOpen() ? [{ key: "holo", label: "Holo Day", checked: holo, on: (next: boolean) => setHoloSkinEnabled(next) }] : []),
            ].map((row, i) => (
              <div key={row.key} style={{ padding: "0 12px", borderTop: i > 0 ? rowLine : undefined }}>
                <Toggle plain label={row.label} checked={row.checked} onChange={row.on} />
              </div>
            ))}
          </div>
          {snowSeasonOpen() || skinSeasonOpen() || holoDayOpen() ? (
            <p style={{ ...textStyle("caption"), color: COLORS.inkMuted, margin: 0 }}>
              {tr("Seasonal looks update next time you open the game.")}
            </p>
          ) : null}
        </section>

        {/* Umbrella Part 1: the global name editor appears only after launch
            (or for a signed-in admin previewing). */}
        {umbrella && <DisplayNameEditor mobile={false} />}

        {/* Help */}
        <section style={sectionStyle}>
          <p style={labelStyle}>{tr("Help")}</p>
          <div style={groupStyle}>
            {[
              onHowTo
                ? { key: "howto", label: tr("How to Play"), onClick: onHowTo }
                : { key: "howto", label: tr("How to Play"), href: "/about#how-to-play" },
              { key: "faq", label: "FAQ", href: "/faq" },
              // Contact Us: a bare mailto did nothing where no mail app is set up (or inside
              // the Lovable preview frame). Now it copies the address and says so, then
              // still offers the mail app (Felix, 13 Dec 2026).
              { key: "contact", label: tr("Contact Us"), onClick: contactUs },
            ].map((row, i) => {
              const style: React.CSSProperties = { all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", minHeight: 48, padding: "0 12px", display: "flex", alignItems: "center", justifyContent: "space-between", ...textStyle("control"), color: COLORS.ink, borderTop: i > 0 ? rowLine : undefined };
              const inner = <>{row.label}{row.key === "contact" ? <span style={{ ...textStyle("caption"), color: COLORS.inkMuted }}>{CONTACT_EMAIL}</span> : <ChevronRight size={20} aria-hidden="true" />}</>;
              return "href" in row && row.href
                ? <a key={row.key} href={row.href} style={style}>{inner}</a>
                : <button key={row.key} type="button" onClick={"onClick" in row ? row.onClick : undefined} style={style}>{inner}</button>;
            })}
          </div>
          {contactNote ? <p role="status" data-testid="settings-contact-note" style={{ ...textStyle("caption"), color: COLORS.ink, margin: 0 }}>{contactNote}</p> : null}
          {umbrella && <InstallAppButton />}
        </section>

        {/* Privacy, terms and the copyright live here, off the lobby (Felix, 13 Dec 2026). */}
        {umbrella && (
          <div data-testid="settings-legal" style={{ paddingTop: 4 }}>
            <DailyLegalFooter />
          </div>
        )}
        {signInOpen ? (
          <DailyEmailModal
            mode="restore"
            floating
            heading={tr("Sign in with your email.")}
            body={SIGN_IN_MODAL_BODY()}
            onClose={() => setSignInOpen(false)}
            onSubscribed={(email, restored) => dailyHistory?.onRestored(email, restored)}
          />
        ) : null}
      </>
  );
  const panelStyle: React.CSSProperties = page
    ? { width: "100%", display: "flex", flexDirection: "column", gap: 12, boxSizing: "border-box" }
    : {
        width: "100%",
        // Same width as the game column (Felix, 13 Dec 2026).
        maxWidth: GAME_COLUMN_MAX_W,
        maxHeight: "calc(100dvh - 32px)",
        overflowY: "auto",
        background: COLORS.surface,
        border: BORDER.heavy,
        borderRadius: RADIUS.sm,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        boxSizing: "border-box",
      };
  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-sheet-title"
      onClick={requestExit}
      className="ww-ui-modal-backdrop"
      data-motion-exit={exiting ? "true" : undefined}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(35,31,32,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ww-ui-modal-panel"
        data-motion-exit={exiting ? "true" : undefined}
        style={panelStyle}
      >
        {settingsBody}
      </div>
    </div>
  );
  if (page) {
    return <div data-testid="settings-page-body" style={panelStyle}>{settingsBody}</div>;
  }

  if (typeof document === "undefined") return sheet;
  return portalHost ? createPortal(sheet, portalHost) : null;
};


export default SettingsSheet;
