/**
 * The invisible layer: from the moment the page opens, every pointer movement and the timing
 * of every key press and release is kept — in memory only, in this tab. Key values are never stored;
 * only whether a key deleted (Backspace / Delete), so corrections can be shown. Scrolling and resizing
 * are kept too, so the replay lines up with the screen.
 * At the end it is replayed to the visitor. Nothing is sent anywhere.
 * For the replay it also keeps where the controls of each check were on screen (boxes only, no content).
 */

import { isTypingKey } from "./keys";

export interface Ev {
  x: number; // 0..1 of viewport width
  y: number; // 0..1 of viewport height
  t: number; // ms since start
  k: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 move · 1 down · 2 up · 3 key down · 4 key up · 5 scroll / resize · 6 field length
  p: number; // phase (which test was on screen)
  s?: number; // page scroll (px) when not 0
  m?: 1; // touch (no hover between taps)
  i?: number; // key press number, to pair a key's down and up (not the key itself)
  d?: 1; // the key deleted (Backspace / Delete)
  u?: 1; // Enter: sends the answer
  l?: number; // how many characters the text field holds now (its content is not kept)
}

/** a control on screen, as a fraction of the viewport (v: data-target, m: data-max where the control has them) */
export interface Shape {
  k: "frame" | "box" | "cell" | "cap" | "input" | "img" | "piece" | "track" | "thumb" | "dial" | "btn";
  x: number;
  y: number;
  w: number;
  h: number;
  v?: number;
  m?: number;
}
export interface Layout {
  vw: number;
  vh: number;
  sy: number;
  shapes: Shape[];
}
const layouts = new Map<number, Layout>();
const PICK: [string, Shape["k"]][] = [
  [".frame", "frame"],
  [".widget", "frame"],
  [".widget .box", "box"],
  [".grid .cell", "cell"],
  [".captchaText", "cap"],
  [".textForm input", "input"],
  [".sliderImg", "img"],
  [".piece", "piece"],
  [".track", "track"],
  [".thumb", "thumb"],
  [".dial", "dial"],
  [".frameFoot button", "btn"],
];
function snapLayout() {
  if (typeof document === "undefined") return;
  const vw = innerWidth, vh = innerHeight;
  const shapes: Shape[] = [];
  for (const [sel, k] of PICK) {
    document.querySelectorAll<HTMLElement>(`.main ${sel}`).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const sh: Shape = { k, x: r.left / vw, y: r.top / vh, w: r.width / vw, h: r.height / vh };
      if (el.dataset.target) sh.v = Number(el.dataset.target);
      if (el.dataset.max) sh.m = Number(el.dataset.max);
      if (el.dataset.answer) sh.v = 1; // a tile that belongs in the answer
      if (el.dataset.len) sh.v = Number(el.dataset.len); // how many characters the answer has
      shapes.push(sh);
    });
  }
  // a check's own frame wins over the landing widget
  const frames = shapes.filter((s) => s.k === "frame");
  if (frames.length > 1) shapes.splice(shapes.indexOf(frames[1]), 1);
  if (shapes.length) layouts.set(phase, { vw, vh, sy: scrollY, shapes });
}
export const getLayout = (p: number) => layouts.get(p) ?? null;

const MAX = 30000;
let events: Ev[] = [];
let t0 = 0;
let phase = 0;
let started = false;

function push(x: number, y: number, k: Ev["k"], ts: number, extra?: Partial<Ev>) {
  if (events.length >= MAX) return;
  const e: Ev = { x: x / innerWidth, y: y / innerHeight, t: ts - t0, k, p: phase, ...extra };
  if (scrollY) e.s = Math.round(scrollY);
  events.push(e);
}

