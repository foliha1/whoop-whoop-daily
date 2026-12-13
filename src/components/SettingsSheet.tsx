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
import CloseButton from "@/components/CloseButton";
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
import DailyRecognition from "@/components/DailyRecognition";
import { formatStreakLine } from "@/lib/dailyResults";
import { useUmbrella } from "@/lib/launch";
import InstallAppButton from "@/components/InstallAppButton";
import { LANG, LANGS, setLang, tr } from "@/lib/i18n";

const TOUCH = 44;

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

const Toggle: React.FC<{
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: TOUCH,
    }}
  >
    <span style={{ ...labelStyle, color: COLORS.ink }}>{label}</span>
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

const SettingsSheet: React.FC<SettingsSheetProps> = ({ onClose, product, onHowTo, dailyHistory }) => {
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestExit]);

  // Rendered through a portal: the callers sit inside scaled/faded columns
  // (FitColumn, DailyScreenFade), and a transformed ancestor turns
  // `position: fixed` into a container-relative box — which is what squeezed
  // and clipped this sheet inside the content column.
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
        style={{
          width: "100%",
          maxWidth: 340,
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
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h2
            id="settings-sheet-title"
            style={{
              margin: 0,
              fontFamily: FONT_FAMILY,
              fontSize: 22,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: COLORS.ink,
            }}
          >
            {tr("Settings")}
          </h2>
          <CloseButton
            label={tr("Close")}
            onClick={requestExit}
            ariaLabel={tr("Close settings")}
            data-testid="settings-sheet-close"
          />
        </div>

        {/* Appearance */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <p style={labelStyle}>{tr("Appearance")}</p>
          <div role="group" aria-label={tr("Appearance")} style={{ display: "flex", gap: 8 }}>
            {APPEARANCE_OPTIONS.map((opt) => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMode(opt.value)}
                  className="ww-press"
                  style={{
                    flex: 1,
                    minHeight: TOUCH,
                    cursor: "pointer",
                    fontFamily: FONT_FAMILY,
                    fontSize: 15,
                    letterSpacing: "0.03em",
                    ...buttonStyle("quiet", "md", { selected: active }),
                    boxSizing: "border-box",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Language: saved per device; the page reloads so every screen switches together. */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <p style={labelStyle}>{tr("Language")}</p>
          <div role="group" aria-label={tr("Language")} style={{ display: "flex", gap: 8 }}>
            {LANGS.map((opt) => {
              const active = LANG === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  lang={opt.value}
                  aria-pressed={active}
                  data-testid={`settings-lang-${opt.value}`}
                  onClick={() => setLang(opt.value)}
                  className="ww-press"
                  style={{
                    flex: 1,
                    minHeight: TOUCH,
                    cursor: "pointer",
                    fontFamily: FONT_FAMILY,
                    fontSize: 15,
                    letterSpacing: "0.03em",
                    ...buttonStyle("quiet", "md", { selected: active }),
                    boxSizing: "border-box",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Spook Spook — Halloween card art, only while the season is open */}
        {skinSeasonOpen() && (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Toggle
              label="Spook Spook"
              checked={skin}
              onChange={(next) => setSkinEnabled(next)}
            />
            <p style={{ ...textStyle("caption"), color: COLORS.inkMuted, margin: 0 }}>
              {tr("Updates next time you open the game.")}
            </p>
          </div>
        )}

        {/* Holo Day: the Daily #100 skin, only on 18 Nov (player's local day) */}
        {holoDayOpen() && (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Toggle
              label="Holo Day"
              checked={holo}
              onChange={(next) => setHoloSkinEnabled(next)}
            />
            <p style={{ ...textStyle("caption"), color: COLORS.inkMuted, margin: 0 }}>
              {tr("Updates next time you open the game.")}
            </p>
          </div>
        )}

        {/* Holiday Snow: the Christmas skin, 1 Dec – 1 Jan (player's local day) */}
        {snowSeasonOpen() && (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Toggle
              label={tr("Holiday Snow")}
              checked={snow}
              onChange={(next) => setSnowSkinEnabled(next)}
            />
            <p style={{ ...textStyle("caption"), color: COLORS.inkMuted, margin: 0 }}>
              {tr("Updates next time you open the game.")}
            </p>
          </div>
        )}

        {/* Sound effects */}
        <Toggle
          label={tr("Sound effects")}
          checked={sfx}
          onChange={(next) => {
            setSfxEnabled(next);
            setSfx(next);
          }}
        />

        <Toggle
          label={tr("Music")}
          checked={music}
          onChange={(next) => {
            setMusicEnabled(next);
            setMusic(next);
          }}
        />

        {/* Umbrella Part 1: the global name editor appears only after launch
            (or for a signed-in admin previewing). */}
        {umbrella && <DisplayNameEditor mobile={false} />}

        {/* Home already has a How to Play button beside the gear. */}
        {product === "home" ? null : onHowTo ? (
          <button type="button" onClick={onHowTo} style={{ ...buttonStyle("ink", "md", { fullWidth: true }), width: "100%" }}>
            {tr("How to Play")}
          </button>
        ) : (
          <a href="/about#how-to-play" style={{ ...buttonStyle("ink", "md", { fullWidth: true }), width: "100%" }}>
            {tr("How to Play")}
          </a>
        )}

        {umbrella && <InstallAppButton />}

        {umbrella && product === "home" && dailyHistory ? (
          <section data-testid="settings-daily-history" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={labelStyle}>{tr("Daily history")}</p>
            {dailyHistory.streak !== null && dailyHistory.streak >= 1 ? (
              <p style={{ ...labelStyle, textTransform: "none", letterSpacing: 0, color: COLORS.ink, textAlign: "center" }}>
                {formatStreakLine(dailyHistory.streak)}
              </p>
            ) : null}
            <DailyRecognition
              email={dailyHistory.email}
              onForget={dailyHistory.onForget}
              onRestored={dailyHistory.onRestored}
            />
          </section>
        ) : null}

        {/* The Whoop Score and all-time numbers require an account. */}
        {SIGN_IN_ENABLED && product === "daily" && account && (
          <a href="/you" style={{ ...buttonStyle("secondary", "md", { fullWidth: true }), width: "100%" }} data-testid="settings-you-link">
            {tr("Your Stats")}
          </a>
        )}

        {SIGN_IN_ENABLED && product === "daily" && account && (
          <div data-testid="settings-account" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={labelStyle}>{tr("Account")}</p>
            <p style={{ ...labelStyle, textTransform: "none", letterSpacing: 0, fontSize: 14, color: COLORS.ink, overflowWrap: "anywhere" }}>
              {tr("Signed in as {email}", { email: account ?? "" })}
            </p>
            {reminder !== null && (
              <Toggle
                label={tr("Daily email")}
                checked={reminder}
                onChange={(next) => {
                  setReminderState(next);
                  void setReminder(next, "settings");
                }}
              />
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              style={{ ...buttonStyle("ink", "md", { fullWidth: true }), width: "100%" }}
            >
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
                style={{ ...buttonStyle("danger", "md", { fullWidth: true }), width: "100%" }}
              >
                {tr("Delete Account")}
              </button>
            )}
            {accountMsg && <p role="status" style={{ ...labelStyle, textTransform: "none" }}>{accountMsg}</p>}
          </div>
        )}

        {/* Privacy, terms and the copyright live here now, off the lobby (Felix, 13 Dec 2026). */}
        {umbrella && (
          <div data-testid="settings-legal" style={{ paddingTop: 8 }}>
            <DailyLegalFooter />
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === "undefined") return sheet;
  return portalHost ? createPortal(sheet, portalHost) : null;
};

export default SettingsSheet;
