import { getEvents, getLayout, pressedOnly, type Shape } from "./observer";
import { setNo } from "./puzzle";
import type { Param } from "./metrics";
import type { TestResult } from "@/components/ui";

/**
 * The archive of human moves: from each visitor who agrees, the one check that gave them away.
 * Positions and timing only — no answer, no key, no name, no address.
 */
export const CHECKS = ["checkbox", "grid", "text", "slide", "rotate"];
/** [x ‰, y ‰ of their screen, ms from when the check appeared, kind (0 move · 1 press · 2 release · 3 key), ms a key was held] */
export type Step = [number, number, number, number, number];
export interface Move {
  id: string;
  no: number; // No.001, No.002 … in the order they were left
  s: number; // which set of puzzles (so that the AI's run of the same one can be laid over it)
  c: number; // which check
  k: string; // what gave them away…
  v: number; // …and by how much
  r: number; // robot % of that check
  touch: boolean;
  vw: number;
  vh: number;
  shapes: Shape[];
  e: Step[];
}
export const UNIT: Record<string, [string, number]> = {
  offset: ["px", 1], hold: ["ms", 0], detour: ["%", 0], firstTap: ["ms", 0], rhythm: ["%", 0], tileOffset: ["px", 1], path: ["%", 0],
  tremor: ["px", 1], pauses: ["×", 0], misses: ["×", 0], firstKey: ["ms", 0], keyJitter: ["ms", 0], keyHold: ["ms", 0], fixes: ["×", 0],
  targetOffset: ["px", 1], angleOffset: ["°", 1], speed: ["%", 0], reversals: ["×", 0],
};
export const amount = (k: string, v: number) => { const [u, d] = UNIT[k] ?? ["", 1]; return `${v.toFixed(d)}${u === "×" ? "×" : ` ${u}`}`; };
export const MAX_STEPS = 260;

/** only a check that came out this human or more can be left: a robot-like one has nothing to show */
export const HUMAN_MAX = 50;

/** this visitor's most human check (the lowest robot %), ready to be left behind; null when none was human enough */
export function yourMove(results: TestResult[], tells: { test: number; p: Param }[]): Omit<Move, "id" | "no"> | null {
  const all = getEvents();
  const r = [...results].sort((a, b) => a.score - b.score)[0];
  if (!r || Math.round(r.score) > HUMAN_MAX) return null;
  const c = CHECKS.indexOf(r.id);
  const L = getLayout(c);
  if (!L) return null;
  const p = tells.find((q) => q.test === c)?.p ?? [...r.params].sort((a, b) => a.acc - b.acc)[0];
  const first = all.findIndex((e) => e.p > 0);
  const i0 = all.findIndex((e) => e.p === c);
  const ev: typeof all = [];
  for (let i = i0; i >= 0 && i < all.length && all[i].p === c; i++) ev.push(all[i]);
  // the first check: only the way to the box, not earlier presses on the language or About buttons
  if (c === 0) {
    const presses = ev.flatMap((e, i) => (e.k === 1 ? [i] : []));
    if (presses.length > 1) ev.splice(0, ev.findIndex((e, i) => i > presses[presses.length - 2] && e.k === 2) + 1);
  }
  if (!ev.length || first < 0) return null;
  // the wait before the first movement belongs to the move: the gap after the last check, less the "✓ Correct" pause
  const lead = c > 1 && i0 > 0 ? Math.max(0, ev[0].t - all[i0 - 1].t - 650) : 0;
  const t0 = ev[0].t - lead;
  const up = new Map(ev.filter((e) => e.k === 4 && e.i != null).map((e) => [e.i!, e.t]));
  const keep = pressedOnly(ev).filter((e) => e.k <= 2 || (e.k === 3 && !e.u));
  const moves = keep.filter((e) => e.k === 0).length;
  const every = Math.max(1, Math.ceil(moves / (MAX_STEPS - 60)));
  let n = 0, prev = 0;
  // the waits between presses are shortened as in the replay (at most 0.7 s), and time never runs backwards
  // (a browser can hand over a burst of movements stamped a little before the press that came first)
  const tt = new Map<typeof keep[number], number>();
  keep.forEach((q, i) => { prev = i ? prev + Math.min(700, Math.max(0, q.t - keep[i - 1].t)) : Math.max(0, q.t - t0); tt.set(q, prev); });
  const e = keep
    .filter((q) => q.k !== 0 || n++ % every === 0)
    .slice(0, MAX_STEPS)
    .map((q): Step => [
      Math.round(1000 * Math.min(1.2, Math.max(-0.2, q.x))),
      Math.round(1000 * Math.min(1.2, Math.max(-0.2, q.y + ((q.s ?? 0) - L.sy) / L.vh))),
      Math.round(tt.get(q) ?? 0),
      q.k,
      q.k === 3 ? Math.round(Math.min(2000, Math.max(0, (up.get(q.i ?? -1) ?? q.t) - q.t))) : 0,
    ]);
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  return {
    s: setNo(), c, k: p.k, v: r4(p.v), r: Math.round(r.score), touch: ev.some((q) => q.m === 1), vw: Math.round(L.vw), vh: Math.round(L.vh),
    // where the controls were (and which tiles were right, to know it is still the puzzle the AI solved)
    shapes: L.shapes.map((s) => ({ k: s.k, x: r4(s.x), y: r4(s.y), w: r4(s.w), h: r4(s.h), ...((s.k === "track" || s.k === "cell") && s.v != null ? { v: r4(s.v), ...(s.m != null ? { m: r4(s.m) } : {}) } : {}) })),
    e,
  };
}

