/**
 * The invisible layer: from the moment the page opens, every pointer movement and the timing
 * of every key press is kept — in memory only, in this tab. Key values are never stored.
 * At the end it is replayed to the visitor. Nothing is sent anywhere.
 */

export interface Ev {
  x: number; // 0..1 of viewport width
  y: number; // 0..1 of viewport height
  t: number; // ms since start
  k: 0 | 1 | 2 | 3; // 0 move · 1 down · 2 up · 3 key
  p: number; // phase (which test was on screen)
}

const MAX = 30000;
let events: Ev[] = [];
let t0 = 0;
let phase = 0;
let started = false;

function push(x: number, y: number, k: Ev["k"], ts: number) {
  if (events.length >= MAX) return;
  events.push({ x: x / innerWidth, y: y / innerHeight, t: ts - t0, k, p: phase });
}

export function startObserver() {
  if (started || typeof window === "undefined") return;
  started = true;
  t0 = performance.now();
  const mv = (e: PointerEvent) => {
    const list = e.getCoalescedEvents?.() ?? [];
    if (list.length) for (const c of list) push(c.clientX, c.clientY, 0, c.timeStamp);
    else push(e.clientX, e.clientY, 0, e.timeStamp);
  };
  window.addEventListener("pointermove", mv, { passive: true, capture: true });
  window.addEventListener("pointerdown", (e) => push(e.clientX, e.clientY, 1, e.timeStamp), { passive: true, capture: true });
  window.addEventListener("pointerup", (e) => push(e.clientX, e.clientY, 2, e.timeStamp), { passive: true, capture: true });
  window.addEventListener("keydown", (e) => push(innerWidth / 2, innerHeight / 2, 3, e.timeStamp), { passive: true, capture: true });
}

export function setPhase(p: number) {
  phase = p;
}

export function resetObserver() {
  events = [];
  t0 = performance.now();
  phase = 0;
}

export function getEvents() {
  return events;
}

/** what the invisible layer "noticed" */
export function observerStats() {
  const moves = events.filter((e) => e.k === 0).length;
  const presses = events.filter((e) => e.k === 1 || e.k === 3).length;
  // a hesitation: the hand stops for 0.3–3 s in the middle of a test
  let hes = 0;
  let pauseSum = 0;
  for (let i = 1; i < events.length; i++) {
    const g = events[i].t - events[i - 1].t;
    if (g > 300 && g < 3000 && events[i].p > 0) {
      hes++;
      pauseSum += g;
    }
  }
  const dur = events.length ? events[events.length - 1].t / 1000 : 0;
  return { moves, presses, hesitations: hes, meanPause: hes ? pauseSum / hes : 0, seconds: dur };
}
