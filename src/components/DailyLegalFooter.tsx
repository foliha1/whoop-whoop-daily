import React from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { COLORS, FONT_FAMILY_UI, FONT_WEIGHT_UI, SPACE } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

const CONTACT = "hello@whoop-whoop.com";
const INSTAGRAM = "https://www.instagram.com/whoop.whoop.game/";

const textBase: React.CSSProperties = {
  fontFamily: FONT_FAMILY_UI,
  fontWeight: FONT_WEIGHT_UI,
  fontSize: 11,
  lineHeight: 1.2,
  color: COLORS.inkMuted,
};

const linkStyle: React.CSSProperties = {
  ...textBase,
  textDecoration: "none",
  borderBottom: `1px solid ${COLORS.inkMuted}`,
  paddingBottom: 1,
};

/** Quiet shared footer: legal links, contact and the studio copyright. */
const DailyLegalFooter: React.FC = () => {
  // The settings sheet can render outside the router (in-game portals, tests): plain links there.
  const routed = useInRouterContext();
  const L: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) =>
    routed ? <Link to={to} style={linkStyle}>{children}</Link> : <a href={to} style={linkStyle}>{children}</a>;
  return (
  <footer
    style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: SPACE[8],
      opacity: 0.85,
    }}
  >
    <nav
      aria-label={tr("Footer")}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: SPACE[4],
      }}
    >
      <L to="/about">{tr("About")}</L>
      <a href={INSTAGRAM} target="_blank" rel="noreferrer" style={linkStyle}>Instagram</a>
      <L to="/privacy">{tr("Privacy")}</L>
      <L to="/terms">{tr("Terms")}</L>
      <L to="/faq">FAQ</L>
      <a href={`mailto:${CONTACT}`} style={linkStyle}>{CONTACT}</a>
    </nav>
    <span style={textBase}>©2026 Oleeha & Co.</span>
  </footer>
  );
};

export default DailyLegalFooter;
