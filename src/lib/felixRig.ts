// Animated FELIX portrait for the Solo start card: one rig, three moods.
// Built from Felix's refined "Felix relaxed / focused / Intense" frames (Figma,
// Tier Badges page). Parts (torso, head, beanie, glasses, mouth, eyes) move on
// near-critically damped springs. Switching mood plays a short wind-up, a hit
// freeze, colour cut, flash and speed lines; Intense gets an anime aura, edge
// focus lines and a glasses glare. Idle emotes run while nobody touches it.
// Pure DOM, driven by requestAnimationFrame; React never re-renders per frame.

import { RAW } from "@/lib/tokens";
import { hexRgb, punchSvg } from "@/lib/palette";

export type FelixMood = "relaxed" | "focused" | "intense";

/** SVG markup; __P__ is replaced with a per-instance prefix for clip/gradient ids. */
export const FELIX_RIG_SVG = punchSvg(`<svg viewBox="0 0 600 600" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="display:block;width:100%;height:100%;overflow:visible"><defs><clipPath id="__P__disc"><circle cx="300" cy="300" r="292"/></clipPath><clipPath id="__P__lens"><path d="M275.702 239.191H188.498C181.201 239.191 175.286 245.395 175.286 253.049V305.706C175.286 313.359 181.201 319.563 188.498 319.563H275.702C282.999 319.563 288.914 313.359 288.914 305.706V253.049C288.914 245.395 282.999 239.191 275.702 239.191Z"/><path d="M411.502 239.191H324.298C317.001 239.191 311.086 245.395 311.086 253.049V305.706C311.086 313.359 317.001 319.563 324.298 319.563H411.502C418.799 319.563 424.714 313.359 424.714 305.706V253.049C424.714 245.395 418.799 239.191 411.502 239.191Z"/></clipPath></defs><g data-p="shake"><g clip-path="url(#__P__disc)"><rect data-p="bg" width="600" height="600" fill="#0072B2"/><g data-p="aura" opacity="0"><path data-p="auraO" fill="#E79024" stroke="#231F20" stroke-width="8" stroke-linejoin="round"/><path data-p="auraI" fill="#F8F2E9"/></g><g data-p="focus" opacity="0"><path data-p="focusP" fill="#231F20"/></g><g data-p="burst" opacity="0"></g><g data-p="torso"><path d="M-88 735.26C-74.1429 568.974 50.5714 506.617 182.214 485.832H417.786C549.429 506.617 674.143 568.974 688 735.26H-88Z" fill="#F8F2E9" stroke-width="16.6286" stroke-linejoin="round" stroke="#231F20"/><path d="M227.943 408.249V521.878C275.981 555.135 324.019 555.135 372.057 521.878V408.249H227.943Z" fill="#8A5A3B" stroke-width="13.8571" stroke-linejoin="round" stroke="#231F20"/><path d="M178.057 485.832C221.014 567.589 375.521 571.746 421.943 485.832C421.943 465.508 412.102 455.346 392.42 455.346C330.807 518.165 269.193 518.165 207.58 455.346C187.898 455.346 178.057 465.508 178.057 485.832Z" fill="#D0C3AF" stroke-width="13.8571" stroke-linejoin="round" stroke="#231F20"/></g><g data-p="head"><path d="M161.101 346.97C176.301 345.17 186.288 323.995 183.408 299.675C180.528 275.355 165.871 257.099 150.671 258.899C135.471 260.699 125.484 281.874 128.364 306.194C131.244 330.514 145.901 348.77 161.101 346.97Z" fill="#8A5A3B" stroke-width="13.8571" stroke="#231F20"/><path d="M439.223 347.007C454.436 348.695 468.958 330.332 471.659 305.992C474.361 281.651 464.218 260.551 449.006 258.862C433.793 257.174 419.271 275.537 416.569 299.877C413.868 324.218 424.01 345.318 439.223 347.007Z" fill="#8A5A3B" stroke-width="13.8571" stroke="#231F20"/><path d="M155.886 241.963C155.886 422.105 211.314 505.248 300 505.248C388.686 505.248 444.114 422.105 444.114 241.963C444.114 158.82 383.143 131.105 300 131.105C216.857 131.105 155.886 158.82 155.886 241.963Z" fill="#8A5A3B" stroke-width="13.8571" stroke="#231F20"/><path d="M161.429 311.249C166.971 449.82 214.377 516.335 300 516.335C396.401 516.335 433.029 449.82 438.571 311.249C427.486 355.592 399.771 374.992 372.057 366.678C347.114 358.363 322.171 352.82 300 355.592C277.829 352.82 252.886 358.363 227.943 366.678C200.229 374.992 172.514 355.592 161.429 311.249Z" fill="#231F20"/><path d="M292.379 266.905C288.833 289.358 282.737 306.52 275.903 318.391C270.475 327.82 268.61 341.187 278.425 345.879C284.86 348.956 292.089 350.048 300 350.048C308.216 350.048 315.358 348.975 321.644 345.96C331.453 341.255 329.525 327.82 324.097 318.391C317.263 306.52 311.167 289.358 307.621 266.905" fill="#6B4129" stroke-width="11.0857" stroke-linecap="round" stroke-linejoin="round" stroke="#231F20"/><path data-p="mouth" fill="#F8F2E9" stroke-width="5.54286" stroke-linejoin="round" stroke="#F8F2E9"/><g data-p="eyes"><g data-p="pupils"><ellipse data-p="pl" cx="239" cy="283" rx="14" ry="14" fill="#231F20"/><ellipse data-p="pr" cx="361" cy="283" rx="14" ry="14" fill="#231F20"/><g data-p="catch" fill="#F8F2E9"><circle cx="244" cy="278" r="4"/><circle cx="366" cy="278" r="4"/></g><path data-p="tw" d="M0 -9L1.8 -1.8L9 0L1.8 1.8L0 9L-1.8 1.8L-9 0L-1.8 -1.8Z" fill="#F8F2E9" transform="scale(0)"/></g><g data-p="lids"><path d="M214.086 280.763C230.714 267.83 247.343 267.83 263.971 280.763" stroke-width="11.0857" stroke-linecap="round" stroke="#231F20"/><path d="M336.029 280.763C352.657 267.83 369.286 267.83 385.914 280.763" stroke-width="11.0857" stroke-linecap="round" stroke="#231F20"/></g><g data-p="under"><path d="M346 294C356 291.333 366 291.333 376 294" stroke-width="11.0857" stroke-linecap="round" stroke="#231F20"/><path d="M224 294C234 291.333 244 291.333 254 294" stroke-width="11.0857" stroke-linecap="round" stroke="#231F20"/></g></g><defs><clipPath id="__P__hc"><path d="M155.886 241.963C155.886 422.105 211.314 505.248 300 505.248C388.686 505.248 444.114 422.105 444.114 241.963C444.114 158.82 383.143 131.105 300 131.105C216.857 131.105 155.886 158.82 155.886 241.963Z"/></clipPath><linearGradient id="__P__sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#231F20" stop-opacity="1"/><stop offset=".55" stop-color="#231F20" stop-opacity=".85"/><stop offset="1" stop-color="#231F20" stop-opacity="0"/></linearGradient></defs><rect data-p="shade" clip-path="url(#__P__hc)" x="100" y="130" width="400" height="230" fill="url(#__P__sh)" opacity="0"/><g data-p="glasses"><path data-p="lensL" d="M275.702 239.191H188.498C181.201 239.191 175.286 245.395 175.286 253.049V305.706C175.286 313.359 181.201 319.563 188.498 319.563H275.702C282.999 319.563 288.914 313.359 288.914 305.706V253.049C288.914 245.395 282.999 239.191 275.702 239.191Z" fill="#F8F2E9" fill-opacity=".18" stroke-width="15.2429" stroke="#231F20"/><path data-p="lensR" d="M411.502 239.191H324.298C317.001 239.191 311.086 245.395 311.086 253.049V305.706C311.086 313.359 317.001 319.563 324.298 319.563H411.502C418.799 319.563 424.714 313.359 424.714 305.706V253.049C424.714 245.395 418.799 239.191 411.502 239.191Z" fill="#F8F2E9" fill-opacity=".18" stroke-width="15.2429" stroke="#231F20"/><g clip-path="url(#__P__lens)"><g data-p="glint" opacity="0"><path d="M0 200L40 200L-40 340L-80 340Z" fill="#fff"/><path d="M58 200L72 200L-8 340L-22 340Z" fill="#fff"/></g></g><path d="M294.457 261.363H305.543Z" fill="black"/><path d="M294.457 261.363H305.543" stroke-width="15.2429" stroke="#231F20"/><path d="M175.286 258.592L147.571 253.049Z" fill="black"/><path d="M175.286 258.592L147.571 253.049" stroke-width="12.4714" stroke-linecap="round" stroke="#231F20"/><path d="M424.714 258.592L452.429 253.049Z" fill="black"/><path d="M424.714 258.592L452.429 253.049" stroke-width="12.4714" stroke-linecap="round" stroke="#231F20"/><path d="M255.657 255.82H272.286Z" fill="black"/><path d="M255.657 255.82H272.286" stroke-width="6.92857" stroke-linecap="round" stroke="#F8F2E9"/><path d="M390.071 255.82H406.7Z" fill="black"/><path d="M390.071 255.82H406.7" stroke-width="6.92857" stroke-linecap="round" stroke="#F8F2E9"/></g><g data-p="beanie"><path d="M144.078 197C141.293 80.4286 213.686 37 300 37C386.314 37 458.707 80.4286 455.922 197H144.078Z" fill="#231F20"/><path d="M439.279 146.383H160.721C141.082 146.383 125.16 161.318 125.16 179.743V190.863C125.16 209.287 141.082 224.222 160.721 224.222H439.279C458.918 224.222 474.84 209.287 474.84 190.863V179.743C474.84 161.318 458.918 146.383 439.279 146.383Z" fill="#231F20"/><path d="M172 167V201Z" fill="black"/><path d="M172 167V201" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M204 165V203Z" fill="black"/><path d="M204 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M236 165V203Z" fill="black"/><path d="M236 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M268 165V203Z" fill="black"/><path d="M268 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M300 165V203Z" fill="black"/><path d="M300 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M332 165V203Z" fill="black"/><path d="M332 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M364 165V203Z" fill="black"/><path d="M364 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M396 165V203Z" fill="black"/><path d="M396 165V203" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M428 167V201Z" fill="black"/><path d="M428 167V201" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M198.198 96.5063V135.506Z" fill="black"/><path d="M198.198 96.5063V135.506" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M232.395 77.0742V136.074Z" fill="black"/><path d="M232.395 77.0742V136.074" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M266.395 66V135.457Z" fill="black"/><path d="M266.395 66V135.457" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M300.395 65V135.654Z" fill="black"/><path d="M300.395 65V135.654" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M334.395 69V136.062Z" fill="black"/><path d="M334.395 69V136.062" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M368.395 81.0742V136.074Z" fill="black"/><path d="M368.395 81.0742V136.074" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><path d="M402.198 98.5063V134.506Z" fill="black"/><path d="M402.198 98.5063V134.506" stroke-width="6.92857" stroke-linecap="round" stroke="#4A4143"/><g data-p="anger" opacity="0"><g fill="none" stroke="#D72229" stroke-width="9" stroke-linecap="round"><path d="M-26 -8Q-9 -9 -8 -26"/><path d="M8 -26Q9 -9 26 -8"/><path d="M26 8Q9 9 8 26"/><path d="M-8 26Q-9 9 -26 8"/></g></g></g></g><rect data-p="flash" width="600" height="600" fill="#fff" opacity="0"/></g><path d="M592 300C592 461.267 461.267 592 300 592C138.733 592 8 461.267 8 300C8 138.733 138.733 8 300 8C461.267 8 592 138.733 592 300Z" stroke-width="16" stroke="#231F20"/></g></svg>`);

