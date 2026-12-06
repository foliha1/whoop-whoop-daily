import React from "react";
import { createPortal } from "react-dom";
import { usePortalHost } from "@/hooks/usePortalHost";

/** Renders children into a stable body-level host so position:fixed overlays
    escape FitColumn's scaled/transformed column and cover the full screen. */
export const BodyPortal: React.FC<{ name: string; children: React.ReactNode }> = ({ name, children }) => {
  const host = usePortalHost(name);
  return host ? createPortal(children, host) : null;
};
