// Audio-path characterisation. Two behaviours are load-bearing and cannot be
// checked by reading the code: the deal cue must schedule one click per card
// staggered with the visual, and turning SFX off mid-run must silence what is
// already scheduled on the graph (a cue can carry over a second of offsets).

import { beforeEach, describe, expect, it, vi } from "vitest";

interface StubSource {
  started: number[];
  stopped: number[];
  onended: (() => void) | null;
}

const sources: StubSource[] = [];
const gains: { value: number }[] = [];
const ctxs: StubCtx[] = [];

function param() {
  return {
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    cancelScheduledValues: () => {},
  };
}

function makeSource(): StubSource & Record<string, unknown> {
  const s = {
    started: [] as number[],
    stopped: [] as number[],
    onended: null as (() => void) | null,
    buffer: null,
    loop: false,
    type: "sine",
    frequency: param(),
    connect: () => {},
    start(at: number) { s.started.push(at); },
    stop(at?: number) { s.stopped.push(at ?? -1); },
  };
  sources.push(s as unknown as StubSource);
  return s as unknown as StubSource & Record<string, unknown>;
}

class StubCtx {
  state = "running";
  currentTime = 0;
  sampleRate = 48000;
  destination = {};
  suspendedCount = 0;
  resumedCount = 0;
  createGain() {
    const g = { gain: param(), connect: () => {} };
    gains.push(g.gain as unknown as { value: number });
    return g;
  }
  createBiquadFilter() {
    return { type: "bandpass", frequency: param(), Q: { value: 1 }, connect: () => {} };
  }
  createBuffer(_ch: number, len: number) {
    const data = new Float32Array(len);
    return { getChannelData: () => data, sampleRate: this.sampleRate };
  }
  createBufferSource() { return makeSource(); }
  createOscillator() { return makeSource(); }
  suspend() { this.suspendedCount++; this.state = "suspended"; return Promise.resolve(); }
  resume() { this.resumedCount++; this.state = "running"; return Promise.resolve(); }
  constructor() { ctxs.push(this); }
}

async function loadSounds() {
  vi.resetModules();
  sources.length = 0;
  gains.length = 0;
  ctxs.length = 0;
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = StubCtx;
  return await import("@/lib/sounds");
}

describe("audio cues", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("schedules one landing click per dealt card, one stagger apart", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playDeal(9, { startMs: 400, stepMs: 60 });

    // Each card is a texture plus a body 12 ms later. The textures start 60 ms
    // apart from the first landing (the audio clock adds a small fixed
    // look-ahead, so times are compared to the first click).
    const starts = [...new Set(sources.flatMap((x) => x.started))]
      .map((t) => Math.round(t * 1000))
      .sort((a, b) => a - b);
    const first = Math.min(...starts);
    expect(first).toBeGreaterThanOrEqual(400);
    expect(first).toBeLessThan(450);
    const rel = starts.map((t) => t - first);
    for (let i = 0; i < 9; i++) {
      expect(rel).toContain(i * 60);
      expect(rel).toContain(i * 60 + 12);
    }
    expect(Math.max(...rel)).toBe(8 * 60 + 12);
  });

  it("a refill of two cards clicks twice, and a huge count is capped", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playDeal(2, { stepMs: 60 });
    const two = [...new Set(sources.flatMap((x) => x.started).map((t) => Math.round(t * 1000)))].sort((a, b) => a - b);
    const rel = two.map((t) => t - two[0]);
    expect(rel).toEqual([0, 12, 60, 72]);
    sources.length = 0;
    await new Promise((r) => setTimeout(r, 300));
    s.playDeal(40, { stepMs: 10 });
    const capped = new Set(sources.flatMap((x) => x.started).map((t) => Math.round(t * 1000)));
    expect(capped.size).toBeLessThanOrEqual(12 * 2);
  });

  it("collapses a repeated deal cue inside the dedupe window", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playDeal(9, { startMs: 900 });
    const first = sources.length;
    s.playDeal(9, { startMs: 900 });
    expect(sources.length).toBe(first);
  });

  it("silences already-scheduled audio when SFX are turned off mid-run", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playDeal(9, { startMs: 900 });
    s.playDiceRoll();
    expect(sources.length).toBeGreaterThan(0);
    const scheduled = sources.length;

    s.setSfxEnabled(false);
    // Every scheduled source is stopped, not just left to ring out.
    expect(sources.filter((x) => x.stopped.length > 0).length).toBe(scheduled);
    // And the master bus is cut, so nothing already ramping stays audible.
    expect(gains.some((g) => g.value === 0)).toBe(true);

    // Nothing new is scheduled while disabled.
    const after = sources.length;
    s.playCorrect();
    s.playFlip();
    expect(sources.length).toBe(after);
  });

  it("suspends audio when the app is hidden and resumes when it returns", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playFlip();
    expect(ctxs.length).toBe(1);
    const ctx = ctxs[0];

    const setHidden = (hidden: boolean) => {
      vi.spyOn(document, "visibilityState", "get").mockReturnValue(hidden ? "hidden" : "visible");
      document.dispatchEvent(new Event("visibilitychange"));
      vi.restoreAllMocks();
    };

    setHidden(true);
    expect(ctx.suspendedCount).toBe(1);

    setHidden(false);
    // The wake path resumes a context it suspended.
    expect(ctx.resumedCount).toBeGreaterThanOrEqual(1);

    // A second hidden/visible cycle keeps working.
    setHidden(true);
    expect(ctx.suspendedCount).toBe(2);
  });
});
