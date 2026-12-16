import { THEME_MP3, THEME_OGG } from "@/lib/assetUrls";
import { SPOOK_AT_LOAD } from "@/lib/skin";
import { afterFirstContent } from "@/lib/deferredWork";
import spookDailyMp3 from "@/assets/spook/theme-daily.mp3?url";
import spookClassicMp3 from "@/assets/spook/theme-classic.mp3?url";
import spookHowToMp3 from "@/assets/spook/theme-how-to-play.mp3?url";
import spookDailyOgg from "@/assets/spook/theme-daily.ogg?url";
import spookClassicOgg from "@/assets/spook/theme-classic.ogg?url";
import spookHowToOgg from "@/assets/spook/theme-how-to-play.ogg?url";
// Synthesized audio effects + persisted settings.
//
// Every effect is built at play time from Web Audio nodes — there are no
// recorded effect files any more. The technique: physical sounds are filtered
// noise, not pitch. Each cue is a short white-noise burst shaped by a filter
// and a fast gain envelope, with a tuned oscillator only where a real object
// would resonate (the wood knock in `correct`, the body under `whoop`).
//
// Every effect jitters its filter frequency, decay and level slightly, so a
// repeated tap never sounds like the same sample twice.
//
// Two independent flags: sfxEnabled controls the effect functions; musicEnabled
// controls the background theme (real recordings; each screen passes its own
// track to startTheme, defaulting to the Daily's theme).
// Both persist to localStorage so a refresh preserves the user's choice.
//
// unlockAudio() must be called from a user gesture — it resumes the context and
// starts the theme if a screen has asked for it.





let audioCtx: AudioContext | null = null;

const SFX_KEY = "ww_sfx_enabled";
const MUSIC_KEY = "ww_music_enabled";

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    // Only an explicit "false" silences things — a stale or malformed value
    // must never mute the app.
    return raw !== "false";
  } catch { return fallback; }
}
function writeFlag(key: string, value: boolean) {
  try { localStorage.setItem(key, value ? "true" : "false"); } catch { /* ignore */ }
}

let sfxEnabled = readFlag(SFX_KEY, true);
let musicEnabled = readFlag(MUSIC_KEY, true);

export function getSfxEnabled(): boolean { return sfxEnabled; }
export function setSfxEnabled(value: boolean): void {
  sfxEnabled = value;
  writeFlag(SFX_KEY, value);
  // Effects are scheduled ahead of time (a cue can carry offsets of a second
  // or more), so flipping the flag off must also silence what is already on
  // the graph. The master bus is cut to zero immediately and every scheduled
  // source is stopped; turning it back on restores unity gain.
  if (!value) silenceSfxNow();
  else if (sfxBus) sfxBus.gain.value = 1;
}
export function getMusicEnabled(): boolean { return musicEnabled; }
export function setMusicEnabled(value: boolean): void {
  musicEnabled = value;
  writeFlag(MUSIC_KEY, value);
  // Honour the flag live, with no remount: off stops and drops the element, on
  // starts again when the current screen still wants music.
  applyAudioSession();
  if (!value) { killTheme(); stopKeepAlive(); }
  else if (themeDesired) startTheme(themeUrl);
}

// Back-compat wrappers — GameWindow (solo) uses these. `muted` is the inverse
// of sfxEnabled.
export function setMuted(value: boolean): void { setSfxEnabled(!value); }
export function isMuted(): boolean { return !sfxEnabled; }

// Master sound toggle — both effects and theme music.
export function getSoundEnabled(): boolean { return sfxEnabled && musicEnabled; }
export function setSoundEnabled(value: boolean): void {
  setSfxEnabled(value);
  setMusicEnabled(value);
}

/**
 * The context is created lazily and reused. Safari (and older iOS webviews)
 * only expose `webkitAudioContext`, and constructing one can throw when the
 * page has no audio permission at all — in that case every cue becomes a
 * no-op instead of an exception.
 */
type CtxCtor = new (options?: AudioContextOptions) => AudioContext;
function ctxCtor(): CtxCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: CtxCtor; webkitAudioContext?: CtxCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function getCtx(): AudioContext {
  if (!audioCtx) {
    const Ctor = ctxCtor();
    if (!Ctor) throw new Error("no AudioContext");
    audioCtx = new Ctor({ latencyHint: "interactive" });
  }
  return audioCtx;
}

/**
 * iOS reports `"interrupted"` (not `"suspended"`) after a phone call, Siri or
 * a screen lock, and the graph stays silent until something resumes it. Treat
 * anything other than `"running"` as needing a resume.
 */
function needsResume(ctx: AudioContext): boolean {
  return ctx.state !== "running";
}

/** Runs `fn` once the context is running; resumes first when it is not. */
function whenRunning(ctx: AudioContext, fn: () => void): void {
  if (!needsResume(ctx)) { fn(); return; }
  void Promise.resolve(ctx.resume()).then(fn, fn);
}


// ---------------------------------------------------------------------------
// Mix balance — one place to tune every effect's level
// ---------------------------------------------------------------------------

type ClipName =
  | "flip"
  | "deal"
  | "dice"
  | "correct"
  | "wrong"
  | "whoop"
  | "peek"
  | "reveal"
  | "start"
  | "select"
  | "dieLand"
  | "tick"
  | "deselect"
  | "roundAdvance"
  | "subscribed"
  | "confirm"
  | "dieGrab"
  | "dieToss";

/**
 * Single place to tune the mix. `correct` is the loudest thing in the app.
 *
 * These numbers were set by measuring each cue's real output peak (filtered
 * noise loses a lot of energy in the bandpass, so the raw levels inside the
 * effects are not comparable). Each gain is scaled so the cue hits its
 * intended peak, keeping the old hierarchy: correct loudest, flip and deal
 * near-subliminal.
 */
export const CLIP_GAIN: Record<ClipName, number> = {
  flip: 0.197,
  deal: 0.191,
  dice: 0.243,
  wrong: 0.248,
  whoop: 0.263,
  correct: 0.327,
  peek: 0.245,
  reveal: 0.176,
  start: 0.24,
  select: 0.166,
  dieLand: 0.164,
  tick: 0.176,
  deselect: 0.127,
  roundAdvance: 0.363,
  subscribed: 0.422,
  confirm: 0.25,
  dieGrab: 0.17,
  dieToss: 0.2,
};



// ---------------------------------------------------------------------------
// Master effect bus
//
// Every cue connects here instead of straight to the destination, so a mid-run
// `sfxEnabled = false` can cut all sound on the spot — including the tails of
// cues whose envelopes were already scheduled. Nodes register themselves so
// they can be stopped as well as muted (a stopped source frees itself).
// ---------------------------------------------------------------------------

let sfxBus: GainNode | null = null;
const liveSources = new Set<AudioScheduledSourceNode>();

function getBus(ctx: AudioContext): GainNode {
  if (!sfxBus) {
    sfxBus = ctx.createGain();
    sfxBus.gain.value = sfxEnabled ? 1 : 0;
    sfxBus.connect(ctx.destination);
  }
  return sfxBus;
}

/** Registers a scheduled source so it can be killed when SFX are disabled. */
function track(src: AudioScheduledSourceNode): void {
  liveSources.add(src);
  src.onended = () => { liveSources.delete(src); };
}

function silenceSfxNow(): void {
  try {
    if (sfxBus) sfxBus.gain.value = 0;
    liveSources.forEach((src) => { try { src.stop(); } catch { /* ignore */ } });
    liveSources.clear();
  } catch { /* never throw from audio */ }
}

/**
 * Test/instrumentation hook. When `window.__WW_SFX_LOG` is an array, every cue
 * appends `{ name, t }` (t = performance.now() at the moment the cue fires).
 * Costs nothing in production: the array only exists if a harness made it.
 */
