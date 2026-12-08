import { useEffect, useState } from "react";

/** Live CSS media query, so layouts can tighten on short phones and sideways phones. */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => (typeof window === "undefined" ? false : window.matchMedia(query).matches));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return on;
}

/** Sideways phones: the How to Play demos switch to two columns. */
export const LANDSCAPE_SHORT_QUERY = "(orientation: landscape) and (max-height: 540px)";
/** Short phones: the demos tighten their spacing so nothing needs scrolling. */
export const SHORT_QUERY = "(max-height: 700px)";