export function startObserver() {
  if (started || typeof window === "undefined") return;
  started = true;
  t0 = performance.now();
  const touch = (e: PointerEvent): Partial<Ev> | undefined => (e.pointerType === "mouse" ? undefined : { m: 1 });
  const mv = (e: PointerEvent) => {
    if (!e.clientX && !e.clientY) return; // no position yet: some browsers report (0, 0) first
    const list = e.getCoalescedEvents?.() ?? [];
    if (list.length) for (const c of list) push(c.clientX, c.clientY, 0, c.timeStamp, touch(e));
    else push(e.clientX, e.clientY, 0, e.timeStamp, touch(e));
  };
  // keys: a running number pairs each press with its release; the code itself stays in this closure only
  let keyN = 0;
  const down = new Map<string, number>();
  window.addEventListener("pointermove", mv, { passive: true, capture: true });
  window.addEventListener(
    "pointerdown",
    (e) => {
      snapLayout();
      push(e.clientX, e.clientY, 1, e.timeStamp, touch(e));
    },
    { passive: true, capture: true },
  );
  window.addEventListener("pointerup", (e) => push(e.clientX, e.clientY, 2, e.timeStamp, touch(e)), { passive: true, capture: true });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat) return;
      if (e.key === "Enter") return push(innerWidth / 2, innerHeight / 2, 3, e.timeStamp, { u: 1 });
      if (!isTypingKey(e)) return;
      if (!layouts.has(phase)) snapLayout();
      const i = ++keyN;
      down.set(e.code || e.key, i);
      push(innerWidth / 2, innerHeight / 2, 3, e.timeStamp, { i, ...(e.key === "Backspace" || e.key === "Delete" ? { d: 1 as const } : {}) });
    },
    { passive: true, capture: true },
  );
  window.addEventListener(
    "keyup",
    (e) => {
      const id = e.code || e.key;
      const i = down.get(id);
      if (i == null) return;
      down.delete(id);
      push(innerWidth / 2, innerHeight / 2, 4, e.timeStamp, { i });
    },
    { passive: true, capture: true },
  );
  // scrolling and resizing: a marker, and a fresh picture of where the controls are
  let st = 0;
  const moved = (ev: Event) => {
    clearTimeout(st);
    st = window.setTimeout(() => {
      snapLayout();
      push(innerWidth / 2, innerHeight / 2, 5, (ev as Event).timeStamp || performance.now());
    }, 120);
  };
  window.addEventListener("scroll", moved, { passive: true, capture: true });
  window.addEventListener("resize", moved, { passive: true });
}

/** the text field changed: keep only how long it is now */
export function noteLength(l: number) {
  push(innerWidth / 2, innerHeight / 2, 6, performance.now(), { l });
}

export function setPhase(p: number) {
  phase = p;
}

export function resetObserver() {
  events = [];
  layouts.clear();
  t0 = performance.now();
  phase = 0;
}

export function getEvents() {
  return events;
}

/**
 * For the replay and for the shared archive: with a mouse, only the movement while the button is held,
 * plus every press, release and key. A mouse wanders over the whole page between checks; that wandering
 * made the replay long without showing anything about the check itself. (Touch has no hover, so nothing is dropped.)
 */
export function pressedOnly<E extends Ev>(list: E[]): E[] {
  let down = false;
  return list.filter((e) => {
    if (e.k === 1) down = true;
    if (e.k === 2) { down = false; return true; }
    return e.k !== 0 || e.m === 1 || down;
  });
}

/** what the invisible layer "noticed" */
export function observerStats() {
  const moves = events.filter((e) => e.k === 0).length;
  const presses = events.filter((e) => e.k === 1 || e.k === 3).length;
  // a hesitation: the hand stops for 0.3–3 s in the middle of a test
  let hes = 0;
  let pauseSum = 0;
  const ev = events.filter((e) => e.k <= 3); // key releases and scroll markers are not movements
  for (let i = 1; i < ev.length; i++) {
    const g = ev[i].t - ev[i - 1].t;
    if (g > 300 && g < 3000 && ev[i].p > 0) {
      hes++;
      pauseSum += g;
    }
  }
  const dur = events.length ? events[events.length - 1].t / 1000 : 0;
  return { moves, presses, hesitations: hes, meanPause: hes ? pauseSum / hes : 0, seconds: dur };
}