type Pose = { hx: number; hy: number; hr: number; hs: number; ty: number; ts: number };
type MoodDef = { bg: number[]; mouth: number[]; pupil: number; under: number; lens: number; pose: Pose; beat: number };

const MOODS: Record<FelixMood, MoodDef> = {
  relaxed: {
    bg: hexRgb(RAW.blue),
    mouth: [254, 387, 284.667, 407, 315.333, 407, 346, 387, 315.333, 396.333, 284.667, 396.333, 254, 387],
    pupil: 0, under: 0, lens: 0.18, pose: { hx: 0, hy: 4, hr: -1.5, hs: 1, ty: 0, ts: 1 }, beat: 3.2,
  },
  focused: {
    bg: hexRgb(RAW.orange),
    mouth: [300.792, 391.051, 316.25, 392.929, 324.376, 397.495, 347.392, 383, 336.248, 387.231, 320.349, 389.874, 300.792, 391.051],
    pupil: 1, under: 0, lens: 0.18, pose: { hx: 0, hy: 8, hr: 0, hs: 1, ty: 2, ts: 1 }, beat: 3,
  },
  intense: {
    bg: hexRgb(RAW.red),
    mouth: [267, 386.998, 295, 381.218, 304.5, 381.213, 333.559, 387.506, 307, 379, 293.5, 379, 267, 386.998],
    pupil: 1, under: 1, lens: 1, pose: { hx: 0, hy: 14, hr: 0, hs: 1, ty: -6, ts: 1.03 }, beat: 3.2,
  },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const bump = (p: number) => Math.sin(Math.PI * clamp(p, 0, 1));

class Spring {
  v: number; t: number; vel = 0;
  constructor(v: number, public k: number, public c: number) { this.v = v; this.t = v; }
  step(dt: number) { this.vel += (this.k * (this.t - this.v) - this.c * this.vel) * dt; this.v += this.vel * dt; }
  kick(x: number) { this.vel += x; }
}

type Offsets = {
  hx: number; hy: number; hr: number; hsx: number; hsy: number; ty: number; ts: number; msx: number; msy: number;
  dx: number; blink: number; lid: number; glint: number; gy: number; tw: number; anger: number; angerS: number;
  shade: number; focus: number; mw: number; mt: number[] | null;
};
type Emote = { d: number; go?: (sp: Record<string, Spring>) => void; f: (p: number, o: Offsets) => void };
/** Rises fast, holds, then eases out: weight for held expressions. */
const hold = (p: number, a = 0.12, b = 0.78) => (p < a ? p / a : p < b ? 1 : Math.max(0, 1 - (p - b) / (1 - b)));
const MOUTH_O = [288, 388, 288, 403, 312, 403, 312, 388, 312, 375, 288, 375, 288, 388];

const EMOTES: Record<string, Emote> = {
  laugh: { d: 1000, go: (sp) => sp.hy.kick(-60), f: (p, o) => { o.hy += 5 * Math.sin(p * Math.PI * 4) * (1 - p); o.hr += 3 * Math.sin(p * Math.PI * 4) * (1 - p); o.msy += 0.6 * bump(p * 1.2); o.msx += 0.12 * bump(p); } },
  tilt: { d: 1500, f: (p, o) => { o.hr += -8 * bump(p); o.hx += -7 * bump(p); } },
  shrug: { d: 1100, go: (sp) => sp.ty.kick(-30), f: (p, o) => { o.ty += -16 * bump(p); o.ts += 0.04 * bump(p); o.hy += -6 * bump(p); o.hr += 5 * bump(p); } },
  nodoff: { d: 1800, f: (p, o) => { o.hy += 14 * bump(p); o.hr += 6 * bump(p); } },
  dart: { d: 1700, f: (p, o) => { o.dx += p < 0.45 ? -13 : p < 0.9 ? 13 : 0; } },
  squint: { d: 1200, f: (p, o) => { o.lid += 9 * bump(p); o.blink *= 1 - 0.45 * bump(p); } },
  bringit: { d: 900, f: (p, o) => { o.hy += 7 * bump(p); o.msx += 0.12 * bump(p); } },
  twinkle: { d: 800, f: (p, o) => { o.tw = bump(p); } },
  blink: { d: 200, f: (p, o) => { o.blink *= 1 - 0.95 * bump(p); } },
  glint: { d: 900, f: (p, o) => { o.glint = p; } },
  anger: { d: 1500, go: (sp) => sp.hy.kick(-50), f: (p, o) => { o.anger = p < 0.08 ? p / 0.08 : p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2; o.angerS = 1 + 0.28 * Math.abs(Math.sin(p * Math.PI * 5)); } },
  // Result reactions (Daily results "FELIX says").
  wow: { d: 1700, go: (sp) => { sp.hy.kick(-140); sp.ty.kick(-70); }, f: (p, o) => { const h = hold(p, 0.08, 0.7); o.hy += -7 * h; o.blink *= 1 + 0.3 * h; o.mw = h; o.mt = MOUTH_O; o.tw = bump(Math.min(1, p * 1.6)); } },
  nod: { d: 1300, f: (p, o) => { o.hy += 10 * bump((p * 2) % 1) * (1 - 0.35 * p); o.lid += 4 * bump(p); } },
  sideeye: { d: 2400, f: (p, o) => { const h = hold(p, 0.1, 0.8); o.lid += 9 * h; o.blink *= 1 - 0.35 * h; o.dx += 13 * (p < 0.45 ? h : -h); o.hr += 3 * h; } },
  challenge: { d: 1400, f: (p, o) => { const h = hold(p, 0.15, 0.7); o.hy += 6 * h; o.hr += -4 * h; o.msx += 0.15 * h; o.dx += -9 * h; o.lid += 4 * h; } },
  glare: { d: 1800, f: (p, o) => { const h = p < 0.12 ? p / 0.12 : p < 0.82 ? 1 : 1 - (p - 0.82) / 0.18; o.shade += 0.45 * h; o.hy += 6 * h; o.focus += 0.35 * h; } },
};
const MENU: Record<FelixMood, string[]> = {
  relaxed: ["laugh", "tilt", "shrug", "nodoff"],
  focused: ["dart", "squint", "bringit", "blink", "twinkle", "dart", "blink", "twinkle"],
  intense: ["glint", "anger", "glare", "glint"],
};

/** Flame ring with spikes that lean upward, like an anime power aura. */
function flame(r0: number, amp: number, n: number) {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2 + (Math.random() - 0.5) * 0.05;
    const up = Math.max(0, -Math.sin(a));
    const r = i % 2 ? r0 + amp * (0.45 + Math.random() * 0.8) * (1 + 0.9 * up) : r0 - 6;
    const x = 300 + r * Math.cos(a) * 1.05;
    const y = 272 + r * Math.sin(a) * 1.22 - (i % 2 ? amp * 0.35 * up : 0);
    d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }
  return d + "Z";
}