function logCue(name: ClipName, detail?: number[]): void {
  try {
    const log = (window as unknown as {
      __WW_SFX_LOG?: { name: string; t: number; detail?: number[] }[];
    }).__WW_SFX_LOG;
    if (Array.isArray(log)) log.push({ name, t: performance.now(), detail });
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// iPhone silent switch
//
// iOS plays Web Audio in the "ambient" session by default, and the ring/silent
// switch mutes that session completely. Every sound in the game (the music
// too) runs through Web Audio, so a player with the switch on heard nothing at
// all. iOS 17+ lets a page pick its session (navigator.audioSession): with
// music on we ask for "playback", which the switch does not mute, like a video
// or a music app. With music off we stay "ambient" so effects mix with the
// player's own music instead of stopping it. Older iOS has no such switch; there
// a silent looping <audio> element, started inside a tap, moves the page into
// the playback session the same way (the trick used by unmute-ios-audio).
// ---------------------------------------------------------------------------

interface AudioSessionLike { type: string }
function audioSession(): AudioSessionLike | null {
  try {
    const nav = navigator as unknown as { audioSession?: AudioSessionLike };
    return nav.audioSession ?? null;
  } catch { return null; }
}

/** The session type the current settings want. */
export function wantedAudioSession(): "playback" | "ambient" {
  return musicEnabled ? "playback" : "ambient";
}

/** Sets navigator.audioSession to match the settings (iOS 17+ Safari). */
function applyAudioSession(): void {
  try {
    const session = audioSession();
    const want = wantedAudioSession();
    if (session && session.type !== want) session.type = want;
  } catch { /* ignore */ }
}

/** iPhone / iPad (including iPadOS that reports itself as a Mac). */
function isIOS(): boolean {
  try {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent || "";
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  } catch { return false; }
}

/** A short silent mono WAV, built once (no file to download). */
let silentUrl: string | null = null;
function silentWavUrl(): string | null {
  if (silentUrl) return silentUrl;
  try {
    const rate = 8000, samples = 800; // 0.1 s
    const buf = new ArrayBuffer(44 + samples * 2);
    const v = new DataView(buf);
    const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + samples * 2, true); str(8, "WAVE");
    str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, samples * 2, true);
    silentUrl = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  } catch { silentUrl = null; }
  return silentUrl;
}

let keepAliveEl: HTMLAudioElement | null = null;

/** Older iOS only: keep a silent element playing so the switch cannot mute us. */
function startKeepAlive(): void {
  if (audioSession() || !isIOS() || !musicEnabled) return;
  if (typeof Audio === "undefined") return;
  try {
    if (!keepAliveEl) {
      const url = silentWavUrl();
      if (!url) return;
      const el = new Audio(url);
      el.loop = true;
      el.preload = "auto";
      el.setAttribute("playsinline", "");
      el.setAttribute("x-webkit-airplay", "deny");
      (el as unknown as { disableRemotePlayback?: boolean }).disableRemotePlayback = true;
      keepAliveEl = el;
    }
    if (keepAliveEl.paused) void Promise.resolve(keepAliveEl.play()).catch(() => { /* next tap retries */ });
  } catch { /* never throw from audio */ }
}

function stopKeepAlive(): void {
  try { keepAliveEl?.pause(); } catch { /* ignore */ }
}

/** True once a user gesture has run through unlockAudio(). */
let audioUnlocked = false;
export function hasAudioUnlocked(): boolean { return audioUnlocked; }

/**
 * iOS only really hands over the audio hardware once a source has been started
 * inside the gesture that resumed the context. Starting a one-sample silent
 * buffer is inaudible and makes the first real cue reliable.
 */
function primeGraph(ctx: AudioContext): void {
  try {
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(getBus(ctx));
    src.start(0);
  } catch { /* ignore */ }
}

// Safe to call repeatedly. Resumes a suspended/interrupted context (browsers
// require a user gesture before audio starts) and starts the theme if one is
// wanted. Only flags success once the context is actually running, so a blocked
// attempt does not stop the next gesture from trying again.
export function unlockAudio(): void {
  // The session first, so the silent switch cannot mute what starts next.
  applyAudioSession();
  startKeepAlive();
  // Music first, and synchronously: a media element only starts if play() is
  // called inside the gesture itself, before any await.
  if (themeDesired) startTheme(themeUrl);
  try {
    const ctx = getCtx();
    primeGraph(ctx);
    const settle = () => {
      if (ctx.state === "running") {
        audioUnlocked = true;
        primeGraph(ctx);
      }
      // A screen that wants music may have asked for it before the gesture.
      if (themeDesired) startTheme(themeUrl);
    };
    if (needsResume(ctx)) void Promise.resolve(ctx.resume()).then(settle, settle);
    else settle();
  } catch { /* ignore — no AudioContext available */ }
}

/**
 * True when a tap should try to bring sound back: the context is missing or not
 * running, the screen wants music that is not playing, or (older iOS) the
 * silent keep-alive element has been paused.
 */
export function audioNeedsGesture(): boolean {
  if (!audioCtx || audioCtx.state !== "running") return true;
  if (themeDesired && musicEnabled && !themeSrc && !(themeEl && !themeEl.paused)) return true;
  if (keepAliveEl && keepAliveEl.paused && musicEnabled) return true;
  return false;
}

/**
 * Site-wide safety net: whatever the user touches unlocks audio, on every
 * route, including screens that never call `unlockAudio()` themselves. The
 * listeners stay attached for the life of the page. Browsers (iOS above all)
 * only let a tap resume audio, and the context is suspended every time the app
 * goes to the background, so the resume on return can be refused. Earlier the
 * listeners were removed after the first success, and a player who left and
 * came back stayed silent until a reload. When nothing needs waking a tap
 * costs one state check.
 */
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  const kinds = ["pointerdown", "touchend", "mousedown", "keydown"] as const;
  const onGesture = () => {
    try { if (audioNeedsGesture()) unlockAudio(); } catch { /* never throw from audio */ }
  };
  kinds.forEach((k) => window.addEventListener(k, onGesture, true));
}


// ---------------------------------------------------------------------------
// Background theme — music, behind musicEnabled, never an effect
//
// A media element's `loop = true` is NOT gapless in Chrome or Safari: the
// element seeks back to 0 and re-buffers, leaving an audible hole at the loop
// point. The theme therefore plays as a decoded AudioBuffer through a looping
// AudioBufferSourceNode — the browser wraps it sample-accurately, so the loop
// is seamless. Leading/trailing encoder padding (MP3 fallback) is trimmed via
// loopStart/loopEnd. A plain <audio> element remains only as the fallback when
// Web Audio or decoding is unavailable. Start and stop are hard cuts unless a
// caller passes a fade (startTheme/stopTheme ThemeFade); the element fallback
// always cuts.
// ---------------------------------------------------------------------------

/** The Daily's theme. `startTheme()` with no argument always means this one. */
const DEFAULT_THEME_FILE = THEME_MP3.daily;
export const DAILY_THEME_FILE = DEFAULT_THEME_FILE;
/** Classic's own tracks, build-hashed from src/assets. */
export const CLASSIC_THEME_FILE = THEME_MP3.classic;
export const HOW_TO_PLAY_THEME_FILE = THEME_MP3.howTo;
/**
 * The loop under live Solo and Together play (3 Dec 2026): the lobby's
 * marimba stripped down, same key and tempo (A minor, 120 BPM, 8 bars).
 */
export const GAMEPLAY_THEME_FILE = THEME_MP3.gameplay;
/** Per-track level under THEME_GAIN: the play loop sits under the lobby. */
const TRACK_GAIN: Record<string, number> = { [GAMEPLAY_THEME_FILE]: 0.8 };
const trackGain = (url: string | null): number => (url ? TRACK_GAIN[url] ?? 1 : 1);
const THEME_GAIN = 0.15;

/** OGG masters, keyed by the MP3 path each screen asks for. */
const OGG_FOR_MP3: Record<string, string> = {
  [DEFAULT_THEME_FILE]: THEME_OGG.daily,
  [CLASSIC_THEME_FILE]: THEME_OGG.classic,
  [HOW_TO_PLAY_THEME_FILE]: THEME_OGG.howTo,
  [GAMEPLAY_THEME_FILE]: THEME_OGG.gameplay,
};

let oggSupport: boolean | null = null;
function canPlayOgg(): boolean {
  if (oggSupport !== null) return oggSupport;
  try {
    const probe = new Audio();
    const verdict = probe.canPlayType('audio/ogg; codecs="vorbis"') || probe.canPlayType("audio/ogg");
    oggSupport = verdict === "probably" || verdict === "maybe";
  } catch { oggSupport = false; }
  return oggSupport;
}

/** Spook Spook: theremin-processed versions, swapped in at load time only. */
const SPOOK_MP3: Record<string, string> = {
  [DEFAULT_THEME_FILE]: spookDailyMp3,
  [CLASSIC_THEME_FILE]: spookClassicMp3,
  [HOW_TO_PLAY_THEME_FILE]: spookHowToMp3,
};
const SPOOK_OGG: Record<string, string> = {
  [DEFAULT_THEME_FILE]: spookDailyOgg,
  [CLASSIC_THEME_FILE]: spookClassicOgg,
  [HOW_TO_PLAY_THEME_FILE]: spookHowToOgg,
};

/** The file actually loaded for a requested track: OGG when decodable. */
export function themeSourceFor(url: string): string {
  const mp3s = SPOOK_AT_LOAD ? SPOOK_MP3 : null;
  const oggs = SPOOK_AT_LOAD ? SPOOK_OGG : OGG_FOR_MP3;
  const ogg = oggs[url];
  if (ogg && canPlayOgg()) return ogg;
  return mp3s?.[url] ?? url;
}

