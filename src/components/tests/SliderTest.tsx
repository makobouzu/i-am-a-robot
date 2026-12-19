"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Frame, OK_MS, rng, setupCanvas, useSquare, type TestProps } from "../ui";
import { dragMetrics, fmt, type Sample } from "@/lib/metrics";

const PIECE = 52;
const TOL = 6; // px: a typical slider CAPTCHA forgives a few pixels

/** abstract generated "photo": no external images */
function paint(g: CanvasRenderingContext2D, W: number, H: number, seed: number) {
  const r = rng(seed);
  const hue = Math.floor(r() * 360);
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, `hsl(${hue} 30% 72%)`);
  grd.addColorStop(1, `hsl(${(hue + 60) % 360} 35% 58%)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `hsla(${(hue + r() * 120) % 360} 40% ${40 + r() * 40}% / 0.55)`;
    g.beginPath();
    g.arc(r() * W, r() * H, 8 + r() * W * 0.18, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(255,255,255,0.35)";
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    const y = r() * H;
    g.moveTo(0, y);
    g.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 80, W * 0.7, y + (r() - 0.5) * 80, W, y + (r() - 0.5) * 40);
    g.stroke();
  }
}

function piecePath(g: CanvasRenderingContext2D, x: number, y: number) {
  const s = PIECE, k = s / 5;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + s * 0.4, y);
  g.arc(x + s / 2, y, k, Math.PI, 0, false); // tab on top
  g.lineTo(x + s, y);
  g.lineTo(x + s, y + s * 0.4);
  g.arc(x + s, y + s / 2, k, -Math.PI / 2, Math.PI / 2, false); // tab on the right
  g.lineTo(x + s, y + s);
  g.lineTo(x, y + s);
  g.closePath();
}

export default function SliderTest(p: TestProps) {
  const { t } = p;
  const [round, setRound] = useState(0);
  const [boxRef, size] = useSquare<HTMLDivElement>(380);
  const W = size;
  const H = Math.round(W * 0.62);
  const geo = useMemo(() => {
    const r = rng((Date.now() ^ (round * 15485863)) >>> 0);
    return { seed: Math.floor(r() * 1e9), tx: 0.42 + r() * 0.36, ty: 0.25 + r() * 0.4 };
  }, [round]);
  const tx = Math.round(geo.tx * (W - PIECE));
  const ty = Math.round(geo.ty * (H - PIECE));
  const maxX = Math.max(1, W - PIECE - 10);
  const [x, setX] = useState(0);
  const [status, setStatus] = useState<"ok" | "bad" | null>(null);
  const bg = useRef<HTMLCanvasElement>(null);
  const pc = useRef<HTMLCanvasElement>(null);
  const samples = useRef<Sample[]>([]);
  const drag = useRef<{ x0: number; v0: number } | null>(null);

  useEffect(() => {
    if (!W || !bg.current || !pc.current) return;
    const g = setupCanvas(bg.current, W, H);
    paint(g, W, H, geo.seed);
    // the hole
    g.save();
    piecePath(g, tx, ty);
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.8)";
    g.lineWidth = 1.5;
    g.stroke();
    g.restore();
    // the piece: the same image, clipped
    const k = PIECE / 5;
    const pg = setupCanvas(pc.current, PIECE + k + 2, PIECE + k + 2);
    pg.translate(1, k + 1);
    pg.save();
    piecePath(pg, 0, 0);
    pg.clip();
    pg.translate(-tx, -ty);
    paint(pg, W, H, geo.seed);
    pg.restore();
    piecePath(pg, 0, 0);
    pg.strokeStyle = "#fff";
    pg.lineWidth = 2;
    pg.stroke();
  }, [W, H, tx, ty, geo.seed]);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (status === "ok") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStatus(null);
    drag.current = { x0: e.clientX, v0: x };
    samples.current = [{ v: x, t: e.timeStamp }];
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of list.length ? list : [e.nativeEvent]) {
      const v = Math.min(maxX, Math.max(0, drag.current.v0 + ev.clientX - drag.current.x0));
      samples.current.push({ v, t: ev.timeStamp });
    }
    setX(samples.current[samples.current.length - 1].v);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    const end = samples.current[samples.current.length - 1]?.v ?? 0;
    if (Math.abs(end - tx) > TOL || samples.current.length < 4) {
      setStatus("bad");
      setX(0);
      setRound((n) => n + 1);
      return;
    }
    const m = dragMetrics(samples.current, tx, 1.5);
    setStatus("ok");
    setTimeout(() => p.onDone({ id: "slide", score: m.score, tell: t.tSlide(fmt(m.err, 1), m.reversals) }), OK_MS);
  };

  const k = PIECE / 5;
  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.slideTitle}
      hint={t.slideHint}
      status={status}
      footer={<button className="ghost" onClick={p.onSkip}>{t.skip}</button>}
    >
      <div className="pad" ref={boxRef}>
        <div className="slider" style={{ width: W }}>
          <div className="sliderImg" style={{ height: H }}>
            <canvas ref={bg} />
            <canvas ref={pc} className="piece" style={{ transform: `translate(${x - 1}px, ${ty - k - 1}px)` }} />
          </div>
          <div className="track" data-target={tx} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <span className="trackFill" style={{ width: x + 24 }} />
            <span className="thumb" style={{ transform: `translateX(${x}px)` }} aria-hidden>
              ⟶
            </span>
          </div>
        </div>
      </div>
    </Frame>
  );
}
