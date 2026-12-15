// ============================================================================
// Pop-ups grow out of the thing you tapped (Felix, 15 Dec 2026, from the
// xando.space study: "a pill that becomes its own panel").
//
// Every modal panel here uses .ww-ui-modal-panel. Rather than thread a button
// ref through every caller, this remembers where the last press landed and,
// when a modal panel appears right after it, points the panel's
// transform-origin at that spot and switches it to the grow entrance
// (data-grow): it swells out from the button and, when it closes with its own
// exit, shrinks back into it.
//
// Skipped: panels that are not inside a dialog (in-page cards such as the Solo
// start card), presses older than PRESS_WINDOW_MS (the panel came from
// something else), presses on elements that have since left the page (a
// screen change happened in between), and reduced motion.
// ============================================================================

import { prefersReducedMotion } from "@/lib/motion";

/** A panel that appears this long after a press counts as opened by it. */
const PRESS_WINDOW_MS = 700;
const PANEL = ".ww-ui-modal-panel";
const DIALOG = '[role="dialog"], [aria-modal="true"]';

let last: { x: number; y: number; el: Element; t: number } | null = null;
let installed = false;

/** Where the last press landed, if it was within `withinMs`. */
export function lastPressPoint(withinMs = PRESS_WINDOW_MS): { x: number; y: number } | null {
  if (!last || performance.now() - last.t > withinMs) return null;
  return { x: last.x, y: last.y };
}

function grow(panel: HTMLElement): void {
  if (!last || panel.dataset.grow) return;
  if (performance.now() - last.t > PRESS_WINDOW_MS) return;
  if (!last.el.isConnected || panel.contains(last.el)) return;
  if (!panel.closest(DIALOG) && !panel.matches(DIALOG)) return;
  if (prefersReducedMotion()) return;
  // The panel may already be scaled by its first entrance frame: take its
  // centre from the box and its true size from the layout.
  const r = panel.getBoundingClientRect();
  const w = panel.offsetWidth;
  const h = panel.offsetHeight;
  if (!w || !h) return;
  const left = r.left + r.width / 2 - w / 2;
  const top = r.top + r.height / 2 - h / 2;
  panel.style.transformOrigin = `${(last.x - left).toFixed(1)}px ${(last.y - top).toFixed(1)}px`;
  panel.dataset.grow = "true";
}

function scan(node: Node): void {
  if (!(node instanceof HTMLElement)) return;
  if (node.matches(PANEL)) grow(node);
  node.querySelectorAll<HTMLElement>(PANEL).forEach(grow);
}

export function installGrowFromPress(): void {
  if (installed || typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  installed = true;
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target instanceof Element) last = { x: e.clientX, y: e.clientY, el: e.target, t: performance.now() };
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const el = document.activeElement;
      if (!el || el === document.body) return;
      const r = el.getBoundingClientRect();
      last = { x: r.left + r.width / 2, y: r.top + r.height / 2, el, t: performance.now() };
    },
    true,
  );
  // Runs before the browser paints the new panel, so its first frame is
  // already the grow entrance.
  new MutationObserver((records) => {
    if (!last) return;
    for (const rec of records) rec.addedNodes.forEach(scan);
  }).observe(document.body, { childList: true, subtree: true });
}
