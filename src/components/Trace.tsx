"use client";

import type { Ev, Layout } from "@/lib/observer";

/** what one check left behind: where its controls were, the trail, the presses and the keys (timing only) */
export interface Recorded {
  layout: Layout | null;
  events: Ev[];
}

/** One check as a still drawing: the controls in grey, the movement in one colour. The line draws itself once. */
export default function Trace({ rec, color, label }: { rec: Recorded; color: string; label: string }) {
  const L = rec.layout;
  const W = 160, H = 208;
  const vw = L?.vw ?? 1, vh = L?.vh ?? 1;
  const ev = rec.events.map((e) => ({ ...e, y: e.y + ((e.s ?? 0) - (L?.sy ?? 0)) / vh }));
  const moves = ev.filter((e) => e.k <= 2);
  const keys = ev.filter((e) => e.k === 3 && !e.u);
  const frame = L?.shapes.find((s) => s.k === "frame");
  const box = L?.shapes.some((s) => s.k === "box");
  // the frame of the check, with a margin; the first check happens on the open page, so show all of it
  let v = frame && !box ? { x: frame.x * vw - 12, y: frame.y * vh - 12, w: frame.w * vw + 24, h: frame.h * vh + 24 } : { x: 0, y: 0, w: vw, h: vh };
  if (box && frame) {
    const xs = [frame.x * vw, (frame.x + frame.w) * vw, ...moves.map((e) => e.x * vw)], ys = [frame.y * vh, (frame.y + frame.h) * vh, ...moves.map((e) => e.y * vh)];
    const x = Math.min(...xs) - 12, y = Math.min(...ys) - 12;
    v = { x, y, w: Math.max(...xs) + 12 - x, h: Math.max(...ys) + 12 - y };
  }
  const f = Math.min(W / v.w, H / v.h);
  const ox = (W - v.w * f) / 2, oy = (H - v.h * f) / 2;
  const X = (x: number) => ox + (x * vw - v.x) * f, Y = (y: number) => oy + (y * vh - v.y) * f;
  // with a finger there is no position between touches: join the presses only
  const pts = moves.some((e) => e.m) ? moves.filter((e, i) => e.k === 1 || (e.k === 0 && i > 0)) : moves;
  const step = Math.max(1, Math.floor(pts.length / 400));
  const d = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((e, i) => `${i ? "L" : "M"}${X(e.x).toFixed(1)} ${Y(e.y).toFixed(1)}`).join("");
  const inp = L?.shapes.find((s) => s.k === "input");
  const t0 = ev[0]?.t ?? 0, t1 = Math.max(t0 + 1, keys[keys.length - 1]?.t ?? 0);
  return (
    <svg className="trace" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {L?.shapes.filter((s) => s.k !== "piece" && s.k !== "thumb").map((s, i) => (
        <rect key={i} x={X(s.x)} y={Y(s.y)} width={s.w * vw * f} height={s.h * vh * f} rx={s.k === "dial" ? (s.w * vw * f) / 2 : 0}
          fill={s.k === "frame" ? "#fff" : s.k === "cell" || s.k === "cap" || s.k === "img" || s.k === "dial" ? "var(--soft)" : "none"} stroke="var(--line)" strokeWidth="0.8" />
      ))}
      <path className="traceLine" d={d} pathLength={1} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {moves.filter((e) => e.k === 1).map((e, i) => <circle key={i} cx={X(e.x)} cy={Y(e.y)} r="2.6" fill={color} />)}
      {/* keys: when each one was pressed, from when the check appeared */}
      {inp && keys.map((e, i) => (
        <line key={i} x1={X(inp.x) + 4 + ((inp.w * vw * f - 8) * (e.t - t0)) / (t1 - t0)} x2={X(inp.x) + 4 + ((inp.w * vw * f - 8) * (e.t - t0)) / (t1 - t0)}
          y1={Y(inp.y + inp.h) + 6} y2={Y(inp.y + inp.h) + 16} stroke={color} strokeWidth="1.6" />
      ))}
    </svg>
  );
}
