import React from "react";
import { tr, type Vars } from "@/lib/i18n";

/**
 * tr() for copy with bold parts: **double stars** in the English key (and in its
 * Spanish entry) become <strong>. Lets a sentence keep its emphasis in any
 * language without splitting it into fragments that translate badly.
 */
export function trRich(en: string, vars?: Vars, strongStyle?: React.CSSProperties): React.ReactNode {
  const parts = tr(en, vars).split("**");
  return parts.map((part, i) => (i % 2 === 1 ? <strong key={i} style={strongStyle}>{part}</strong> : <React.Fragment key={i}>{part}</React.Fragment>));
}