/** The track the current screen wants. */
let themeUrl = DEFAULT_THEME_FILE;
/** The screen wants music, regardless of whether it is audible right now. */
let themeDesired = false;
let themeZoneRelease: number | null = null;


// ---- Web Audio path (seamless) ----
interface LoopBuffer { buffer: AudioBuffer; loopStart: number; loopEnd: number }
const loopBuffers = new Map<string, Promise<LoopBuffer | null>>();
let themeBus: GainNode | null = null;
let themeSrc: AudioBufferSourceNode | null = null;
/** The running source's own level, so it can fade without touching the bus. */
let themeSrcGain: GainNode | null = null;
let themeSrcUrl: string | null = null;
let themeStartedAt = 0;
let themeLoop: LoopBuffer | null = null;
/** Position to resume from after a stop (seconds into the loop). */
let themeOffset = 0;
/** Set when decoding failed: fall back to the media element for that track. */
const elementFallback = new Set<string>();

/** First/last sample above the noise floor — trims encoder padding only. */
function findLoopBounds(buffer: AudioBuffer): { loopStart: number; loopEnd: number } {
  const floor = 1e-4;
  const n = buffer.length;
  let first = n, last = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    let i = 0;
    while (i < first && Math.abs(d[i]) < floor) i++;
    first = Math.min(first, i);
    let j = n - 1;
    while (j > last && Math.abs(d[j]) < floor) j--;
    last = Math.max(last, j);
  }
  if (last <= first) return { loopStart: 0, loopEnd: buffer.duration };
  return { loopStart: first / buffer.sampleRate, loopEnd: (last + 1) / buffer.sampleRate };
}

let musicGate: Promise<void> | null = null;
function musicFetchAllowed(): Promise<void> {
  if (!musicGate) {
    musicGate =
      typeof window === "undefined" || typeof PerformanceObserver === "undefined"
        ? Promise.resolve()
        : new Promise<void>((resolve) => { afterFirstContent(resolve); });
  }
  return musicGate;
}

function loadLoop(url: string): Promise<LoopBuffer | null> {
  const cached = loopBuffers.get(url);
  if (cached) return cached;
  const p = (async () => {
    try {
      const ctx = getCtx();
      const res = await fetch(themeSourceFor(url), { cache: "force-cache" });
      if (!res.ok) throw new Error("fetch failed");
      const data = await res.arrayBuffer();
      const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
        const r = ctx.decodeAudioData(data, resolve, reject);
        if (r && typeof (r as Promise<AudioBuffer>).then === "function") {
          (r as Promise<AudioBuffer>).then(resolve, reject);
        }
      });
      return { buffer, ...findLoopBounds(buffer) };
    } catch {
      elementFallback.add(url);
      loopBuffers.delete(url);
      return null;
    }
  })();
  loopBuffers.set(url, p);
  return p;
}

function getThemeBus(ctx: AudioContext): GainNode {
  if (!themeBus) {
    themeBus = ctx.createGain();
    themeBus.gain.value = THEME_GAIN;
    themeBus.connect(ctx.destination);
  }
  return themeBus;
}

function startBufferLoop(ctx: AudioContext, loop: LoopBuffer, fadeSec = 0): void {
  if (themeSrc) return;
  const src = ctx.createBufferSource();
  src.buffer = loop.buffer;
  src.loop = true;
  src.loopStart = loop.loopStart;
  src.loopEnd = loop.loopEnd;
  const g = ctx.createGain();
  const level = trackGain(themeUrl);
  if (fadeSec > 0) {
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(level, ctx.currentTime + fadeSec);
  } else {
    g.gain.value = level;
  }
  src.connect(g);
  g.connect(getThemeBus(ctx));
  themeSrcGain = g;
  const span = loop.loopEnd - loop.loopStart;
  const offset = loop.loopStart + (span > 0 ? themeOffset % span : 0);
  src.start(0, offset);
  themeSrc = src;
  themeSrcUrl = themeUrl;
  themeLoop = loop;
  themeStartedAt = ctx.currentTime - (offset - loop.loopStart);
}

/**
 * Stop the buffer loop, remembering where it was (keepPosition) or not.
 * With fadeSec the old source fades out on its own while a new one may
 * already be starting, so a track change can crossfade.
 */
function stopBufferLoop(keepPosition: boolean, fadeSec = 0): void {
  if (!themeSrc) { if (!keepPosition) themeOffset = 0; return; }
  const src = themeSrc;
  const g = themeSrcGain;
  try {
    if (keepPosition && audioCtx && themeLoop) {
      const span = themeLoop.loopEnd - themeLoop.loopStart;
      themeOffset = span > 0 ? (audioCtx.currentTime - themeStartedAt) % span : 0;
    } else {
      themeOffset = 0;
    }
    if (fadeSec > 0 && audioCtx && g) {
      const now = audioCtx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + fadeSec);
      src.stop(now + fadeSec + 0.05);
      src.onended = () => { try { src.disconnect(); g.disconnect(); } catch { /* ignore */ } };
    } else {
      src.stop();
      src.disconnect();
      g?.disconnect();
    }
  } catch { /* ignore */ }
  themeSrc = null;
  themeSrcGain = null;
  themeSrcUrl = null;
}

// ---- Media element fallback ----
let themeEl: HTMLAudioElement | null = null;

function makeThemeEl(url: string, volume: number): HTMLAudioElement {
  const el = new Audio(themeSourceFor(url));
  el.loop = true;
  el.preload = "auto";
  el.volume = volume;
  el.setAttribute("playsinline", "");
  return el;
}

function playElement(): void {
  if (typeof Audio === "undefined") return;
  try {
    if (!themeEl) themeEl = makeThemeEl(themeUrl, THEME_GAIN);
    themeEl.volume = THEME_GAIN;
    void Promise.resolve(themeEl.play()).catch(() => { /* retried on next gesture */ });
  } catch { /* never throw from audio */ }
}

/**
 * Begin fetching and decoding a screen's theme before anything wants to hear
 * it, so the first note is not waiting on the download. Never plays.
 */
export function prewarmTheme(trackUrl?: string): void {
  const url = trackUrl ?? DEFAULT_THEME_FILE;
  if (!ctxCtor()) return;
  void musicFetchAllowed().then(() => loadLoop(url));
}

/** Optional fades for the theme, in ms. Web Audio path only; the element fallback cuts. */
export interface ThemeFade { fadeInMs?: number; fadeOutMs?: number }

/**
 * Start the looping theme at full level. Playback waits for a gesture to have
 * unlocked audio; unlockAudio() retries it. Never restarts a running loop.
 * `fadeInMs` fades the new track in; on a track change `fadeOutMs` fades the
 * old one out at the same time (a crossfade). Both default to a hard cut.
 */
export function startTheme(trackUrl?: string, fade: ThemeFade = {}): void {
  if (themeZoneRelease !== null) {
    window.clearTimeout(themeZoneRelease);
    themeZoneRelease = null;
  }
  const next = trackUrl ?? DEFAULT_THEME_FILE;
  themeDesired = true;
  if (next !== themeUrl) {
    themeUrl = next;
    killTheme((fade.fadeOutMs ?? 0) / 1000);
  }
  if (!musicEnabled) return;
  if (themeSrc && themeSrcUrl === themeUrl) return;

  let ctx: AudioContext | null = null;
  try { ctx = ctxCtor() && !elementFallback.has(themeUrl) ? getCtx() : null; } catch { ctx = null; }
  if (!ctx) { playElement(); return; }

  applyAudioSession();
  const wanted = themeUrl;
  const c = ctx;
  // The track is a few hundred KB. Fetch it once the page has painted (or on
  // the first tap, which is also when playback can start), so it never
  // competes with the page's own code and images on a slow connection.
  void musicFetchAllowed().then(() => loadLoop(wanted)).then((loop) => {
    if (!themeDesired || !musicEnabled || themeUrl !== wanted) return;
    if (!loop) { playElement(); return; }
    whenRunning(c, () => {
      if (c.state !== "running") return; // no gesture yet: retried on the next one
      if (!themeDesired || !musicEnabled || themeUrl !== wanted) return;
      try { startBufferLoop(c, loop, (fade.fadeInMs ?? 0) / 1000); } catch { /* never throw from audio */ }
    });
  });
}

/** Stop and drop the running loop right now (used when switching tracks). */
function killTheme(fadeSec = 0): void {
  stopBufferLoop(false, fadeSec);
  try { themeEl?.pause(); } catch { /* ignore */ }
  themeEl = null;
}

