import React from "react";
import { BUTTON_PALETTE, FONT_FAMILY_UI, FONT_WEIGHT, SPACE, textStyle } from "@/lib/tokens";
import { tr } from "@/lib/i18n";

/**
 * The "Archive" chip that marks a replayed past Daily: in the status bar
 * during play, on the start card and on the results. Same size as the Intense
 * bonus chip (22px, radius 4, Geist 13px), ink fill (black by day, cream at night).
 */
const ArchiveTag: React.FC<{ mobile?: boolean; style?: React.CSSProperties }> = ({ style }) => (
  <span
    data-testid="archive-tag"
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      height: 22,
      padding: `0 ${SPACE[3]}px`,
      borderRadius: 4,
      boxSizing: "border-box",
      fontFamily: FONT_FAMILY_UI,
      fontWeight: FONT_WEIGHT.medium,
      fontStyle: "normal",
      fontSize: 13,
      lineHeight: 1,
      letterSpacing: "0.04em",
      whiteSpace: "nowrap",
      background: BUTTON_PALETTE.ink.bg,
      color: BUTTON_PALETTE.ink.fg,
      ...style,
    }}
  >
    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="3.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2.8 6v6.2c0 .7.5 1.3 1.2 1.3h8c.7 0 1.2-.6 1.2-1.3V6M6.2 9h3.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
    {tr("Daily Archive")}
  </span>
);

export default ArchiveTag;

/**
 * The black "Daily Archive" strip joined to the top of the gameplay status bar
 * (Felix's mock, 13 Dec 2026). Ink fill, cream text (flips at night).
 */
export const ArchiveCap: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => (
  <div
    data-testid="archive-gameplay-tag"
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: SPACE[3],
      height: mobile ? 40 : 44,
      borderRadius: "6px 6px 0 0",
      background: BUTTON_PALETTE.ink.bg,
      color: BUTTON_PALETTE.ink.fg,
      ...textStyle("control", mobile),
      lineHeight: 1,
      whiteSpace: "nowrap",
    }}
  >
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="3.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.8 6v6.2c0 .7.5 1.3 1.2 1.3h8c.7 0 1.2-.6 1.2-1.3V6M6.2 9h3.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
    {tr("Daily Archive")}
  </div>
);
