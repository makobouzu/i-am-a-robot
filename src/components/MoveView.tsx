"use client";

import { useEffect, useMemo, useState } from "react";
import type { Move } from "@/lib/moves";

const GAP = 3000; // pauses are the point here, so they are kept up to 3 s

/** One person's move over the sketch of the check it was made on. Still in the list; at real speed when opened. */
export default function MoveView({ m, play = 0, w = 160, h = 200 }: { m: Move; play?: number; w?: number; h?: number }) {
  const g = useMemo(() => {
    let acc = Math.min(GAP, m.e[0][2]);
    const at = m.e.map((s, i) => (i ? (acc += Math.min(GAP, s[2] - m.e[i - 1][2])) : acc));
    const X = (s: { x: number }) => s.x * m.vw, Y = (s: { y: number }) => s.y * m.vh;
    const pts = m.e.map((s) => ({ x: (s[0] / 1000) * m.vw, y: (s[1] / 1000) * m.vh, k: s[3], hold: s[4] }));
    const frame = m.shapes.find((s) => s.k === "frame");
    const boxes = m.shapes.filter((s) => s.k !== "piece" && s.k !== "thumb");
    let x0 = 0, y0 = 0, x1 = m.vw, y1 = m.vh;
    if (frame) {
      x0 = X(frame); y0 = Y(frame); x1 = x0 + frame.w * m.vw; y1 = y0 + frame.h * m.vh;
      if (m.c === 0) for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    }
    const pad = 14;
    const f = Math.min(w / (x1 - x0 + 2 * pad), h / (y1 - y0 + 2 * pad));
    const ox = w / 2 - ((x0 + x1) / 2) * f, oy = h / 2 - ((y0 + y1) / 2) * f;
    return { at, f, end: at[at.length - 1], P: pts.map((p) => ({ ...p, x: ox + p.x * f, y: oy + p.y * f })), boxes: boxes.map((s) => ({ ...s, x: ox + X(s) * f, y: oy + Y(s) * f, w: s.w * m.vw * f, h: s.h * m.vh * f })) };
  }, [m, w, h]);

  const [now, setNow] = useState(Infinity);
  useEffect(() => {
    if (!play) return void setNow(Infinity);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      setNow(t - t0);
      if (t - t0 < g.end + 400) raf = requestAnimationFrame(step);
      else setNow(Infinity);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [play, g]);

  let n = 0;
  while (n < g.P.length && g.at[n] <= now) n++;
  const seen = g.P.slice(0, n);
  const line = seen.filter((p) => p.k <= 2);
  const typing = m.c === 2;
  const cur = line[line.length - 1];
  const red = "var(--human)";
  // a pause that is happening now
  const wait = n < g.P.length ? Math.min(GAP, now - (n ? g.at[n - 1] : 0)) : 0;
  const long = n < g.P.length && g.at[n] - (n ? g.at[n - 1] : 0) > 300 && wait > 60;
  const inp = g.boxes.find((s) => s.k === "input");
  const keys = g.P.map((p, i) => ({ ...p, t: m.e[i][2], i })).filter((p) => p.k === 3);
  const k0 = keys[0]?.t ?? 0, span = Math.max(1, (keys[keys.length - 1]?.t ?? 0) + (keys[keys.length - 1]?.hold ?? 0) - k0);
  const kx = (t: number) => (inp ? inp.x + 3 + ((inp.w - 6) * (t - k0)) / span : 0);
  return (
    <svg className="moveView" viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {g.boxes.map((s, i) => (
        <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.k === "dial" ? s.w / 2 : 0} strokeWidth="0.8"
          fill={s.k === "frame" ? "#fff" : ["cell", "cap", "img", "dial"].includes(s.k) ? "var(--soft)" : "none"} stroke="var(--line)" />
      ))}
      {typing ? (
        inp && keys.filter((p) => p.i < n).map((p) => <rect key={p.i} x={kx(p.t)} y={inp.y + inp.h + 6} width={Math.max(1.5, kx(p.t + p.hold) - kx(p.t))} height="9" fill={red} />)
      ) : (
        <>
          <polyline points={line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke={red} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
          {line.filter((p) => p.k === 1).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2.6" fill={red} />)}
          {cur && n < g.P.length && <circle cx={cur.x} cy={cur.y} r="3.4" fill={red} />}
          {long && cur && <circle cx={cur.x} cy={cur.y} r={5 + Math.min(1, wait / 1000) * 10} fill="none" stroke={red} opacity="0.5" />}
        </>
      )}
      {long && <text x="6" y="14" className="moveWait" fill={red}>{(wait / 1000).toFixed(1)} s</text>}
    </svg>
  );
}