/** Stop the theme (a hard cut unless `fadeOutMs`). Resumes from the same spot later. */
export function stopTheme(fade: ThemeFade = {}): void {
  if (themeZoneRelease !== null) {
    window.clearTimeout(themeZoneRelease);
    themeZoneRelease = null;
  }
  themeDesired = false;
  stopBufferLoop(true, (fade.fadeOutMs ?? 0) / 1000);
  try { themeEl?.pause(); } catch { /* ignore */ }
}

/** Enter a route-level music zone without restarting an already-running loop. */
export function enterThemeZone(trackUrl?: string): void {
  startTheme(trackUrl);
}

/**
 * Leave a route-level music zone after the route transition has had time to
 * mount its destination. Entering another music screen cancels this release,
 * preserving the same source and playback position.
 */
export function leaveThemeZone(delayMs = 300): void {
  if (themeZoneRelease !== null) window.clearTimeout(themeZoneRelease);
  themeZoneRelease = window.setTimeout(() => {
    themeZoneRelease = null;
    stopTheme();
  }, delayMs);
}

// iOS suspends (or "interrupts") the AudioContext when the page is backgrounded,
// a call comes in or the screen locks, and never resumes it on return, so the
// theme stays silent until some unrelated cue happens to wake the graph. Resume
// explicitly on the way back — from every signal a browser might give us — and
// restart the loop when the current screen still wants music.
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  const wake = () => {
    try {
      if (themeDesired && musicEnabled) startTheme(themeUrl);
      const ctx = audioCtx;
      if (!ctx) return;
      whenRunning(ctx, () => {
        if (ctx.state === "running" && sfxBus && sfxEnabled) sfxBus.gain.value = 1;
      });
    } catch { /* never throw from audio */ }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") wake();
  });
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
  }

  // Sleep when the app leaves the foreground — a tab switch, a minimised
  // window, a locked phone or an app switch. Browsers do not suspend a running
  // Web Audio graph on their own, so the theme would keep playing (and keep
  // the audio session alive) after the user has gone. Suspending the context
  // freezes the clock: the loop source keeps its exact position, and `wake()`
  // resumes everything on the way back. The media-element fallback is paused
  // alongside it and resumes from the same spot.
  const sleep = () => {
    try {
      if (themeEl && !themeEl.paused) themeEl.pause();
      stopKeepAlive();
      const ctx = audioCtx;
      if (ctx && ctx.state === "running") void Promise.resolve(ctx.suspend()).catch(() => {});
    } catch { /* never throw from audio */ }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") sleep();
  });
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", sleep);
  }
}



// ---------------------------------------------------------------------------
// Synthesis primitives
// ---------------------------------------------------------------------------

/** One second of white noise, generated once and reused by every burst. */
let noiseBuffer: AudioBuffer | null = null;
function getNoise(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
}

/** Random number in [a, b). */
function rand(a: number, b: number): number { return a + Math.random() * (b - a); }
/** Multiplicative jitter around 1, e.g. jitter(0.08) → 0.92..1.08. */
function jitter(amount: number): number { return 1 + rand(-amount, amount); }

/**
 * Small forward offset for every scheduled cue. `AudioContext.resume()` is
 * asynchronous: right after a gesture the clock has not advanced yet, so events
 * scheduled at raw `currentTime` land in the past and are silently dropped.
 * Scheduling a hair into the future is inaudible and always lands.
 */
const LEAD = 0.03;

/**
 * Runs a cue against a live context. If the context is still resuming, the cue
 * waits for the resume to land and is then scheduled against the fresh clock.
 */
function run(
  name: ClipName,
  fn: (b: { ctx: AudioContext; t0: number }) => void,
  detail?: number[]
): void {
  if (!sfxEnabled) return;
  logCue(name, detail);
  try {
    const ctx = getCtx();
    if (sfxBus) sfxBus.gain.value = 1;
    const fire = () => {
      if (!sfxEnabled) return;
      // A cue scheduled while the context is still suspended/interrupted lands
      // in a stopped clock and is never heard. Drop it rather than queueing a
      // stale sound that would fire late, out of sync with the animation.
      if (ctx.state !== "running") return;
      try { fn({ ctx, t0: ctx.currentTime + LEAD }); } catch { /* ignore */ }
    };
    whenRunning(ctx, fire);
  } catch { /* ignore — no AudioContext available */ }
}


interface NoiseOpts {
  /** Start time, seconds from now. */
  at?: number;
  /** Burst length in seconds — also the envelope's decay. */
  dur: number;
  /** Peak level before the master gain is applied. */
  level: number;
  filter?: BiquadFilterType;
  freq?: number;
  q?: number;
  /** Attack in seconds; keep tiny for a click. */
  attack?: number;
  /** Optional filter sweep target, for rising/falling textures. */
  freqTo?: number;
}

/** A filtered, enveloped white-noise burst — the workhorse of every effect. */
function noise(ctx: AudioContext, t0: number, master: number, o: NoiseOpts): void {
  const start = t0 + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getNoise(ctx);
  src.loop = true;
  // A random read position keeps the grain different on every hit.
  const readAt = Math.random() * 0.9;

  const biquad = ctx.createBiquadFilter();
  biquad.type = o.filter ?? "bandpass";
  const freq = Math.max(40, Math.min(18000, o.freq ?? 3000));
  biquad.frequency.setValueAtTime(freq, start);
  if (o.freqTo !== undefined) {
    biquad.frequency.exponentialRampToValueAtTime(
      Math.max(40, Math.min(18000, o.freqTo)),
      start + o.dur
    );
  }
  biquad.Q.value = o.q ?? 1;

  const g = ctx.createGain();
  const peak = Math.max(0.0001, o.level * master);
  const attack = o.attack ?? 0.002;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(peak, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + o.dur);

  src.connect(biquad);
  biquad.connect(g);
  g.connect(getBus(ctx));
  track(src);
  src.start(start, readAt);
  src.stop(start + o.dur + 0.02);
}

interface ToneOpts {
  at?: number;
  dur: number;
  level: number;
  freq: number;
  /** Optional glide target. */
  freqTo?: number;
  type?: OscillatorType;
  attack?: number;
}

/** A short enveloped oscillator — only for things that would truly resonate. */
function tone(ctx: AudioContext, t0: number, master: number, o: ToneOpts): void {
  const start = t0 + (o.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, start);
  if (o.freqTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqTo), start + o.dur);
  }
  const g = ctx.createGain();
  const peak = Math.max(0.0001, o.level * master);
  const attack = o.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(peak, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + o.dur);
  osc.connect(g);
  g.connect(getBus(ctx));
  track(osc);
  osc.start(start);
  osc.stop(start + o.dur + 0.02);
}

// ---------------------------------------------------------------------------
// Sound set. "marimba" is the house sound from 3 Dec 2026. "felt" is the set
// before it, kept whole below. Frozen at page load, like the skins: a cue
// never changes voice mid-game.
//
// - Ship the felt set again for everyone: set SOUND_SET_DEFAULT = "felt".
// - Hear it on one device: open any page with ?sounds=felt (this tab only),
//   or set localStorage ww_sound_set = "felt" (sticks). ?sounds=marimba
//   forces the marimba for the tab.
// ---------------------------------------------------------------------------

export type SoundSet = "marimba" | "felt";
export const SOUND_SET_DEFAULT: SoundSet = "marimba";
const SOUND_SET_KEY = "ww_sound_set";

export function soundSetAtLoad(): SoundSet {
  if (typeof window === "undefined") return SOUND_SET_DEFAULT;
  try {
    const q = new URLSearchParams(window.location.search).get("sounds");
    if (q === "felt" || q === "marimba") window.sessionStorage.setItem(SOUND_SET_KEY, q);
    const pick = window.sessionStorage.getItem(SOUND_SET_KEY) ?? window.localStorage.getItem(SOUND_SET_KEY);
    return pick === "felt" || pick === "marimba" ? pick : SOUND_SET_DEFAULT;
  } catch {
    return SOUND_SET_DEFAULT;
  }
}
export const SOUND_SET: SoundSet = soundSetAtLoad();
const FELT = SOUND_SET === "felt";

// ---------------------------------------------------------------------------
// The marimba: one instrument for every cue (Felix, 3 Dec 2026)
//
// The lobby and results themes are a soft-mallet marimba: almost all
// fundamental, overtones 30-50 dB down, a gentle wooden front. Every cue is
// built from that same bar, so effects and music sound like one instrument.
// Each cue keeps its job (when it fires, how long, how loud against the
// others); only the voice changed. Pitches sit in the themes' A minor / C.
//
// - An open bar rings (the musical cues: select, success, whoop, start).
// - A muted bar ("dead stroke": the mallet stays on the bar) is a short
//   wooden "tok" with pitch (the physical cues: deal, flip, die, tick).
// ---------------------------------------------------------------------------