export interface FelixRig { setMood: (m: FelixMood) => void; destroy: () => void }

/** How FELIX reacts to a Daily result; plays on arrival, then now and then. */
export type FelixReaction = "wow" | "nod" | "sideeye" | "challenge" | "laugh";
const SMILE = MOODS.relaxed.mouth;
const REACTIONS: Record<FelixReaction, { emote: string; rest?: number[] }> = {
  wow: { emote: "wow", rest: SMILE },
  nod: { emote: "nod", rest: SMILE },
  sideeye: { emote: "sideeye" },
  challenge: { emote: "challenge" },
  laugh: { emote: "laugh", rest: SMILE },
};

export function startFelixRig(root: Element, initial: FelixMood, reaction?: FelixReaction): FelixRig {
  const q = (k: string) => root.querySelector(`[data-p="${k}"]`) as SVGElement;
  const A = (el: Element, k: string, v: string) => el.setAttribute(k, v);
  const els = Object.fromEntries(
    ["shake", "bg", "aura", "auraO", "auraI", "focus", "focusP", "burst", "torso", "head", "mouth", "pupils", "pl", "pr", "catch", "tw", "lids", "under", "shade", "glasses", "lensL", "lensR", "glint", "beanie", "anger", "flash"].map((k) => [k, q(k)]),
  ) as Record<string, SVGElement>;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const reduced = () => !!reduce?.matches;

  // Speed-line burst, built once.
  {
    let s = "";
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + (i % 2) * 0.06, w = 0.018 + (i % 3) * 0.01, r1 = 170 + (i % 4) * 18, r2 = 520;
      const p = (r: number, aa: number) => `${(300 + r * Math.cos(aa)).toFixed(1)} ${(300 + r * Math.sin(aa)).toFixed(1)}`;
      s += `<path d="M${p(r1, a)}L${p(r2, a - w)}L${p(r2, a + w)}Z" fill="#F8F2E9"/>`;
    }
    els.burst.innerHTML = s;
  }

  const P0 = MOODS[initial].pose;
  const sp: Record<string, Spring> = {
    hx: new Spring(P0.hx, 190, 23), hy: new Spring(P0.hy, 190, 23), hr: new Spring(P0.hr, 170, 22),
    hsx: new Spring(P0.hs, 260, 27), hsy: new Spring(P0.hs, 260, 27),
    ty: new Spring(P0.ty, 150, 21), ts: new Spring(P0.ts, 200, 24),
    msx: new Spring(1, 300, 28), msy: new Spring(1, 300, 28),
    dx: new Spring(0, 520, 46), blink: new Spring(1, 700, 26), lid: new Spring(0, 400, 20),
  };
  // Beanie and glasses trail the head a little.
  const lag: Record<string, Spring> = {
    bx: new Spring(P0.hx, 200, 24), by: new Spring(P0.hy, 200, 24), br: new Spring(P0.hr, 180, 23),
    gx: new Spring(P0.hx, 320, 32), gy: new Spring(P0.hy, 320, 32), gr: new Spring(P0.hr, 300, 31),
  };

  let mood: FelixMood = initial;
  const M0 = MOODS[initial];
  const feat = { bg: [...M0.bg], mouth: [...M0.mouth], pupil: M0.pupil, under: M0.under, lens: M0.lens };
  let ft: { from: typeof feat; to: MoodDef; t0: number; d: number } | null = null;
  let phase: { m: FelixMood; t0: number } | null = null;
  let hitStop = 0, shakeT = -1e9, flashT = -1e9, burstT = -1e9, burstScale = 1, auraT = -1e9, auraStep = 0;
  let emotes: { k: string; t: number }[] = [];
  let nextAt = performance.now() + 1400, lastPick = "";
  const R = reaction ? REACTIONS[reaction] : null;
  if (R && !reduced()) { const t = performance.now() + 450; emotes.push({ k: R.emote, t }); nextAt = t + EMOTES[R.emote].d + 1800; }
  let kickPending = !!R && !reduced();
  let last = performance.now(), raf = 0;
  const snap = () => ({ bg: [...feat.bg], mouth: [...feat.mouth], pupil: feat.pupil, under: feat.under, lens: feat.lens });

  function impact(now: number, m: FelixMood) {
    mood = m;
    const M = MOODS[m];
    feat.bg = [...M.bg];
    ft = { from: snap(), to: M, t0: now, d: 90 };
    hitStop = now + 70; shakeT = now; flashT = now; burstT = now; burstScale = m === "intense" ? 1.25 : 1;
    sp.hy.kick(-300); sp.hsy.kick(4); sp.hsx.kick(-3); sp.ty.kick(-130); sp.ts.kick(1);
    sp.hr.kick((Math.random() < 0.5 ? -1 : 1) * 25); sp.msy.kick(4);
    if (m === "intense") { auraT = now; emotes.push({ k: "glint", t: now + 140 }); }
    nextAt = now + 1300;
  }

  function setMood(m: FelixMood) {
    if (m === mood && !phase) return;
    if (reduced()) { mood = m; ft = { from: snap(), to: MOODS[m], t0: performance.now(), d: 200 }; return; }
    phase = { m, t0: performance.now() };
    emotes = [];
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (phase && now - phase.t0 >= 110) { const m = phase.m; phase = null; impact(now, m); }
    if (ft) {
      const p = Math.min(1, (now - ft.t0) / ft.d);
      feat.pupil = lerp(ft.from.pupil, ft.to.pupil, p); feat.under = lerp(ft.from.under, ft.to.under, p); feat.lens = lerp(ft.from.lens, ft.to.lens, p);
      feat.mouth = ft.from.mouth.map((v, i) => lerp(v, ft!.to.mouth[i], p));
      feat.bg = ft.from.bg.map((v, i) => lerp(v, ft!.to.bg[i], p));
      if (p >= 1) ft = null;
    }
    const idle = !reduced();
    if (idle && !phase && now >= nextAt) {
      const list = MENU[mood];
      let k: string;
      if (R && lastPick !== R.emote && Math.random() < 0.45) k = R.emote;
      else do { k = list[(Math.random() * list.length) | 0]; } while ((k === lastPick || k === R?.emote) && Math.random() < 0.75);
      lastPick = k;
      emotes.push({ k, t: now });
      EMOTES[k].go?.(sp);
      nextAt = now + EMOTES[k].d + (mood === "intense" ? 700 : 1100) + Math.random() * 1600;
    }
    if (kickPending && emotes[0] && now >= emotes[0].t) { kickPending = false; EMOTES[emotes[0].k].go?.(sp); }
    const M = MOODS[mood], P = M.pose, w = (Math.PI * 2) / M.beat, ts = now / 1000;
    const o: Offsets = { hx: P.hx, hy: P.hy, hr: P.hr, hsx: P.hs, hsy: P.hs, ty: P.ty, ts: P.ts, msx: 1, msy: 1, dx: 0, blink: 1, lid: 0, glint: -1, gy: 0, tw: 0, anger: 0, angerS: 1, shade: 0, focus: 0, mw: 0, mt: null };
    if (idle) {
      if (mood === "relaxed") { o.hr += Math.sin(w * ts); o.hx += 2.5 * Math.sin(w * ts + 0.6); o.hy += 2.5 * Math.sin(2 * w * ts); o.ty += 2.5 * Math.sin(2 * w * ts + 0.4); o.ts += 0.012 * Math.sin(2 * w * ts); }
      if (mood === "focused") { o.hy += 1.5 * Math.sin(w * ts); o.ty += 2.5 * Math.sin(w * ts - 0.5); o.ts += 0.008 * Math.sin(w * ts - 0.5); }
      if (mood === "intense") { const b = Math.sin(w * ts - 0.6); o.ty += -10 * Math.max(0, b) - 3 * Math.min(0, b); o.ts += 0.045 * Math.max(0, b); o.hy += -4 * Math.max(0, b); }
    }
    if (phase) { o.hy += 12; o.hsx *= 1.06; o.hsy *= 0.9; o.ty += 5; o.ts *= 0.98; o.msx *= 1.05; } // wind-up crouch
    emotes = emotes.filter((em) => { const p = (now - em.t) / EMOTES[em.k].d; if (p >= 1) return false; if (p >= 0) EMOTES[em.k].f(p, o); return true; });
    sp.hx.t = o.hx; sp.hy.t = o.hy; sp.hr.t = o.hr; sp.hsx.t = o.hsx; sp.hsy.t = o.hsy; sp.ty.t = o.ty; sp.ts.t = o.ts;
    sp.msx.t = o.msx; sp.msy.t = o.msy; sp.dx.t = o.dx; sp.blink.t = o.blink; sp.lid.t = o.lid;
    if (now >= hitStop) { // hit-stop freezes the body for a beat on impact
      for (const k in sp) sp[k].step(dt);
      lag.bx.t = sp.hx.v; lag.by.t = sp.hy.v; lag.br.t = sp.hr.v; lag.gx.t = sp.hx.v; lag.gy.t = sp.hy.v + o.gy; lag.gr.t = sp.hr.v;
      for (const k in lag) lag[k].step(dt);
    }
    const v = (k: string) => (sp[k] ?? lag[k]).v;
    const [r, g, b] = feat.bg.map(Math.round);
    A(els.bg, "fill", `rgb(${r},${g},${b})`);
    A(els.torso, "transform", `translate(0 ${v("ty").toFixed(2)}) translate(300 600) scale(${(2 - v("ts")).toFixed(4)} ${v("ts").toFixed(4)}) translate(-300 -600)`);
    A(els.head, "transform", `translate(${v("hx").toFixed(2)} ${v("hy").toFixed(2)}) rotate(${v("hr").toFixed(2)} 300 470) translate(300 470) scale(${v("hsx").toFixed(4)} ${v("hsy").toFixed(4)}) translate(-300 -470)`);
    A(els.beanie, "transform", `translate(${(v("bx") - v("hx")).toFixed(2)} ${(v("by") - v("hy")).toFixed(2)}) rotate(${(v("br") - v("hr")).toFixed(2)} 300 200)`);
    A(els.glasses, "transform", `translate(${(v("gx") - v("hx")).toFixed(2)} ${(v("gy") - v("hy")).toFixed(2)}) rotate(${(v("gr") - v("hr")).toFixed(2)} 300 280)`);
    const base = R?.rest ?? feat.mouth;
    const mt = o.mt;
    const m = base.map((x, i) => (mt ? lerp(x, mt[i], o.mw) : x).toFixed(2));
    A(els.mouth, "d", `M${m[0]} ${m[1]}C${m[2]} ${m[3]} ${m[4]} ${m[5]} ${m[6]} ${m[7]}C${m[8]} ${m[9]} ${m[10]} ${m[11]} ${m[12]} ${m[13]}Z`);
    A(els.mouth, "transform", `translate(300 388) scale(${v("msx").toFixed(3)} ${Math.max(0.3, v("msy")).toFixed(3)}) translate(-300 -388)`);
    A(els.pupils, "opacity", feat.pupil.toFixed(3));
    A(els.pupils, "transform", `translate(${v("dx").toFixed(2)} 0)`);
    const ry = (14 * clamp(v("blink"), 0.05, 1.2)).toFixed(2);
    A(els.pl, "ry", ry); A(els.pr, "ry", ry);
    const bl = clamp(v("blink"), 0, 1);
    A(els.catch, "transform", `translate(0 ${(278 * (1 - bl)).toFixed(1)}) scale(1 ${bl.toFixed(3)})`);
    A(els.tw, "transform", `translate(247 275) scale(${(o.tw * bl).toFixed(3)}) rotate(${(o.tw * 30).toFixed(1)})`);
    A(els.lids, "transform", `translate(0 ${v("lid").toFixed(2)})`);
    A(els.under, "opacity", feat.under.toFixed(3));
    A(els.lensL, "fill-opacity", feat.lens.toFixed(3)); A(els.lensR, "fill-opacity", feat.lens.toFixed(3));
    const inten = feat.lens > 0.6;
    if (o.glint >= 0 && inten) { A(els.glint, "opacity", ".95"); A(els.glint, "transform", `translate(${lerp(150, 520, o.glint)} 30)`); }
    else A(els.glint, "opacity", "0");
    // Anime layers for Intense: aura and edge lines redraw at 10 fps, like limited animation.
    A(els.shade, "opacity", Math.min(0.8, (inten ? 0.32 : 0) + o.shade).toFixed(3));
    A(els.anger, "opacity", o.anger.toFixed(3));
    A(els.anger, "transform", `translate(404 104) scale(${(1.45 * o.anger * o.angerS).toFixed(3)})`);
    if (inten && now - auraStep > 100) {
      auraStep = now;
      const ag = Math.max(0, 1 - (now - auraT) / 500);
      A(els.auraO, "d", flame(186 + 25 * ag, 30 + 40 * ag, 22));
      A(els.auraI, "d", flame(178 + 15 * ag, 12 + 20 * ag, 22));
      let f = "";
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * Math.PI * 2, ww = 0.006 + Math.random() * 0.012, r1 = 235 + Math.random() * 45;
        const pt = (rr: number, d: number) => `${(300 + rr * Math.cos(a + d)).toFixed(1)} ${(300 + rr * Math.sin(a + d)).toFixed(1)}`;
        f += `M${pt(r1, 0)}L${pt(330, -ww)}L${pt(330, ww)}Z`;
      }
      A(els.focusP, "d", f);
    }
    A(els.aura, "opacity", inten && !reduced() ? "1" : "0");
    A(els.aura, "transform", `translate(${(v("hx") * 0.6).toFixed(1)} ${(v("hy") * 0.6).toFixed(1)})`);
    A(els.focus, "opacity", (inten && !reduced() ? 0.22 + o.focus : 0).toFixed(3));
    // Impact effects.
    const sk = (now - shakeT) / 260;
    if (sk < 1 && !reduced()) { const a = 8 * (1 - sk) * (mood === "intense" ? 1.3 : 1); A(els.shake, "transform", `translate(${((Math.random() - 0.5) * a).toFixed(1)} ${((Math.random() - 0.5) * a).toFixed(1)})`); }
    else A(els.shake, "transform", "");
    const fl = (now - flashT) / 130;
    A(els.flash, "opacity", fl < 1 ? (0.55 * (1 - fl)).toFixed(3) : "0");
    const bu = (now - burstT) / 420;
    if (bu < 1) { A(els.burst, "opacity", (0.6 * (1 - bu)).toFixed(3)); A(els.burst, "transform", `translate(300 300) scale(${(burstScale * lerp(0.7, 1.25, bu)).toFixed(3)}) rotate(${(bu * 8).toFixed(2)}) translate(-300 -300)`); }
    else A(els.burst, "opacity", "0");
  }
  raf = requestAnimationFrame(frame);
  return { setMood, destroy: () => cancelAnimationFrame(raf) };
}