/** strict: only numbers in range and known words get in (used by the server before anything is stored) */
const KINDS = ["frame", "box", "cell", "cap", "input", "img", "piece", "track", "thumb", "dial", "btn"];
const num = (x: unknown, a: number, b: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= a && x <= b;
export function checkMove(b: unknown): Omit<Move, "id" | "no"> | null {
  if (!b || typeof b !== "object") return null;
  const m = b as Record<string, unknown>;
  if (!num(m.s, 0, 99) || !Number.isInteger(m.s)) return null;
  if (!num(m.c, 0, 4) || !Number.isInteger(m.c) || typeof m.k !== "string" || !Object.hasOwn(UNIT, m.k) || !num(m.v, 0, 1e6) || !num(m.r, 0, 100)) return null;
  if (typeof m.touch !== "boolean" || !num(m.vw, 200, 8000) || !num(m.vh, 200, 8000)) return null;
  if (!Array.isArray(m.shapes) || m.shapes.length < 1 || m.shapes.length > 24 || !Array.isArray(m.e) || m.e.length < 1 || m.e.length > MAX_STEPS) return null;
  const shapes: Shape[] = [];
  for (const s of m.shapes as Record<string, unknown>[]) {
    if (!s || typeof s !== "object" || !KINDS.includes(s.k as string) || ![s.x, s.y, s.w, s.h].every((q) => num(q, -2, 3))) return null;
    if ((s.v !== undefined && !num(s.v, 0, 5000)) || (s.m !== undefined && !num(s.m, 0, 5000))) return null;
    shapes.push({ k: s.k as Shape["k"], x: s.x as number, y: s.y as number, w: s.w as number, h: s.h as number, ...(s.v !== undefined ? { v: s.v as number } : {}), ...(s.m !== undefined ? { m: s.m as number } : {}) });
  }
  const e: Step[] = [];
  let last = 0;
  for (const q of m.e as unknown[]) {
    if (!Array.isArray(q) || q.length !== 5 || !q.every((x) => Number.isInteger(x))) return null;
    const [x, y, t, k, h] = q as Step;
    if (!num(x, -200, 1200) || !num(y, -200, 1200) || !num(t, last, 3.6e6) || !num(k, 0, 3) || !num(h, 0, 2000)) return null;
    last = t;
    e.push([x, y, t, k, h]);
  }
  return { s: m.s, c: m.c, k: m.k, v: m.v, r: Math.round(m.r), touch: m.touch, vw: Math.round(m.vw), vh: Math.round(m.vh), shapes, e };
}