/** Notes, Hz. */
const A2 = 110, C3 = 130.81, D3 = 146.83, E3 = 164.81, F3 = 174.61, G3 = 196, A3 = 220,
  C4 = 261.63, D4 = 293.66, E4 = 329.63,
  G4 = 392, A4 = 440, C5 = 523.25, D5 = 587.33, E5 = 659.26, G5 = 783.99, A5 = 880;

interface BarOpts {
  at?: number;
  level: number;
  /** Muted: the mallet stays down, so the bar stops almost at once. */
  muted?: boolean;
  /** Ring length override, seconds. */
  ring?: number;
  /** Mallet hardness 0..1: how much wooden front and overtone. */
  hard?: number;
}

/**
 * One marimba bar. A sine fundamental with a slow-ish 2 ms front, the bar's
 * 4th-harmonic overtone (~-24 dB) and a faint 10th that die fast, and a tiny
 * lowpassed mallet contact. Low bars ring longer than high ones.
 */
function bar(ctx: AudioContext, t0: number, master: number, freq: number, o: BarOpts): void {
  const at = o.at ?? 0;
  const hard = o.hard ?? 0.4;
  const f = freq * jitter(0.003);
  const ring = o.ring ?? (o.muted ? 0.07 : 0.9 * Math.sqrt(262 / f));
  tone(ctx, t0, master, { at, dur: ring * jitter(0.06), level: o.level, freq: f, attack: 0.002 });
  tone(ctx, t0, master, { at, dur: 0.06, level: o.level * (0.04 + 0.06 * hard), freq: f * 3.9, attack: 0.001 });
  if (f * 10 < 12000) {
    tone(ctx, t0, master, { at, dur: 0.02, level: o.level * 0.02 * hard, freq: f * 9.9, attack: 0.001 });
  }
  noise(ctx, t0, master, {
    at,
    dur: o.muted ? 0.02 : 0.012,
    level: o.level * (0.12 + 0.25 * hard),
    filter: "lowpass",
    freq: Math.min(4000, f * 3),
    q: 0.7,
    attack: 0.001,
  });
}

/** A marimba roll: soft repeated strikes that swell, the way a marimba holds a note. */
function roll(
  ctx: AudioContext, t0: number, master: number, notes: number[],
  o: { at?: number; dur: number; from: number; to: number; step?: number },
): void {
  const step = o.step ?? 0.045;
  const n = Math.max(1, Math.round(o.dur / step));
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 1 : i / (n - 1);
    const lvl = o.from + (o.to - o.from) * u;
    bar(ctx, t0, master, notes[i % notes.length], {
      at: (o.at ?? 0) + i * step + rand(-0.004, 0.004), level: lvl, ring: 0.25, hard: 0.15,
    });
  }
}

// ---------------------------------------------------------------------------
// Public effects — signatures unchanged
// ---------------------------------------------------------------------------

/** A card turning over: one muted mid bar, a small wooden "tok". */
export function playFlip(): void {
  if (FELT) { feltFlip(); return; }
  run("flip", (b) => bar(b.ctx, b.t0, CLIP_GAIN.flip, E4, { level: 0.6, muted: true, hard: 0.3 }));
}

/** Repeat calls inside this window collapse into the first (a re-render firing twice). */
const DEAL_DEDUPE_MS = 250;
let lastDealAt = 0;
/** Per-card stagger of the deal-in, as in animationTiming.DEAL_STAGGER_MS. */
const DEAL_STEP_DEFAULT_MS = 60;
/** Most cards in one deal: a full 4x3 board. */
const DEAL_MAX_CARDS = 12;
/** The deal walks down these low bars, one per card. */
const DEAL_NOTES = [A3, G3, E3, C3];

/**
 * The deal: one soft muted low bar per card, each landing as that card
 * touches the table, walking gently down and getting a little quieter.
 * (History: felt pats on 3 Dec, a riffle before that, clicks before that.)
 *
 * `count` is how many cards are dealt; `startMs` is when the FIRST card
 * touches down (callers pass DEAL_LAND_MS plus any delay of their own);
 * `stepMs` is the gap between cards, the deal-in stagger (default 60 ms).
 * A two-card refill is a short version of the same sound.
 */
export function playDeal(
  count: number = 1,
  opts: { startMs?: number; stepMs?: number } = {}
): void {
  if (FELT) { feltDeal(count, opts); return; }
  const now = Date.now();
  if (now - lastDealAt < DEAL_DEDUPE_MS) return;
  lastDealAt = now;
  const start = Math.max(0, opts.startMs ?? 0) / 1000;
  const step = Math.max(0, opts.stepMs ?? DEAL_STEP_DEFAULT_MS) / 1000;
  const cards = Math.max(1, Math.min(DEAL_MAX_CARDS, Math.round(count) || 1));
  run("deal", (b) => {
    for (let i = 0; i < cards; i++) {
      bar(b.ctx, b.t0, CLIP_GAIN.deal, DEAL_NOTES[i % DEAL_NOTES.length], {
        at: Math.max(0, start + i * step + rand(-0.008, 0.008)),
        level: 0.5 * Math.max(0.5, 1 - i * 0.05),
        muted: true,
        hard: 0.15,
      });
    }
  });
}

/** Card-select: one short, soft bar, up high. */
export function playSelect(): void {
  if (FELT) { feltSelect(); return; }
  run("select", (b) => bar(b.ctx, b.t0, CLIP_GAIN.select, A4, { level: 0.7, ring: 0.22 }));
}

/** Deselect: the same bar a fourth lower, shorter. Up means picked, down means let go. */
export function playDeselect(): void {
  if (FELT) { feltDeselect(); return; }
  run("deselect", (b) => bar(b.ctx, b.t0, CLIP_GAIN.deselect, E4, { level: 0.6, ring: 0.16 }));
}

/** The Whoop call: an octave leap, low to high, struck firmly. */
export function playWhoopCall(): void {
  if (FELT) { feltWhoopCall(); return; }
  run("whoop", (b) => {
    bar(b.ctx, b.t0, CLIP_GAIN.whoop, A3, { level: 0.8, hard: 0.7, ring: 0.3 });
    bar(b.ctx, b.t0, CLIP_GAIN.whoop, A4, { at: 0.075, level: 0.85, hard: 0.7, ring: 0.5 });
  });
}

/**
 * Success, the warm rising "ta-da" (Felix's pick "A", 3 Dec 2026) on the
 * marimba: C5, E5, G5, timed to the great-match treatment (ww-great-*, 1 s):
 * the squash at 0 ms, the pop starting at 133 ms, the pop nearly full at
 * 250 ms (the top note, with a soft low C under it). The bars ring out as
 * the card drops and fades.
 */
export function playCorrect(): void {
  if (FELT) { feltCorrect(); return; }
  run("correct", (b) => {
    const g = CLIP_GAIN.correct;
    bar(b.ctx, b.t0, g, C5, { level: 0.55 });
    bar(b.ctx, b.t0, g, E5, { at: 0.133, level: 0.55 });
    bar(b.ctx, b.t0, g, G5, { at: 0.25, level: 0.6, ring: 0.8 });
    bar(b.ctx, b.t0, g, C4, { at: 0.25, level: 0.35, ring: 0.9, hard: 0.1 });
  });
}

/** Wrong: two muted low bars stepping down, a soft "uh-oh". */
export function playWrong(): void {
  if (FELT) { feltWrong(); return; }
  run("wrong", (b) => {
    bar(b.ctx, b.t0, CLIP_GAIN.wrong, E3, { level: 0.7, muted: true, ring: 0.1, hard: 0.2 });
    bar(b.ctx, b.t0, CLIP_GAIN.wrong, C3, { at: 0.12, level: 0.75, muted: true, ring: 0.14, hard: 0.2 });
  });
}

/**
 * The die rolling along the table (Felix's pick "B", 3 Dec 2026), now as
 * muted low bars: wooden knocks that spread out as the spin slows, each a
 * different low note, getting quieter. The stop is its own cue (playDieLand,
 * at DIE_SETTLE_MS). Call at the tumble's start; both tumbles run 800 ms on
 * cubic-bezier(0.16, 1, 0.3, 1), so the knocks bunch up early and thin out.
 */
const DIE_KNOCK_AT = [0.03, 0.09, 0.16, 0.25, 0.36];
const DIE_NOTES = [E3, A2, G3, C3, E3];
export function playDiceRoll(): void {
  if (FELT) { feltDiceRoll(); return; }
  run("dice", (b) => {
    DIE_KNOCK_AT.forEach((at, i) =>
      bar(b.ctx, b.t0, CLIP_GAIN.dice, DIE_NOTES[i], {
        at: at + rand(-0.006, 0.006), level: 0.75 - i * 0.1, muted: true, hard: 0.25,
      }),
    );
  });
}

