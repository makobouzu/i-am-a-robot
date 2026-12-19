"use client";

import { useEffect, useRef, useState } from "react";
import { Frame, Verdict, cssVar, setupCanvas, useSquare, type TestProps } from "../ui";
import { fmt, signatureMetrics, strokeLength, type Stroke } from "@/lib/metrics";

export default function SignTest(p: TestProps) {
  const { t } = p;
  const [boxRef, size] = useSquare<HTMLDivElement>(400);
  const cv = useRef<HTMLCanvasElement>(null);
  const [first, setFirst] = useState<{ st: Stroke[]; s: number } | null>(null);
  const [second, setSecond] = useState<{ st: Stroke[]; s: number } | null>(null);
  const [short, setShort] = useState(false);
  const cur = useRef<Stroke[]>([]);
  const down = useRef(false);
  const [, force] = useState(0);

  const S = size;
  const paint = (g: CanvasRenderingContext2D, st: Stroke[], k: number, color: string, w: number) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = "round";
    for (const s of st) {
      if (!s.length) continue;
      g.beginPath();
      g.moveTo(s[0].x * k, s[0].y * k);
      for (const q of s) g.lineTo(q.x * k, q.y * k);
      if (s.length === 1) g.lineTo(s[0].x * k + 0.1, s[0].y * k);
      g.stroke();
    }
  };

  useEffect(() => {
    const c = cv.current;
    if (!c || !S) return;
    const g = setupCanvas(c, S, S);
    g.clearRect(0, 0, S, S);
    if (first && second) {
      g.globalCompositeOperation = "multiply";
      paint(g, first.st, S / first.s, cssVar("--machine"), 3);
      paint(g, second.st, S / second.s, cssVar("--human"), 3);
      g.globalCompositeOperation = "source-over";
      return;
    }
    // baseline
    g.strokeStyle = cssVar("--line");
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(S * 0.08, S * 0.72);
    g.lineTo(S * 0.92, S * 0.72);
    g.stroke();
    g.fillStyle = cssVar("--muted");
    g.font = `${Math.round(S * 0.08)}px system-ui, sans-serif`;
    g.fillText("×", S * 0.08, S * 0.68);
    paint(g, cur.current, 1, cssVar("--fg"), 2.6);
  });

  const local = (e: PointerEvent | React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (second) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    down.current = true;
    setShort(false);
    cur.current.push([local(e)]);
    force((n) => n + 1);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!down.current) return;
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const s = cur.current[cur.current.length - 1];
    for (const ev of evs.length ? evs : [e.nativeEvent]) s.push(local(ev));
    force((n) => n + 1);
  };
  const onUp = () => {
    down.current = false;
  };

  const clear = () => {
    cur.current = [];
    force((n) => n + 1);
  };
  const confirm = () => {
    if (strokeLength(cur.current) < S * 0.9) {
      setShort(true);
      return;
    }
    const v = { st: cur.current, s: S };
    cur.current = [];
    if (!first) setFirst(v);
    else setSecond(v);
  };
  const retry = () => {
    setFirst(null);
    setSecond(null);
    cur.current = [];
  };

  const res = first && second ? signatureMetrics(first.st.map(scale(first.s, 300)), second.st.map(scale(second.s, 300)), 300) : null;
  const lines = res ? [t.sigIoU(fmt(res.iou * 100, 1)), t.sigTime(fmt(res.timeA, 2), fmt(res.timeB, 2))] : [];

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.sigTitle}
      hint={res ? undefined : short ? t.sigShort : first ? t.sigSecond : t.sigFirst}
      footer={
        res ? (
          <>
            <button className="ghost" onClick={retry}>{t.retry}</button>
            <button className="primary" onClick={() => p.onDone({ id: "sign", score: res.score, lines })}>{t.next}</button>
          </>
        ) : (
          <>
            <button className="ghost" onClick={cur.current.length ? clear : p.onSkip}>{cur.current.length ? t.sigClear : t.skip}</button>
            <button className="primary" onClick={confirm} disabled={!cur.current.length}>
              {t.verify}
            </button>
          </>
        )
      }
    >
      {res ? (
        <Verdict t={t} score={res.score} lines={lines} note={t.sigView}>
          <div className="vizBox" ref={boxRef}>
            <canvas ref={cv} />
          </div>
        </Verdict>
      ) : (
        <div className="pad" ref={boxRef}>
          <canvas ref={cv} className="touch paper" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
          {first && <span className="padBadge">2 / 2</span>}
        </div>
      )}
    </Frame>
  );
}

const scale = (from: number, to: number) => (s: Stroke) => s.map((q) => ({ ...q, x: (q.x * to) / from, y: (q.y * to) / from }));
