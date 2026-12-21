"use client";

import { useEffect, useRef, useState } from "react";
import type { T } from "@/lib/i18n";
import { getEvents, type Ev } from "@/lib/observer";

/**
 * Your hand, replayed: the pointer trail of each check (red) over the straight lines a script would draw
 * between the same presses (blue, dashed). Played at double speed; a pause longer than a second is shortened
 * to one second and marked with a ring that grows while you were still.
 */
export default function Replay({ t, onClose }: { t: T; onClose(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const [label, setLabel] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    // the checks only (phase 0 = the landing, up to the tick)
    const all = getEvents();
    const firstTest = all.findIndex((e) => e.p > 0);
    const ev: Ev[] = all.filter((e, i) => e.p > 0 || (firstTest < 0 ? true : i < firstTest));
    const end = ev.findIndex((e, i) => i > firstTest && firstTest >= 0 && e.p === 0);
    const list = end > 0 ? ev.slice(0, end) : ev;
    if (!list.length) {
      setDone(true);
      return;
    }
    // compressed timeline: 2× speed, pauses capped at 1 s
    const times: number[] = [];
    let acc = 0;
    for (let i = 0; i < list.length; i++) {
      if (i) acc += Math.min(1000, list[i].t - list[i - 1].t) / 2;
      times.push(acc);
    }
    const keysBy = new Map<number, Ev[]>();
    for (const e of list) if (e.k === 3) keysBy.set(e.p, [...(keysBy.get(e.p) ?? []), e]);
    const css = getComputedStyle(document.documentElement);
    const red = css.getPropertyValue("--human").trim() || "#d93025";
    const blue = css.getPropertyValue("--machine").trim() || "#1a73e8";
    const line = css.getPropertyValue("--line").trim() || "#dadce0";
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.clientWidth, H = c.clientHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // fit the visitor's viewport (aspect at the time) into the canvas
    const aspect = innerWidth / innerHeight;
    const fw = Math.min(W, H * aspect), fh = fw / aspect;
    const ox = (W - fw) / 2, oy = (H - fh) / 2;
    const X = (e: Ev) => ox + e.x * fw, Y = (e: Ev) => oy + e.y * fh;

    let raf = 0;
    let shown = "";
    const t0 = performance.now();
    const draw = (now: number) => {
      const at = now - t0;
      let n = 0;
      while (n < list.length && times[n] <= at) n++;
      const cur = list[Math.max(0, n - 1)];
      const ph = cur.p;
      const lb = `${ph + 1} / 5 · ${t.names[ph]}`;
      if (lb !== shown) setLabel((shown = lb));
      g.clearRect(0, 0, W, H);
      g.strokeStyle = line;
      g.lineWidth = 1;
      g.strokeRect(ox + 0.5, oy + 0.5, fw - 1, fh - 1);
      // this check's events so far
      const seg: Ev[] = [];
      for (let i = 0; i < n; i++) if (list[i].p === ph) seg.push(list[i]);
      // machine: straight lines between presses
      const presses = seg.filter((e) => e.k === 1);
      g.setLineDash([6, 6]);
      g.strokeStyle = blue;
      g.lineWidth = 1.5;
      g.beginPath();
      presses.forEach((e, i) => (i ? g.lineTo(X(e), Y(e)) : g.moveTo(X(e), Y(e))));
      g.stroke();
      g.setLineDash([]);
      // you: the trail
      g.strokeStyle = red;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      let started = false;
      for (const e of seg) {
        if (e.k === 3) continue;
        if (!started) g.moveTo(X(e), Y(e));
        else g.lineTo(X(e), Y(e));
        started = true;
      }
      g.stroke();
      // presses
      for (const e of presses) {
        g.fillStyle = blue;
        g.beginPath();
        g.arc(X(e), Y(e), 4, 0, Math.PI * 2);
        g.fill();
      }
      // keys: your rhythm (red) against an even beat over the same span (blue)
      const allKeys = keysBy.get(ph) ?? [];
      if (allKeys.length > 1) {
        const k0 = allKeys[0].t, span = Math.max(1, allKeys[allKeys.length - 1].t - k0);
        const L = ox + 16, R = ox + fw - 16, yk = oy + fh * 0.62;
        g.fillStyle = blue;
        allKeys.forEach((_, i) => g.fillRect(L + ((R - L) * i) / (allKeys.length - 1) - 1, yk - 22, 2, 14));
        g.fillStyle = red;
        for (const e of seg) if (e.k === 3) g.fillRect(L + ((R - L) * (e.t - k0)) / span - 1.5, yk, 3, 14);
        g.strokeStyle = line;
        g.beginPath();
        g.moveTo(L, yk - 4);
        g.lineTo(R, yk - 4);
        g.stroke();
      }
      // a pause in progress
      if (n < list.length && n > 0) {
        const wait = at - times[n - 1];
        const real = list[n].t - list[n - 1].t;
        if (real > 300 && wait > 60) {
          const r = 6 + Math.min(1, wait / 500) * 18;
          g.strokeStyle = red;
          g.globalAlpha = 0.5;
          g.beginPath();
          g.arc(X(cur), Y(cur), r, 0, Math.PI * 2);
          g.stroke();
          g.globalAlpha = 1;
          g.fillStyle = red;
          g.font = "12px " + (css.getPropertyValue("--font").trim() || "sans-serif");
          g.fillText(`${(Math.min(real, wait * 2) / 1000).toFixed(1)} s`, X(cur) + r + 4, Y(cur) + 4);
        }
      }
      if (cur.k !== 3) {
        g.fillStyle = red;
        g.beginPath();
        g.arc(X(cur), Y(cur), 5, 0, Math.PI * 2);
        g.fill();
      }
      if (n < list.length) raf = requestAnimationFrame(draw);
      else setDone(true);
    };
    setDone(false);
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [run, t]);

  return (
    <div className="replaySheet" role="dialog" aria-modal="true" aria-label={t.replayTitle} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="replayCard">
        <header>
          <b>{t.replayTitle}</b>
          <span>{label}</span>
        </header>
        <canvas ref={ref} className="replayCanvas" />
        <p className="replayLegend">
          <span className="you">{t.you}</span>
          <span className="ideal">{t.ideal}</span>
          <span className="note">{t.replayNote}</span>
        </p>
        <div className="row">
          <button className="ghost" onClick={onClose}>{t.close}</button>
          <button className="primary" onClick={() => setRun((r) => r + 1)} disabled={!done}>{t.replayAgain}</button>
        </div>
      </div>
    </div>
  );
}