/**
 * Picking up the centre "Your Roll!" die: one soft muted wooden bar, the die
 * lifting off the table. Quieter than a card flip.
 */
export function playDieGrab(): void {
  if (FELT) { run("dieGrab", (b) => felt_pat(b.ctx, b.t0, FELT_GAIN.dieGrab, { level: 0.8, freq: 520, dur: 0.05 })); return; }
  run("dieGrab", (b) => bar(b.ctx, b.t0, CLIP_GAIN.dieGrab, G3, { level: 0.6, muted: true, hard: 0.15 }));
}

/**
 * Letting go of the die (tap or flick): a quick soft run up, C-E-A, the toss
 * leaving the hand. It sits just ahead of the roll's knocks (the roll starts
 * ~150 ms later), so the two read as one gesture.
 */
export function playDieToss(): void {
  if (FELT) {
    run("dieToss", (b) => {
      felt_pat(b.ctx, b.t0, FELT_GAIN.dieToss, { level: 0.7, freq: 700, dur: 0.04 });
      felt_pat(b.ctx, b.t0, FELT_GAIN.dieToss, { at: 0.05, level: 0.8, freq: 950, dur: 0.04 });
    });
    return;
  }
  run("dieToss", (b) => {
    const g = CLIP_GAIN.dieToss;
    bar(b.ctx, b.t0, g, C4, { level: 0.4, ring: 0.14, hard: 0.2 });
    bar(b.ctx, b.t0, g, E4, { at: 0.035, level: 0.48, ring: 0.16, hard: 0.25 });
    bar(b.ctx, b.t0, g, A4, { at: 0.07, level: 0.55, ring: 0.3, hard: 0.3 });
  });
}

/** The die coming to rest: one low A, muted, with a little ring left in it. */
export function playDieLand(): void {
  if (FELT) { feltDieLand(); return; }
  run("dieLand", (b) => bar(b.ctx, b.t0, CLIP_GAIN.dieLand, A2, { level: 0.8, ring: 0.22, hard: 0.2 }));
}

/** Peek: four quick soft bars running up, an intake of breath. */
export function playPeek(): void {
  if (FELT) { feltPeek(); return; }
  run("peek", (b) => {
    [A4, C5, E5, A5].forEach((f, i) =>
      bar(b.ctx, b.t0, CLIP_GAIN.peek, f, { at: i * 0.04, level: 0.35 + i * 0.05, ring: 0.3, hard: 0.15 }),
    );
  });
}

/** One soft open fifth for the whole board turning over. */
let lastRevealAt = 0;
export function playReveal(): void {
  if (FELT) { feltReveal(); return; }
  const now = Date.now();
  if (now - lastRevealAt < DEAL_DEDUPE_MS) return;
  lastRevealAt = now;
  run("reveal", (b) => {
    bar(b.ctx, b.t0, CLIP_GAIN.reveal, A3, { level: 0.55, hard: 0.2 });
    bar(b.ctx, b.t0, CLIP_GAIN.reveal, E4, { at: 0.012, level: 0.45, hard: 0.2 });
  });
}

/**
 * Run start: one soft, low open A, landing at 0.42 s. Solo, Together and the
 * Daily play it on the opening deal so it lands with the first card, so it stays a
 * single note under the deal's taps (Felix, 3 Dec 2026: the swell before it
 * made the start too busy).
 */
export function playStart(): void {
  if (FELT) { feltStart(); return; }
  run("start", (b) => bar(b.ctx, b.t0, CLIP_GAIN.start, A2, { at: 0.42, level: 0.8, ring: 1.4, hard: 0.15 }));
}

/**
 * Level confirmed, game starting (Daily Start, Solo Play! on the start card).
 * "Let's go": a fourth up (E to A), firm and short. It sounds as the start
 * card fades, before the deal's low A lands.
 */
export function playConfirm(): void {
  if (FELT) { feltSelect(); return; }
  run("confirm", (b) => {
    const g = CLIP_GAIN.confirm;
    bar(b.ctx, b.t0, g, E4, { level: 0.7, ring: 0.25, hard: 0.5 });
    bar(b.ctx, b.t0, g, A4, { at: 0.09, level: 0.8, ring: 0.55, hard: 0.5 });
  });
}

/** A brief marker between rounds: two bars, a fourth up. */
export function playRoundAdvance(): void {
  if (FELT) { feltRoundAdvance(); return; }
  run("roundAdvance", (b) => {
    bar(b.ctx, b.t0, CLIP_GAIN.roundAdvance, E4, { level: 0.5, ring: 0.3 });
    bar(b.ctx, b.t0, CLIP_GAIN.roundAdvance, A4, { at: 0.09, level: 0.55, ring: 0.45 });
  });
}

/** A soft tick for the closing seconds of the study countdown: a muted high bar. */
export function playTick(): void {
  if (FELT) { feltTick(); return; }
  run("tick", (b) => bar(b.ctx, b.t0, CLIP_GAIN.tick, A5, { level: 0.6, muted: true, hard: 0.2 }));
}

/**
 * The end of a Solo or Together game: a quick run up (A3 C4 E4) that opens
 * into a held C major marimba roll. C is the dominant of the results theme's
 * F, so the chord leans into the results music instead of closing the door.
 */
export function playFinale(): void {
  if (FELT) { feltRoundAdvance(); return; }
  run("roundAdvance", (b) => {
    const g = CLIP_GAIN.correct;
    [A3, C4, E4].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: i * 0.11, level: 0.45, ring: 0.35 }));
    roll(b.ctx, b.t0, g, [C4, G4, E4, C5], { at: 0.33, dur: 1.1, from: 0.45, to: 0.12, step: 0.055 });
    bar(b.ctx, b.t0, g, C3, { at: 0.33, level: 0.5, ring: 1.6, hard: 0.1 });
  });
}

/**
 * You won (Solo or Together; a shared top score counts): four beats, the
 * finale's climb A, C, E, and on the fourth a C major chord that rings out
 * (Felix, 3 Dec 2026: short, just the four beats). C major leans into the
 * results theme the same way the plain finale does.
 */
export function playWin(): void {
  if (FELT) { feltRoundAdvance(); return; }
  run("roundAdvance", (b) => {
    const g = CLIP_GAIN.correct;
    const beat = 0.1;
    [A3, C4, E4].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: i * beat, level: 0.42, ring: 0.25 }));
    const at = 3 * beat;
    bar(b.ctx, b.t0, g, C3, { at, level: 0.45, ring: 0.9, hard: 0.1 });
    [C4, E4, G4, C5].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: at + i * 0.006, level: 0.27, ring: 0.75, hard: 0.25 }));
  });
}

/**
 * The badge tossed up: a quick rising run, A4 C5 D5 E5 G5 (an octave above the
 * first cut, Felix 11 Dec), swelling as it climbs and ending open on G so the
 * landing chord resolves it.
 */
export function playBadgeToss(major = false): void {
  if (FELT) { feltTick(); return; }
  run("tick", (b) => {
    const g = CLIP_GAIN.correct;
    // A major milestone climbs two octaves' worth: longer, a little slower.
    if (major) {
      [A3, C4, E4, G4, A4, C5, D5, E5, G5, C5 * 2].forEach((f, i) =>
        bar(b.ctx, b.t0, g, f, { at: i * 0.05, level: 0.24 + i * 0.045, ring: 0.2, hard: 0.2 }));
      return;
    }
    [A4, C5, D5, E5, G5].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: i * 0.055, level: 0.26 + i * 0.05, ring: 0.2, hard: 0.2 }));
  });
}

/**
 * The landing of a major milestone: the usual climb opens up to G5, then a
 * fuller C major (C3 G3 C4 E4 under a long roll) and a high C6 that rings on.
 */
export function playBadgeMajor(): void {
  if (FELT) { feltSubscribed(); return; }
  run("roundAdvance", (b) => {
    const g = CLIP_GAIN.correct;
    [G4, C5, E5, G5].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: i * 0.075, level: 0.42, ring: 0.3 }));
    const at = 0.34;
    bar(b.ctx, b.t0, g, C3, { at, level: 0.6, ring: 1.8, hard: 0.1 });
    bar(b.ctx, b.t0, g, G3, { at: at + 0.01, level: 0.38, ring: 1.6, hard: 0.1 });
    bar(b.ctx, b.t0, g, C4, { at: at + 0.02, level: 0.34, ring: 1.5, hard: 0.1 });
    bar(b.ctx, b.t0, g, E4, { at: at + 0.03, level: 0.3, ring: 1.4, hard: 0.1 });
    roll(b.ctx, b.t0, g, [C5, E5, G5, C5 * 2], { at, dur: 1.5, from: 0.45, to: 0.1, step: 0.05 });
    bar(b.ctx, b.t0, g, C5 * 2, { at: at + 0.18, level: 0.4, ring: 1.8, hard: 0.1 });
  });
}

