// ============================================================================
// Night mode dither: one 128 px tile of random single-shade specks, each
// almost invisible (alpha ~2-4 %), tiled over the whole screen in night mode
// by html[data-theme="night"] body::before (index.css). On dark colours a soft
// shadow, glow or fade only has a few shades to step through, and phones show
// those steps as rings (banding); the specks break the steps up so gradients
// read smooth. Made once at boot, then it is a static image: nothing redraws.
// ============================================================================

export function installNightDither(): void {
  if (typeof document === "undefined") return;
  try {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      // Half the specks a touch lighter, half a touch darker, the rest clear.
      const r = Math.random();
      if (r < 0.25) { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 6 + Math.floor(Math.random() * 5); }
      else if (r < 0.5) { d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = 8 + Math.floor(Math.random() * 6); }
    }
    ctx.putImageData(img, 0, 0);
    document.documentElement.style.setProperty("--ww-dither", `url(${c.toDataURL("image/png")})`);
  } catch {
    /* no canvas (tests, very old browsers): night mode simply has no dither */
  }
}
