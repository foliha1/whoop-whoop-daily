import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// jsdom has no ResizeObserver; the daily shape rule measures its band with one.
if (!("ResizeObserver" in globalThis)) {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;
}

// Holiday Snow turns itself on every December. Pin it off for the suite so
// classic-palette tests don't depend on the calendar; snowSkin.test.ts turns
// it on explicitly.
try {
  const now = new Date();
  const season = now.getMonth() === 11 ? now.getFullYear() : now.getMonth() === 0 && now.getDate() === 1 ? now.getFullYear() - 1 : null;
  if (season !== null) window.localStorage.setItem("ww-skin-snow", `${season}:off`);
} catch {
  /* no storage: the skin reads as on, and only in December */
}
