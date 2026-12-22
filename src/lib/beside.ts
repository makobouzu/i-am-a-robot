import type { Ev, Layout, Shape } from "./observer";
import type { AiRun } from "./puzzle";

/** the AI's hand, moved onto the visitor's screen: the same tile, button or slot, at the same place inside it */
export interface AiPoint {
  x: number;
  y: number;
  t: number; // ms from when the check appeared, pauses shortened like the visitor's
  raw: number; // the same, as it really was
  down?: true;
  v?: number; // slider value while dragging, in the visitor's units
}
export interface AiHand {
  pts: AiPoint[];
  keys: { t: number; raw: number; hold: number }[]; // hold: how long the key was down
  lead: number; // how long it looked at the check before moving at all (ms, as it really was)
  end: number;
}
const CAP = 1500;
const inside = (s: Shape, e: { x: number; y: number }) => e.x >= s.x && e.x <= s.x + s.w && e.y >= s.y && e.y <= s.y + s.h;
const of = (L: Layout, k: Shape["k"]) => L.shapes.filter((s) => s.k === k);

export function besideYou(run: AiRun | null, phase: number, you: Layout | null): AiHand | null {
  const rec = run?.trail[phase];
  const L = rec?.layout;
  if (!rec || !L || !you || !rec.events.length) return null;
  // the puzzle must be the same one (e.g. photos were added since the AI was recorded)
  const right = (l: Layout) => of(l, "cell").map((s) => (s.v === 1 ? 1 : 0)).join("");
  if (right(L) !== right(you)) return null;

  const ev: Ev[] = rec.events.map((e) => ({ ...e, y: e.y + ((e.s ?? 0) - L.sy) / L.vh }));
  const lead = rec.lead;
  const t0 = ev[0].t - lead;
  // sliding and turning: nothing to see until it takes hold of the handle, so start almost at once
  const drags = of(L, "track").length > 0;
  let acc = drags ? 0 : Math.min(CAP, lead);
  const tl = ev.map((e, i) => (i ? (acc += Math.min(CAP, e.t - ev[i - 1].t)) : acc));

  // one spot on the AI's screen → the same spot of the same control on yours
  const spot = (e: { x: number; y: number }) => {
    const hit = L.shapes
      .map((s) => ({ s, i: of(L, s.k).indexOf(s) }))
      .filter((q) => q.s.k !== "piece" && q.s.k !== "thumb" && inside(q.s, e) && of(you, q.s.k)[q.i])
      .sort((a, b) => a.s.w * a.s.h - b.s.w * b.s.h)[0];
    if (!hit) return { x: e.x, y: e.y };
    const m = of(you, hit.s.k)[hit.i];
    // keep the distance from the centre in px, so its precision is shown as it was
    return { x: m.x + m.w / 2 + ((e.x - hit.s.x - hit.s.w / 2) * L.vw) / you.vw, y: m.y + m.h / 2 + ((e.y - hit.s.y - hit.s.h / 2) * L.vh) / you.vh };
  };

  const tr = of(L, "track")[0], th = of(L, "thumb")[0], tr2 = of(you, "track")[0], th2 = of(you, "thumb")[0];
  const ptr = ev.map((e, i) => ({ e, i })).filter((q) => q.e.k <= 2);
  if (!ptr.length) return null;
  // anchors: the first position, every press and release, the last position
  const at = new Map<number, { x: number; y: number }>();
  const val = new Map<number, number>();
  const dial = of(L, "dial").length > 0;
  let grab: { x: number; to: { x: number; y: number } } | null = null;
  ptr.forEach(({ e }, n) => {
    const drag = tr && tr2 && th && th2 && tr.v && tr2.v;
    if (drag && e.k === 1 && inside(tr, e)) {
      grab = { x: e.x, to: { x: tr2.x + th2.w / 2, y: th2.y + th2.h / 2 } };
      at.set(n, grab.to);
      val.set(n, 0);
    } else if (grab && drag) {
      const dx = (e.x - grab.x) * L.vw;
      // same fraction of the way to the target
      const v = dial ? (dx / (tr.m ?? 1)) * 360 : (dx / tr.v!) * tr2.v!;
      const px = dial ? (v / 360) * (tr2.m ?? 1) : v;
      at.set(n, { x: grab.to.x + px / you.vw, y: grab.to.y });
      val.set(n, v);
      if (e.k === 2) grab = null;
    } else if (e.k > 0 || n === 0 || n === ptr.length - 1) at.set(n, spot(e));
  });
  // between two anchors: the same path, turned and scaled to join them
  const A = [...at.keys()].sort((a, b) => a - b);
  const pts: AiPoint[] = ptr.map(({ e, i }, n) => {
    const base = { t: tl[i], raw: e.t - t0, ...(e.k === 1 ? { down: true as const } : {}), ...(val.has(n) ? { v: val.get(n) } : {}) };
    const own = at.get(n);
    if (own) return { ...own, ...base };
    const i1 = A.findIndex((a) => a > n), a = A[i1 - 1], b = A[i1];
    const P = (q: { x: number; y: number }, l: Layout) => [q.x * l.vw, q.y * l.vh];
    const [ax, ay] = P(ptr[a].e, L), [bx, by] = P(ptr[b].e, L), [ex, ey] = P(e, L);
    const [cx, cy] = P(at.get(a)!, you), [dx, dy] = P(at.get(b)!, you);
    const ux = bx - ax, uy = by - ay, n2 = ux * ux + uy * uy;
    if (!n2) return { ...at.get(a)!, ...base };
    const f = ((ex - ax) * ux + (ey - ay) * uy) / n2, g = ((ey - ay) * ux - (ex - ax) * uy) / n2;
    const wx = dx - cx, wy = dy - cy;
    return { x: (cx + f * wx - g * wy) / you.vw, y: (cy + f * wy + g * wx) / you.vh, ...base };
  });
  const keys = ev.map((e, i) => ({ e, i })).filter((q) => q.e.k === 3 && !q.e.u).map((q) => ({ t: tl[q.i], raw: q.e.t - t0, hold: Math.max(0, (ev.find((u) => u.k === 4 && u.i === q.e.i)?.t ?? q.e.t) - q.e.t) }));
  // its cursor jumps in from wherever the browser tool left it: on the checks, begin at its first press
  const go = phase > 0 ? Math.max(0, pts.findIndex((q) => q.down)) : 0;
  const shown = pts.slice(go);
  const early = drags ? shown[0].t - 300 : 0;
  return { pts: shown.map((q) => ({ ...q, t: q.t - early })), keys, lead, end: acc - early };
}