/** The glint crossing the badge: a small high bar pair, G5 up to C6. */
export function playBadgeGlint(): void {
  if (FELT) { feltSubscribed(); return; }
  run("subscribed", (b) => {
    bar(b.ctx, b.t0, CLIP_GAIN.subscribed * 0.6, G5, { level: 0.4, ring: 0.35 });
    bar(b.ctx, b.t0, CLIP_GAIN.subscribed * 0.6, C5 * 2, { at: 0.07, level: 0.4, ring: 0.7 });
  });
}

/**
 * A new badge, the landing: three bars climb (G4 C5 E5), then a high C major
 * roll opens over a low C. Brighter than a win, because a badge is rarer.
 */
export function playBadge(): void {
  if (FELT) { feltSubscribed(); return; }
  run("roundAdvance", (b) => {
    const g = CLIP_GAIN.correct;
    // The climb (G C E) and the chord, between the first cut and the quick one:
    // a beat to land, a roll that has time to ring out.
    [G4, C5, E5].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: i * 0.075, level: 0.4, ring: 0.25 }));
    const at = 0.24;
    bar(b.ctx, b.t0, g, C3, { at, level: 0.5, ring: 1.3, hard: 0.1 });
    bar(b.ctx, b.t0, g, G3, { at: at + 0.01, level: 0.3, ring: 1.2, hard: 0.1 });
    roll(b.ctx, b.t0, g, [C5, E5, G5, C5 * 2], { at, dur: 0.95, from: 0.42, to: 0.1, step: 0.05 });
  });
}

/**
 * You lost: a kind "aww", not a buzzer. Three soft bars step down (E, D, C)
 * and settle on a quiet D minor. D minor sits inside the results theme's F,
 * so the results music still arrives as a friendly next step.
 */
export function playLose(): void {
  if (FELT) { feltRoundAdvance(); return; }
  run("roundAdvance", (b) => {
    const g = CLIP_GAIN.correct;
    [E4, D4, C4].forEach((f, i) => bar(b.ctx, b.t0, g, f, { at: i * 0.2, level: 0.38, ring: 0.45, hard: 0.15 }));
    const at = 0.62;
    bar(b.ctx, b.t0, g, D3, { at, level: 0.45, ring: 1.6, hard: 0.08 });
    bar(b.ctx, b.t0, g, F3, { at: at + 0.04, level: 0.3, ring: 1.3, hard: 0.08 });
    bar(b.ctx, b.t0, g, A3, { at: at + 0.08, level: 0.28, ring: 1.2, hard: 0.08 });
  });
}

/** One small confirm when the email signup lands: C up to G. */
export function playSubscribed(): void {
  if (FELT) { feltSubscribed(); return; }
  run("subscribed", (b) => {
    bar(b.ctx, b.t0, CLIP_GAIN.subscribed, C5, { level: 0.5, ring: 0.3 });
    bar(b.ctx, b.t0, CLIP_GAIN.subscribed, G5, { at: 0.1, level: 0.5, ring: 0.6 });
  });
}

// ---------------------------------------------------------------------------
// The felt set: the soft, tactile cues from before the marimba (3 Dec 2026),
// kept whole so they can come back. Not used unless SOUND_SET is "felt"
// (see soundSetAtLoad). Its own gains, measured for these voices.
// ---------------------------------------------------------------------------

const FELT_GAIN: Record<ClipName, number> = {
  flip: 0.34,
  deal: 1.0,
  dice: 0.5,
  wrong: 0.78,
  whoop: 0.67,
  correct: 1.2,
  peek: 0.66,
  reveal: 0.47,
  start: 0.63,
  select: 0.36,
  dieLand: 0.5,
  tick: 0.43,
  deselect: 0.43,
  roundAdvance: 1.0,
  subscribed: 1.1,
  confirm: 0.36,
  dieGrab: 0.36,
  dieToss: 0.4,
};


/**
 * A card turning over: a soft, low brush with no sharp front. Softened on
 * 3 Dec 2026 (Felix) to match the felt deal pats; it used to be a bright
 * 3 kHz click with a 1 ms attack.
 */
function felt_flipTexture(
  ctx: AudioContext,
  t0: number,
  master: number,
  at = 0,
  scale = 1
): void {
  noise(ctx, t0, master, {
    at,
    dur: 0.075 * jitter(0.15),
    level: 0.9 * scale,
    filter: "lowpass",
    freq: 1600 * jitter(0.15),
    q: 0.7 * jitter(0.2),
    attack: 0.005,
  });
}

/** Low-frequency body: the card, palm or die meeting the table. */
function felt_thump(
  ctx: AudioContext,
  t0: number,
  master: number,
  at: number,
  freq: number,
  dur: number,
  level: number
): void {
  noise(ctx, t0, master, {
    at,
    dur: dur * jitter(0.15),
    level,
    filter: "lowpass",
    freq: freq * jitter(0.15),
    q: 0.7,
    attack: 0.005,
  });
}

/**
 * A felt pat: muffled, rounded, no click on the front. The house texture
 * since 3 Dec 2026, shared with the deal (see playDeal).
 */
function felt_pat(
  ctx: AudioContext,
  t0: number,
  master: number,
  o: { at?: number; level: number; freq?: number; dur?: number }
): void {
  noise(ctx, t0, master, {
    at: o.at ?? 0,
    dur: (o.dur ?? 0.05) * jitter(0.15),
    level: o.level,
    filter: "lowpass",
    freq: (o.freq ?? 700) * jitter(0.15),
    q: 0.7,
    attack: 0.006,
  });
}

/** A wood knock, muffled: lowpassed noise plus a short, low, soft sine. */
function felt_woodKnock(
  ctx: AudioContext,
  t0: number,
  master: number,
  at: number,
  level = 1
): void {
  noise(ctx, t0, master, {
    at,
    dur: 0.09 * jitter(0.12),
    level: 0.85 * level,
    filter: "lowpass",
    freq: 750 * jitter(0.14),
    q: 2 * jitter(0.2),
    attack: 0.005,
  });
  tone(ctx, t0, master, {
    at,
    dur: 0.09 * jitter(0.12),
    level: 0.35 * level,
    freq: 170 * jitter(0.1),
    freqTo: 120,
    attack: 0.006,
  });
}

/** A die meeting a wooden table, muffled: a soft knock and a short low body. */
function felt_tableKnock(
  ctx: AudioContext, t0: number, master: number, at: number, level: number, bright = 1100, body = 190,
): void {
  noise(ctx, t0, master, {
    at, dur: 0.05 * jitter(0.15), level: 0.8 * level, filter: "lowpass", freq: bright * jitter(0.12), q: 1.6, attack: 0.003,
  });
  tone(ctx, t0, master, {
    at, dur: 0.07 * jitter(0.1), level: 0.35 * level, freq: body * jitter(0.08), freqTo: body * 0.75, attack: 0.004,
  });
}

/** A soft voice: a sine with a quiet octave below and a slightly detuned twin. */
function felt_softNote(
  ctx: AudioContext, t0: number, master: number, at: number, freq: number, level: number, dur: number, attack = 0.035,
): void {
  tone(ctx, t0, master, { at, dur, level, freq, attack });
  tone(ctx, t0, master, { at, dur: dur * 0.9, level: level * 0.35, freq: freq / 2, attack: attack * 1.2 });
  tone(ctx, t0, master, { at, dur: dur * 0.8, level: level * 0.25, freq: freq * 1.004, attack });
}


function feltFlip(): void {
  run("flip", (b) => felt_flipTexture(b.ctx, b.t0, FELT_GAIN.flip));
}

/** Repeat calls inside this window collapse into the first (a re-render firing twice). */
const FELT_DEAL_DEDUPE_MS = 250;
let felt_lastDealAt = 0;
/** Per-card stagger of the deal-in, as in animationTiming.DEAL_STAGGER_MS. */
const FELT_DEAL_STEP_DEFAULT_MS = 60;
/** Most cards in one deal: a full 4x3 board. */
const FELT_DEAL_MAX_CARDS = 12;

