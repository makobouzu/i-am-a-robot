"use client";

import { useMemo, useRef, useState } from "react";
import { Frame, OK_MS, useSquare, type TestProps } from "../ui";
import { UprightFigure } from "../icons";
import { dragMetrics, fmt, type Sample } from "@/lib/metrics";

const TOL = 8; // degrees forgiven — like the real thing
const THUMB = 52;

export default function RotateTest(p: TestProps) {
  const { t } = p;
  const [round, setRound] = useState(0);
  const a0 = useMemo(() => 60 + Math.random() * 240, [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = (360 - a0) % 360; // slider value (in degrees) that makes it upright
  const [boxRef, size] = useSquare<HTMLDivElement>(340);
  const trackW = size;
  const maxX = Math.max(1, trackW - THUMB);
  const [deg, setDeg] = useState(0);
  const [status, setStatus] = useState<"ok" | "bad" | null>(null);
  const samples = useRef<Sample[]>([]);
  const drag = useRef<{ x0: number; d0: number } | null>(null);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (status === "ok") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStatus(null);
    drag.current = { x0: e.clientX, d0: deg };
    samples.current = [{ v: deg, t: e.timeStamp }];
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of list.length ? list : [e.nativeEvent]) {
      const d = Math.min(360, Math.max(0, drag.current.d0 + ((ev.clientX - drag.current.x0) / maxX) * 360));
      samples.current.push({ v: d, t: ev.timeStamp });
    }
    setDeg(samples.current[samples.current.length - 1].v);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    const end = samples.current[samples.current.length - 1]?.v ?? 0;
    if (Math.abs(end - target) > TOL || samples.current.length < 4) {
      setStatus("bad");
      setDeg(0);
      setRound((n) => n + 1);
      return;
    }
    const m = dragMetrics(samples.current, target, 1);
    setStatus("ok");
    setTimeout(() => p.onDone({ id: "rotate", score: m.score, tell: t.tRot(fmt(m.err, 1), m.reversals) }), OK_MS);
  };

  const x = (deg / 360) * maxX;
  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.rotTitle}
      hint={t.rotHint}
      status={status}
      footer={<button className="ghost" onClick={p.onSkip}>{t.skip}</button>}
    >
      <div className="pad rotatePad" ref={boxRef}>
        <div className="rotate" style={{ width: size }}>
          <div className="dial" style={{ width: size * 0.78, height: size * 0.78 }}>
            <svg viewBox="0 0 100 100" style={{ transform: `rotate(${a0 + deg}deg)` }} aria-hidden>
              <UprightFigure />
            </svg>
          </div>
          <div className="track" data-target={target} data-max={maxX} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <span className="trackFill" style={{ width: x + THUMB / 2 }} />
            <span className="thumb" style={{ transform: `translateX(${x}px)` }} aria-hidden>
              ↻
            </span>
          </div>
        </div>
      </div>
    </Frame>
  );
}
