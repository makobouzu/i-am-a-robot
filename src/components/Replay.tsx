"use client";

import { useEffect, useRef, useState } from "react";
import type { T } from "@/lib/i18n";
import { getEvents, getLayout, type Ev, type Shape } from "@/lib/observer";

/**
 * Your hand, replayed — on a sketch of each check's own screen (the boxes where its controls were).
 * Red: what you did. Blue: what a script would do with the same presses — straight to the centre of each
 * control at an even pace, dragging at a constant speed to exactly the right place.
 * One check at a time, at real speed (pauses longer than 1.5 s are shortened); tap for the next check.
 */
type Pt = { x: number; y: number };
const SLIDE_MAX_PAD = 10; // SliderTest: maxX = width − piece − 10
const SLIDE_TOL = 6, ROT_TOL = 8;

export default function Replay({ t, onClose }: { t: T; onClose(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(0); // which check is playing
  const [count, setCount] = useState(5);
  const [label, setLabel] = useState("");
  const [done, setDone] = useState(false);
  const [touch, setTouch] = useState(false);
  const [keys, setKeys] = useState(false);

  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;

    // the five checks: phase 0 up to the tick of the box, then phases 1–4
    const all = getEvents();
    const firstTest = all.findIndex((e) => e.p > 0);
    const after = firstTest < 0 ? -1 : all.findIndex((e, i) => i > firstTest && e.p === 0);
    // page scroll: put every event in the coordinates of its check's screen picture
    const list = all.slice(0, after > 0 ? after : all.length).map((e) => {
      const L = getLayout(e.p);
      const dy = ((e.s ?? 0) - (L?.sy ?? 0)) / (L?.vh ?? innerHeight);
      return dy ? { ...e, y: e.y + dy } : e;
    });
    if (!list.length) return void setDone(true);

    // timeline at real speed, pauses ≤ 1.5 s
    const tl: number[] = [];
    let acc = 0;
    list.forEach((e, i) => {
      if (i) acc += Math.min(1500, e.t - list[i - 1].t);
      tl.push(acc);
    });
    const span = new Map<number, [number, number]>();
    list.forEach((e, i) => {
      const s = span.get(e.p);
      span.set(e.p, s ? [s[0], i] : [i, i]);
    });

    const css = getComputedStyle(document.documentElement);
    const red = css.getPropertyValue("--human").trim() || "#d93025";
    const blue = css.getPropertyValue("--machine").trim() || "#1a73e8";
    const line = css.getPropertyValue("--line").trim() || "#dadce0";
    const soft = css.getPropertyValue("--soft").trim() || "#f1f3f4";
    const muted = css.getPropertyValue("--muted").trim() || "#5f6368";
    const font = css.getPropertyValue("--font").trim() || "sans-serif";
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.clientWidth, H = c.clientHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    type Plan = {
      ph: number;
      i0: number;
      i1: number;
      shapes: Shape[];
      view: { x: number; y: number; w: number; h: number };
      vw: number;
      vh: number;
      way: { p: Pt; t: number; v?: number }[]; // machine: position (and control value) at time
      taps: { e: Ev; c: Pt }[]; // your presses and the centre of what each pressed
      keyLen: number; // characters in the answer (text check)
      touch: boolean;
      drag: null | { kind: "slide" | "rot"; target: number; max: number; track: Shape; thumb: Shape };
    };
    const center = (s: Shape): Pt => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 });
    const inside = (s: Shape, e: Ev) => e.x >= s.x && e.x <= s.x + s.w && e.y >= s.y && e.y <= s.y + s.h;
    const plans: Plan[] = [];
    for (const [ph, [i0, i1]] of [...span.entries()].sort((a, b) => a[0] - b[0])) {
      const L = getLayout(ph);
      const shapes = L?.shapes ?? [];
      const vw = L?.vw ?? innerWidth, vh = L?.vh ?? innerHeight;
      const frame = shapes.find((s) => s.k === "frame");
      const mx = 16 / vw, my = 16 / vh;
      const view = frame && ph > 0 ? { x: frame.x - mx, y: frame.y - my, w: frame.w + 2 * mx, h: frame.h + 2 * my } : { x: 0, y: 0, w: 1, h: 1 };
      const track = shapes.find((s) => s.k === "track");
      const thumb = shapes.find((s) => s.k === "thumb");
      const dial = shapes.find((s) => s.k === "dial");
      let drag: Plan["drag"] = null;
      if (track && thumb && track.v != null) {
        drag = dial
          ? { kind: "rot", target: track.v, max: track.m ?? track.w * vw - thumb.w * vw, track, thumb }
          : { kind: "slide", target: track.v, max: Math.max(1, track.w * vw - thumb.w * vw - SLIDE_MAX_PAD), track, thumb };
      }
      // machine: what a script would do on this screen — only the right answer, at an even pace
      const ev = list.slice(i0, i1 + 1);
      const start: Pt = { x: ev[0].x, y: ev[0].y };
      const T0 = tl[i0], T1 = Math.max(tl[i1], T0 + 1);
      const btn = shapes.filter((s) => s.k === "btn").sort((a, b) => b.x - a.x)[0]; // the primary button is on the right
      const box = shapes.find((s) => s.k === "box");
      const cells = shapes.filter((s) => s.k === "cell");
      let way: Plan["way"];
      if (drag) {
        // drags: straight to the handle, one constant-speed move to exactly the target — done early
        const d = drag;
        const y = d.thumb.y + d.thumb.h / 2;
        const x0 = d.track.x + d.thumb.w / 2;
        const toX = (v: number) => x0 + (d.kind === "slide" ? v : (v / 360) * d.max) / vw;
        way = [
          { p: start, t: T0 },
          { p: { x: toX(0), y }, t: T0 + 400, v: 0 },
          { p: { x: toX(d.target), y }, t: T0 + 1100, v: d.target },
        ];
      } else if (cells.length) {
        // the image grid: the right tiles only, in reading order, then Verify
        const right = cells.filter((s) => s.v === 1).sort((a, b) => a.y - b.y || a.x - b.x);
        const stops = [...right.map(center), ...(btn ? [center(btn)] : [])];
        way = [{ p: start, t: T0 }, ...stops.map((p, k) => ({ p, t: T0 + ((T1 - T0) * (k + 1)) / stops.length }))];
      } else if (box) {
        way = [{ p: start, t: T0 }, { p: center(box), t: T1 }];
      } else way = [{ p: start, t: T0 }];
      // your presses, each paired with the centre of what it pressed (to show how far off it was)
      const hits = shapes.filter((s) => s.k === "box" || s.k === "cell" || s.k === "btn" || s.k === "input");
      const taps = ev
        .filter((e) => e.k === 1 && !(drag && (inside(drag.track, e) || inside(drag.thumb, e))))
        .map((e) => {
          const hit = hits.filter((s) => inside(s, e)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
          return { e, c: hit ? center(hit) : { x: e.x, y: e.y } };
        });
      const keyLen = shapes.find((s) => s.k === "cap")?.v ?? 0;
      plans.push({ ph, i0, i1, shapes, view, vw, vh, way, drag, taps, keyLen, touch: ev.some((e) => e.m) });
    }

    setCount(plans.length);
    const plan = plans[Math.min(step, plans.length - 1)];
    setLabel(`${plan.ph + 1} / 5 · ${t.names[plan.ph]}`);
    setTouch(plan.touch);
    setKeys(list.slice(plan.i0, plan.i1 + 1).some((e) => e.k === 3 && !e.u));
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const at = tl[plan.i0] + (now - t0);
      let n = plan.i0;
      while (n <= plan.i1 && tl[n] <= at) n++;
      // the pointer now (key and scroll events do not move it)
      let ci = Math.max(plan.i0, n - 1);
      while (ci > plan.i0 && list[ci].k > 2) ci--;
      const cur = list[ci];

      // fit this check's frame into the canvas
      const { view, vw, vh } = plan;
      const aspect = (view.w * vw) / (view.h * vh);
      const fw = Math.min(W, H * aspect), fh = fw / aspect;
      const ox = (W - fw) / 2, oy = (H - fh) / 2;
      const X = (x: number) => ox + ((x - view.x) / view.w) * fw;
      const Y = (y: number) => oy + ((y - view.y) / view.h) * fh;
      const R = (s: Shape) => [X(s.x), Y(s.y), (s.w / view.w) * fw, (s.h / view.h) * fh] as const;
      const px = fw / (view.w * vw); // canvas px per screen px

      g.clearRect(0, 0, W, H);
      g.save();

      const seg: Ev[] = [];
      for (let i = plan.i0; i < n && i <= plan.i1; i++) seg.push(list[i]);
      const downs = seg.filter((e) => e.k === 1);

      // your slider value, from your drag so far
      let yourV = 0;
      if (plan.drag) {
        const d = plan.drag;
        let v0 = 0, x0 = 0, dragging = false;
        for (const e of seg) {
          if (e.k === 1 && (inside(d.track, e) || inside(d.thumb, e))) {
            dragging = true;
            x0 = e.x;
          } else if (e.k === 0 && dragging) {
            const dx = (e.x - x0) * vw;
            yourV = d.kind === "slide" ? Math.min(d.max, Math.max(0, v0 + dx)) : Math.min(360, Math.max(0, v0 + (dx / d.max) * 360));
          } else if (e.k === 2 && dragging) {
            dragging = false;
            const tol = d.kind === "slide" ? SLIDE_TOL : ROT_TOL;
            v0 = Math.abs(yourV - d.target) > tol ? 0 : yourV; // a miss starts a new puzzle at 0
            yourV = v0;
          }
        }
      }
      // the machine at this moment
      const w = plan.way;
      let mp: Pt = w[0].p, mv = 0;
      for (let k = 0; k < w.length; k++) {
        if (at < w[k].t) break;
        mp = w[k].p;
        if (w[k].v != null) mv = w[k].v!;
        if (k + 1 < w.length && at < w[k + 1].t) {
          const f = (at - w[k].t) / (w[k + 1].t - w[k].t);
          mp = { x: w[k].p.x + (w[k + 1].p.x - w[k].p.x) * f, y: w[k].p.y + (w[k + 1].p.y - w[k].p.y) * f };
          if (w[k].v != null && w[k + 1].v != null) mv = w[k].v! + (w[k + 1].v! - w[k].v!) * f;
        }
      }

      // ---- the screen sketch
      for (const s of plan.shapes) {
        const [x, y, ww, hh] = R(s);
        g.lineWidth = 1;
        if (s.k === "frame") {
          g.fillStyle = "#fff";
          g.fillRect(x, y, ww, hh);
          g.strokeStyle = line;
          g.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
        } else if (s.k === "box") {
          g.strokeStyle = "#c1c1c1";
          g.lineWidth = 2;
          g.strokeRect(x, y, ww, hh);
        } else if (s.k === "cell") {
          const tapped = downs.filter((e) => inside(s, e)).length % 2 === 1;
          g.fillStyle = tapped ? "rgba(217, 48, 37, 0.14)" : soft;
          g.fillRect(x + 1, y + 1, ww - 2, hh - 2);
        } else if (s.k === "cap" || s.k === "img") {
          g.fillStyle = soft;
          g.fillRect(x, y, ww, hh);
        } else if (s.k === "input" || s.k === "btn" || s.k === "track") {
          g.strokeStyle = line;
          g.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
        } else if (s.k === "dial") {
          g.fillStyle = soft;
          g.beginPath();
          g.ellipse(x + ww / 2, y + hh / 2, ww / 2, hh / 2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }

      // sliders: where the piece / figure is now — yours (red) and the machine's (blue, dashed)
      if (plan.drag) {
        const d = plan.drag;
        const [tx, ty, , th] = R(d.track);
        const thW = (d.thumb.w / view.w) * fw;
        const off = (v: number) => (d.kind === "slide" ? v : (v / 360) * d.max) * px;
        const knob = (v: number, col: string, dash: boolean) => {
          g.strokeStyle = col;
          g.lineWidth = 2;
          g.setLineDash(dash ? [4, 4] : []);
          g.strokeRect(tx + off(v) + 1, ty + 1, thW - 2, th - 2);
          g.setLineDash([]);
        };
        if (d.kind === "slide") {
          const img = plan.shapes.find((s) => s.k === "img");
          const pc = plan.shapes.find((s) => s.k === "piece");
          if (img && pc) {
            const [ix] = R(img);
            const [, py, pw, ph] = R(pc);
            const sq = Math.min(pw, ph) * 0.84;
            const atX = (v: number) => ix + v * px;
            g.lineWidth = 1.5;
            g.strokeStyle = muted;
            g.setLineDash([3, 3]);
            g.strokeRect(atX(d.target) + 1, py + ph - sq, sq, sq); // the gap to fill
            g.lineWidth = 2;
            g.strokeStyle = blue;
            g.setLineDash([4, 4]);
            g.strokeRect(atX(mv) + 1, py + ph - sq, sq, sq);
            g.setLineDash([]);
            g.strokeStyle = red;
            g.strokeRect(atX(yourV) + 1, py + ph - sq, sq, sq);
          }
        } else {
          const dial = plan.shapes.find((s) => s.k === "dial");
          if (dial) {
            const [dx, dy, dw, dh] = R(dial);
            const cx = dx + dw / 2, cy = dy + dh / 2, r = Math.min(dw, dh) * 0.42;
            const arm = (v: number, col: string, dash: boolean) => {
              const a = ((v - d.target) * Math.PI) / 180 - Math.PI / 2; // straight up = upright
              g.strokeStyle = col;
              g.lineWidth = 3;
              g.setLineDash(dash ? [6, 5] : []);
              g.beginPath();
              g.moveTo(cx, cy);
              g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
              g.stroke();
              g.setLineDash([]);
            };
            g.fillStyle = muted;
            g.fillRect(cx - 1, cy - r - 12, 2, 8); // the upright mark
            arm(mv, blue, true);
            arm(yourV, red, false);
          }
        }
        knob(mv, blue, true);
        knob(yourV, red, false);
      }

      // a strip of beats: the machine's even ones (blue, top) over yours (red, bottom)
      const strip = (x0: number, x1: number, y0: number, title: string) => {
        g.fillStyle = muted;
        g.font = `11px ${font}`;
        g.fillText(title, x0, y0 - 4, x1 - x0);
        g.strokeStyle = line;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x0, y0 + 14.5);
        g.lineTo(x1, y0 + 14.5);
        g.stroke();
      };

      // keys, on one time axis from when the check appeared:
      // the machine types the answer at once at an even speed (blue); you (red) — bar length = how long each key
      // was held, × = deleted, and a dashed line where an answer was sent and judged wrong (a new puzzle follows)
      const keysAll = list.slice(plan.i0, plan.i1 + 1).filter((e) => e.k === 3 && !e.u);
      if (keysAll.length > 1) {
        const inp = plan.shapes.find((s) => s.k === "input");
        const [ix, iy, iw, ih] = inp ? R(inp) : [ox + 16, oy + fh * 0.6, fw - 32, 0];
        const ups = new Map<number, number>();
        for (let i = plan.i0; i <= plan.i1; i++) if (list[i].k === 4 && list[i].i != null) ups.set(list[i].i!, list[i].t);
        // answers sent: Enter, or a press on the main button; all but the last were wrong
        const send = plan.shapes.filter((s) => s.k === "btn").sort((a, b) => b.x - a.x)[0];
        const sends = list.slice(plan.i0, plan.i1 + 1).filter((e) => (e.k === 3 && e.u) || (e.k === 1 && send && inside(send, e)));
        const misses = sends.slice(0, -1);
        const A0 = list[plan.i0].t;
        const MK0 = 700, MKS = 260; // the machine: starts 0.7 s in, one key every 260 ms — even, not superhuman
        const mk = plan.keyLen || keysAll.filter((e) => !e.d).length;
        const yourEnd = Math.max(...keysAll.map((e) => ups.get(e.i ?? -1) ?? e.t));
        const A1 = Math.max(yourEnd, A0 + MK0 + mk * MKS) + 200;
        const L = ix + 8, Rr = ix + iw - 8, yk = iy + ih + 24;
        const tx = (tt: number) => L + ((Rr - L) * (tt - A0)) / (A1 - A0);
        strip(L, Rr, yk, t.replayKeys);
        const nowT = list[Math.max(plan.i0, n - 1)].t;
        g.fillStyle = blue;
        for (let i = 0; i < mk; i++) {
          const tt = A0 + MK0 + i * MKS;
          if (at - tl[plan.i0] >= MK0 + i * MKS) g.fillRect(tx(tt) - 1, yk, 2, 12);
        }
        let chars = 0;
        let mi = 0;
        for (const e of seg) {
          // a wrong answer: mark it and start the field again
          while (mi < misses.length && misses[mi].t <= e.t) {
            const x = tx(misses[mi].t);
            g.strokeStyle = red;
            g.lineWidth = 1.5;
            g.setLineDash([3, 3]);
            g.beginPath();
            g.moveTo(x, yk - 2);
            g.lineTo(x, yk + 32);
            g.stroke();
            g.setLineDash([]);
            g.fillStyle = red;
            g.font = `bold 11px ${font}`;
            g.fillText(t.replayMiss, x + 4, yk + 42);
            chars = 0;
            mi++;
          }
          if (e.k !== 3 || e.u) continue;
          const x = tx(e.t);
          const upT = ups.get(e.i ?? -1);
          const shownUp = upT != null && upT <= nowT ? upT : nowT;
          if (e.d) {
            chars = Math.max(0, chars - 1);
            g.strokeStyle = red;
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(x - 5, yk + 17);
            g.lineTo(x + 5, yk + 29);
            g.moveTo(x + 5, yk + 17);
            g.lineTo(x - 5, yk + 29);
            g.stroke();
          } else {
            chars++;
            g.fillStyle = red;
            g.fillRect(x - 1.5, yk + 17, Math.max(3, tx(shownUp) - x), 12);
          }
        }
        // what the field really held (its length is recorded on every change; falls back to counting keys)
        let held = -1;
        for (const e of seg) if (e.k === 6 && e.l != null) held = e.l;
        if (held >= 0) {
          const lastMiss = misses.filter((m) => m.t <= nowT).pop();
          const lastLen = [...seg].reverse().find((e) => e.k === 6);
          chars = lastMiss && lastLen && lastLen.t < lastMiss.t ? 0 : held;
        }
        if (inp) {
          g.fillStyle = muted;
          for (let i = 0; i < Math.min(chars, 24); i++) {
            g.beginPath();
            g.arc(ix + 12 + i * 10, iy + ih / 2, 2.5, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // taps: when you pressed, against an even beat — at the top of the screen picture
      const taps = plan.taps;
      const mTaps = w.slice(1);
      const typing = keysAll.length > 1;
      if (taps.length > 2 && !plan.drag && !typing) {
        const [fx, fy, fwid] = (() => {
          const f = plan.shapes.find((s) => s.k === "frame");
          return f ? R(f) : [ox, oy, fw];
        })();
        const L = fx + 16, Rr = fx + fwid - 16, yk = fy + 24;
        const a0 = taps[0].e.t, a1 = Math.max(a0 + 1, taps[taps.length - 1].e.t);
        strip(L, Rr, yk, t.replayTaps);
        g.fillStyle = blue;
        mTaps.forEach((q, i) => {
          if (q.t <= at) g.fillRect(L + ((Rr - L) * i) / Math.max(1, mTaps.length - 1) - 1, yk, 2, 12);
        });
        g.fillStyle = red;
        for (const q of taps) if (q.e.t <= cur.t) g.fillRect(L + ((Rr - L) * (q.e.t - a0)) / (a1 - a0) - 1.5, yk + 17, 3, 12);
      }

      if (!typing) {
      // ---- the machine: its straight, dashed path and its cursor
      g.setLineDash([6, 6]);
      g.strokeStyle = blue;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(X(w[0].p.x), Y(w[0].p.y));
      for (const q of w) if (q.t <= at) g.lineTo(X(q.p.x), Y(q.p.y));
      g.lineTo(X(mp.x), Y(mp.y));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = blue;
      for (const q of w.slice(1)) {
        if (q.t > at) break;
        g.beginPath();
        g.arc(X(q.p.x), Y(q.p.y), 3.5, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = blue;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(X(mp.x), Y(mp.y), 6, 0, Math.PI * 2);
      g.stroke();

      // ---- you: the trail (with a finger, only while it touched the screen), presses and pauses
      g.strokeStyle = red;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      let started = false;
      for (const e of seg) {
        if (e.k > 2) continue;
        if (!started || (e.m && e.k === 1)) g.moveTo(X(e.x), Y(e.y));
        else g.lineTo(X(e.x), Y(e.y));
        started = true;
      }
      g.stroke();
      // with a finger: the order of your taps, as thin lines from one to the next
      if (plan.touch && downs.length > 1) {
        g.strokeStyle = red;
        g.lineWidth = 1.5;
        g.globalAlpha = 0.7;
        g.beginPath();
        downs.forEach((e, k) => (k ? g.lineTo(X(e.x), Y(e.y)) : g.moveTo(X(e.x), Y(e.y))));
        g.stroke();
        g.globalAlpha = 1;
      }
      // each press: its distance from the centre of what it pressed
      for (const q of taps) {
        const e = q.e;
        if (e.t > cur.t) break;
        g.strokeStyle = red;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(X(e.x), Y(e.y));
        g.lineTo(X(q.c.x), Y(q.c.y));
        g.stroke();
      }
      g.fillStyle = red;
      for (const e of downs) {
        g.beginPath();
        g.arc(X(e.x), Y(e.y), plan.touch ? 5 : 3.5, 0, Math.PI * 2);
        g.fill();
      }
      // a finger lifted: no position until the next touch, so show where it last was, hollow
      const lifted = plan.touch && cur.k === 2;
      if (n <= plan.i1 && n > plan.i0) {
        const wait = at - tl[n - 1];
        const real = list[n].t - list[n - 1].t;
        if (real > 300 && wait > 60) {
          const r = 6 + Math.min(1, wait / 500) * 18;
          g.strokeStyle = red;
          g.globalAlpha = 0.5;
          g.beginPath();
          g.arc(X(cur.x), Y(cur.y), r, 0, Math.PI * 2);
          g.stroke();
          g.globalAlpha = 1;
          g.fillStyle = red;
          g.font = `12px ${font}`;
          g.fillText(`${(Math.min(real, wait) / 1000).toFixed(1)} s`, X(cur.x) + r + 4, Y(cur.y) + 4);
        }
      }
      g.beginPath();
      g.arc(X(cur.x), Y(cur.y), 5, 0, Math.PI * 2);
      if (lifted) {
        g.strokeStyle = red;
        g.lineWidth = 2;
        g.stroke();
      } else {
        g.fillStyle = red;
        g.fill();
      }
      }
      g.restore();

      if (at < tl[plan.i1] + 600) raf = requestAnimationFrame(draw);
      else setDone(true);
    };
    setDone(false);
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [run, step, t]);

  const last = step >= count - 1;
  const next = () => {
    if (!done) return;
    if (last) {
      setStep(0);
      setRun((r) => r + 1);
    } else setStep((s) => s + 1);
  };

  return (
    <div className="replaySheet" role="dialog" aria-modal="true" aria-label={t.replayTitle} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="replayCard">
        <header>
          <b>{t.replayTitle}</b>
          <span>{label}</span>
        </header>
        <canvas ref={ref} className="replayCanvas" onClick={() => setRun((r) => r + 1)} />
        <p className="replayLegend">
          <span className="you">{t.you}</span>
          <span className="ideal">{t.ideal}</span>
          {keys && <span className="del">{t.replayDel}</span>}
          {keys && <span className="miss">{t.replayMiss}</span>}
          <span className="note">{touch ? t.replayTouch : t.replayNote}</span>
        </p>
        <div className="row">
          <button className="ghost" onClick={onClose}>{t.close}</button>
          <button className="primary" onClick={next} disabled={!done}>{last ? t.replayAgain : t.replayNext}</button>
        </div>
      </div>
    </div>
  );
}