/**
 * The deal cue: soft felt pats (Felix's pick "B", 3 Dec 2026, chosen by ear
 * from rendered samples).
 *
 * One muffled, low, rounded pat per card, like a card set down on cloth,
 * each landing as that card touches the table. Slightly uneven and getting a
 * little quieter down the deal. Nothing else: the faint airy bed under the
 * deal was dropped and the pats turned down ~4 dB the same night (Felix).
 *
 * No bright ticks and no settle thump: the riffle before this (1 Dec) was
 * too sharp. Earlier trials: one click per card, one per row, one per deal.
 *
 * `count` is how many cards are dealt; `startMs` is when the FIRST card
 * touches down (callers pass DEAL_LAND_MS plus any delay of their own);
 * `stepMs` is the gap between cards, the deal-in stagger (default 60 ms).
 * A two-card refill is a short version of the same sound.
 */
function feltDeal(
  count: number = 1,
  opts: { startMs?: number; stepMs?: number } = {}
): void {
  const now = Date.now();
  if (now - felt_lastDealAt < FELT_DEAL_DEDUPE_MS) return;
  felt_lastDealAt = now;
  const start = Math.max(0, opts.startMs ?? 0) / 1000;
  const step = Math.max(0, opts.stepMs ?? FELT_DEAL_STEP_DEFAULT_MS) / 1000;
  const cards = Math.max(1, Math.min(FELT_DEAL_MAX_CARDS, Math.round(count) || 1));
  const span = (cards - 1) * step;
  run("deal", (b) => {
    const g = FELT_GAIN.deal;
    // The pats.
    for (let i = 0; i < cards; i++) {
      noise(b.ctx, b.t0, g, {
        at: Math.max(0, start + i * step + rand(-0.01, 0.01)),
        dur: 0.05 * jitter(0.15),
        level: 0.3 * Math.max(0.5, 1 - i * 0.05),
        filter: "lowpass",
        freq: 700 * jitter(0.15),
        q: 0.7,
        attack: 0.006,
      });
    }
  });
}

/** Card-select cue: one small felt pat, a touch brighter than the deal. */
function feltSelect(): void {
  run("select", (b) => felt_pat(b.ctx, b.t0, FELT_GAIN.select, { level: 0.9, freq: 1100, dur: 0.045 }));
}

/** Deselect: the same pat, lower and softer. */
function feltDeselect(): void {
  run("deselect", (b) => felt_pat(b.ctx, b.t0, FELT_GAIN.deselect, { level: 0.8, freq: 650, dur: 0.045 }));
}

/** A palm on a felt table: a rounded slap with a low body under it. */
function feltWhoopCall(): void {
  run("whoop", (b) => {
    felt_pat(b.ctx, b.t0, FELT_GAIN.whoop, { level: 1, freq: 1400, dur: 0.07 });
    felt_thump(b.ctx, b.t0, FELT_GAIN.whoop, 0.004, 220, 0.14, 0.8);
  });
}

/**
 * Success, a warm rising "ta-da" (Felix's pick "A", 3 Dec 2026): three soft
 * notes (G4, B4, D5) that overlap, timed to the great-match treatment it
 * starts with (ww-great-*, 1 s):
 *
 * - 0 ms: the card's small squash. The first note.
 * - 133 ms: the card starts to pop up to 1.1x. The second note.
 * - 250 ms: the pop is nearly full. The top note, the longest.
 * - 400-820 ms: the card drops and fades. The notes fade out with it.
 *
 * Soft sines with slow attacks and a quiet octave below: no ping.
 */
function feltCorrect(): void {
  run("correct", (b) => {
    const g = FELT_GAIN.correct;
    const base = 392 * jitter(0.02);
    felt_softNote(b.ctx, b.t0, g, 0, base, 0.16, 0.45);
    felt_softNote(b.ctx, b.t0, g, 0.133, base * 1.26, 0.15, 0.5);
    felt_softNote(b.ctx, b.t0, g, 0.25, base * 1.5, 0.16, 0.57, 0.05);
  });
}

/** A dull, soft, low thud. No buzz. */
function feltWrong(): void {
  run("wrong", (b) => {
    felt_thump(b.ctx, b.t0, FELT_GAIN.wrong, 0, 300, 0.16, 1);
    tone(b.ctx, b.t0, FELT_GAIN.wrong, {
      dur: 0.14 * jitter(0.12), level: 0.25, freq: 120 * jitter(0.08), freqTo: 80, attack: 0.008,
    });
  });
}

/**
 * A die rolling along a wooden table (Felix's pick "B", 3 Dec 2026): muffled
 * knocks that spread out as the spin slows, over a low rumble that fades
 * with it. The stop is its own cue (playDieLand, at DIE_SETTLE_MS = 500 ms).
 * Call at the tumble's start; both tumbles run 800 ms on
 * cubic-bezier(0.16, 1, 0.3, 1), so the knocks bunch up early and thin out.
 */
const FELT_DIE_KNOCK_AT = [0.03, 0.09, 0.16, 0.25, 0.36];
function feltDiceRoll(): void {
  run("dice", (b) => {
    const g = FELT_GAIN.dice;
    noise(b.ctx, b.t0, g, {
      dur: 0.5, level: 0.2, filter: "lowpass", freq: 650, freqTo: 325, q: 0.9, attack: 0.04,
    });
    FELT_DIE_KNOCK_AT.forEach((at, i) =>
      felt_tableKnock(b.ctx, b.t0, g, at + rand(-0.006, 0.006), 0.85 - i * 0.12, 1000, 200),
    );
  });
}

/** The die coming to rest on the table: one soft, low knock. */
function feltDieLand(): void {
  run("dieLand", (b) => felt_tableKnock(b.ctx, b.t0, FELT_GAIN.dieLand, 0, 0.6, 800, 170));
}

/** A soft rising filtered sweep: an intake of breath, kept low and warm. */
function feltPeek(): void {
  run("peek", (b) => {
    noise(b.ctx, b.t0, FELT_GAIN.peek, {
      dur: 0.34 * jitter(0.12),
      level: 0.9,
      filter: "lowpass",
      freq: 350 * jitter(0.15),
      freqTo: 1800 * jitter(0.15),
      q: 1.4,
      attack: 0.09,
    });
  });
}

/** One soft card turn with a little body: a single cue for the whole board. */
let felt_lastRevealAt = 0;
function feltReveal(): void {
  const now = Date.now();
  if (now - felt_lastRevealAt < FELT_DEAL_DEDUPE_MS) return;
  felt_lastRevealAt = now;
  run("reveal", (b) => {
    felt_flipTexture(b.ctx, b.t0, FELT_GAIN.reveal, 0, 1);
    felt_thump(b.ctx, b.t0, FELT_GAIN.reveal, 0.012, 300, 0.09, 0.4);
  });
}

/** Run-start cue: a low swell into a single wood knock. */
function feltStart(): void {
  run("start", (b) => {
    noise(b.ctx, b.t0, FELT_GAIN.start, {
      dur: 0.42 * jitter(0.1),
      level: 0.5,
      filter: "lowpass",
      freq: 220 * jitter(0.15),
      freqTo: 900,
      q: 1,
      attack: 0.3,
    });
    felt_woodKnock(b.ctx, b.t0, FELT_GAIN.start, 0.42, 1);
  });
}

/** A brief, soft marker between rounds. */
function feltRoundAdvance(): void {
  run("roundAdvance", (b) => {
    noise(b.ctx, b.t0, FELT_GAIN.roundAdvance, {
      dur: 0.14 * jitter(0.15),
      level: 0.6,
      filter: "lowpass",
      freq: 700 * jitter(0.2),
      freqTo: 1500,
      q: 1.4,
      attack: 0.015,
    });
    tone(b.ctx, b.t0, FELT_GAIN.roundAdvance, {
      at: 0.02, dur: 0.18 * jitter(0.12), level: 0.16, freq: 300 * jitter(0.06), freqTo: 440, attack: 0.015,
    });
  });
}

/** A soft tap for the closing seconds of the study countdown. */
function feltTick(): void {
  run("tick", (b) => felt_pat(b.ctx, b.t0, FELT_GAIN.tick, { level: 0.9, freq: 1200, dur: 0.03 }));
}

/** One small confirm when the email signup lands. */
function feltSubscribed(): void {
  run("subscribed", (b) => {
    const base = 523 * jitter(0.02);
    tone(b.ctx, b.t0, FELT_GAIN.subscribed, {
      dur: 0.13 * jitter(0.1), level: 0.3, freq: base, attack: 0.008,
    });
    tone(b.ctx, b.t0, FELT_GAIN.subscribed, {
      at: 0.1, dur: 0.2 * jitter(0.1), level: 0.26, freq: base * 1.5, attack: 0.01,
    });
    noise(b.ctx, b.t0, FELT_GAIN.subscribed, {
      dur: 0.05, level: 0.3, filter: "highpass", freq: 4000 * jitter(0.15), attack: 0.001,
    });
  });
}
