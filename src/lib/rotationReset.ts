// ============================================================================
// Rotation reset: after a phone turns to landscape and back, iOS Safari can
// leave the page zoomed in a little or scrolled off its origin. The screen
// then paints in one place while taps land in another, so buttons and cards
// stop lining up with your finger.
//
// Each time the screen width changes (a rotation), once it has settled:
//   1. If the page is zoomed, briefly cap the zoom at 1 so Safari snaps back,
//      then restore the viewport tag so pinch zoom still works.
//   2. Scroll the page back to where it may legally be: the top on locked
//      game screens (html/body are position: fixed there), otherwise the
//      current spot clamped to the page, with no sideways offset.
// Nothing runs on ordinary resizes such as the keyboard opening.
// ============================================================================

const SETTLE_MS = [0, 250, 600];

function settle() {
  const vv = window.visualViewport;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (vv && meta && Math.abs(vv.scale - 1) > 0.01 && !/maximum-scale/.test(meta.content)) {
    const original = meta.content;
    meta.content = `${original}, maximum-scale=1`;
    window.setTimeout(() => { meta.content = original; }, 300);
  }

  const locked = document.body.classList.contains("ww-locked");
  const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const y = locked ? 0 : Math.min(window.scrollY, maxY);
  if (window.scrollX !== 0 || window.scrollY !== y) window.scrollTo(0, y);
}

export function installRotationReset() {
  if (typeof window === "undefined") return;
  let lastWidth = window.innerWidth;
  let timers: number[] = [];

  const onChange = () => {
    const w = window.innerWidth;
    if (w === lastWidth) return;
    lastWidth = w;
    timers.forEach((t) => window.clearTimeout(t));
    timers = SETTLE_MS.map((ms) => window.setTimeout(settle, ms));
  };

  window.addEventListener("resize", onChange);
  window.addEventListener("orientationchange", () => {
    // orientationchange fires before the new size is known; check again
    // once the resize lands.
    window.setTimeout(onChange, 100);
  });
  window.visualViewport?.addEventListener("resize", onChange);
}
