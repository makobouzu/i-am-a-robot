"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Frame, Verdict, cssVar, setupCanvas, useSquare, type TestProps } from "../ui";
import { fmt, lineMetrics, type LineResult, type Pt } from "@/lib/metrics";

const HIT = 26; // px tolerance around the targets

export default function LineTest(p: TestProps) {
  const { t } = p;
  const [boxRef, size] = useSquare<HTMLDivElement>(440);
  const cv = useRef<HTMLCanvasElement>(null);
  const [round, setRound] = useState(0);
  const [miss, setMiss] = useState(false);
  const [res, setRes] = useState<{ r: LineResult; pts: Pt[]; s0: number } | null>(null);
  const pts = useRef<Pt[]>([]);
  const drawing = useRef(false);

  // a slightly different slope each round
  const geo = useMemo(() => {
    const a = 0.3 + Math.random() * 0.4;
    const b = 0.3 + Math.random() * 0.4;
    return { a, b };
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  const S = size;
  const start = { x: S * 0.12, y: S * geo.a };
  const end = { x: S * 0.88, y: S * geo.b };

  const draw = (view?: { pts: Pt[]; s0: number }) => {
    const c = cv.current;
    if (!c || !S) return;
    const g = setupCanvas(c, S, S);
    const fg = cssVar("--fg");
    const accent = cssVar("--human");
    g.clearRect(0, 0, S, S);
    // guide
    g.setLineDash([3, 5]);
    g.strokeStyle = cssVar("--line");
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(start.x, start.y);
    g.lineTo(end.x, end.y);
    g.stroke();
    g.setLineDash([]);
    // targets
    g.fillStyle = fg;
    g.beginPath();
    g.arc(start.x, start.y, 9, 0, Math.PI * 2);
    g.fill();
    g.fillRect(end.x - 9, end.y - 9, 18, 18);
    const k = view ? S / view.s0 : 1;
    const path = view ? view.pts.map((q) => ({ ...q, x: q.x * k, y: q.y * k })) : pts.current;
    if (path.length < 2) return;
    let line = path;
    if (view) {
      // magnify the perpendicular deviation ×10
      const dx = end.x - start.x, dy = end.y - start.y;
      const L = Math.hypot(dx, dy);
      const nx = -dy / L, ny = dx / L;
      line = path.map((q) => {
        const d = (q.x - start.x) * nx + (q.y - start.y) * ny;
        return { ...q, x: q.x + nx * d * 9, y: q.y + ny * d * 9 };
      });
      g.strokeStyle = fg;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(start.x, start.y);
      g.lineTo(end.x, end.y);
      g.stroke();
    }
    g.strokeStyle = view ? accent : fg;
    g.lineWidth = view ? 1.6 : 2.4;
    g.lineJoin = g.lineCap = "round";
    g.beginPath();
    g.moveTo(line[0].x, line[0].y);
    for (const q of line) g.lineTo(q.x, q.y);
    g.stroke();
  };

  useEffect(() => {
    draw(res ? { pts: res.pts, s0: res.s0 } : undefined);
  });

  const local = (e: PointerEvent | React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (res) return;
    const q = local(e);
    if (Math.hypot(q.x - start.x, q.y - start.y) > HIT) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    setMiss(false);
    pts.current = [q];
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of evs.length ? evs : [e.nativeEvent]) pts.current.push(local(ev));
    draw();
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current = false;
    const q = local(e);
    pts.current.push(q);
    if (Math.hypot(q.x - end.x, q.y - end.y) > HIT || pts.current.length < 8) {
      setMiss(true);
      pts.current = [];
      draw();
      return;
    }
    setRes({ r: lineMetrics(pts.current, start, end), pts: pts.current.slice(), s0: S });
  };

  const retry = () => {
    setRes(null);
    pts.current = [];
    setRound((n) => n + 1);
  };
  const lines = res ? [t.lineDev(fmt(res.r.devPx, 2)), t.lineSpeed(fmt(res.r.speedCv * 100, 0))] : [];

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.lineTitle}
      hint={res ? undefined : miss ? t.lineMiss : t.lineHint}
      footer={
        res ? (
          <>
            <button className="ghost" onClick={retry}>{t.retry}</button>
            <button className="primary" onClick={() => p.onDone({ id: "line", score: res.r.score, lines })}>{t.next}</button>
          </>
        ) : (
          <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
        )
      }
    >
      {res ? (
        <Verdict t={t} score={res.r.score} lines={lines} note={t.lineView}>
          <div className="vizBox" ref={boxRef}>
            <canvas ref={cv} />
          </div>
        </Verdict>
      ) : (
        <div className="pad" ref={boxRef}>
          <canvas ref={cv} className="touch" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        </div>
      )}
    </Frame>
  );
}
