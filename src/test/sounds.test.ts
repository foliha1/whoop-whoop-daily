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

  it("the deal is soft felt pats: one per card as it lands, over a faint bed", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playDeal(9, { startMs: 400, stepMs: 60 });

    // 1 bed + 9 pats. No settle thump and no bright ticks.
    expect(sources.length).toBe(10);
    const starts = sources.map((x) => Math.round(x.started[0] * 1000)).sort((a, b) => a - b);
    const lead = 30; // the audio clock's fixed look-ahead
    // The bed starts 30 ms before the first card lands...
    expect(starts[0]).toBe(400 - 30 + lead);
    // ...and each pat sits on its card's landing (give or take 10 ms), the
    // last one 8 x 60 ms after the first.
    expect(Math.min(...starts.slice(1))).toBeGreaterThanOrEqual(400 + lead - 10);
    expect(Math.max(...starts)).toBeLessThanOrEqual(400 + 480 + 10 + lead);
    expect(Math.max(...starts)).toBeGreaterThanOrEqual(400 + 480 - 10 + lead);
  });

  it("a two-card refill is two pats, and a huge count is capped", async () => {
    const s = await loadSounds();
    s.setSfxEnabled(true);
    s.playDeal(2, { stepMs: 60 });
    expect(sources.length).toBe(1 + 2);
    sources.length = 0;
    await new Promise((r) => setTimeout(r, 300));
    s.playDeal(40, { stepMs: 10 });
    expect(sources.length).toBe(1 + 12);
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
