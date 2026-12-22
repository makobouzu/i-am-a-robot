"use client";

import { isTypingKey } from "@/lib/keys";
import { noteLength } from "@/lib/observer";
import { useEffect, useMemo, useRef, useState } from "react";
import { Frame, OK_MS, rng, type TestProps } from "../ui";
import { seeds } from "@/lib/puzzle";
import { keystrokeMetrics } from "@/lib/metrics";

const ALPHA = "ACEFHKMNPRTWY369"; // no look-alikes (A/4, X/7…)
const LEN = 6;

function makeRound(seed: number) {
  const r = rng(seed);
  const code = Array.from({ length: LEN }, () => ALPHA[Math.floor(r() * ALPHA.length)]).join("");
  const glyphs = code.split("").map((c) => ({ c, rot: (r() - 0.5) * 50, dy: (r() - 0.5) * 18, sx: 0.8 + r() * 0.5, sk: (r() - 0.5) * 30 }));
  const wave = Array.from({ length: 8 }, (_, i) => `${i * 30},${40 + (r() - 0.5) * 40}`).join(" ");
  const dots = Array.from({ length: 60 }, () => ({ x: r() * 210, y: r() * 80, s: 0.6 + r() * 1.6 }));
  return { code, glyphs, wave, dots };
}

export default function TextTest(p: TestProps) {
  const { t } = p;
  const [round, setRound] = useState(0);
  const g = useMemo(() => makeRound(seeds().text), []);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<"ok" | "bad" | null>(null);
  const shown = useRef(0);
  const keys = useRef<number[]>([]);
  const holds = useRef<number[]>([]);
  const downs = useRef(new Map<string, number>());
  const fixes = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    shown.current = performance.now();
    keys.current = [];
    holds.current = [];
    downs.current.clear();
    setTyped(""); // deletions keep counting across a wrong answer
  }, [round]);

  const verify = () => {
    if (status === "ok" || !typed) return;
    if (typed.trim().toUpperCase() !== g.code) {
      setStatus("bad");
      setRound((n) => n + 1);
      input.current?.focus();
      return;
    }
    input.current?.blur();
    const m = keystrokeMetrics(shown.current, keys.current, holds.current, fixes.current, round);
    setStatus("ok");
    setTimeout(() => p.onDone({ id: "text", ...m }), OK_MS);
  };

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.textTitle}
      hint={t.textHint}
      status={status}
      footer={
        <>
          <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
          <button className="primary" onClick={verify} disabled={!typed || status === "ok"}>{t.verify}</button>
        </>
      }
    >
      <div className="captchaText" aria-label="Distorted characters" data-len={g.code.length}>
        <svg viewBox="0 0 210 80" aria-hidden>
          {g.dots.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={d.s} />
          ))}
          {g.glyphs.map((c, i) => (
            <text
              key={i}
              transform={`translate(${22 + i * 33} ${42 + c.dy}) rotate(${c.rot}) skewX(${c.sk})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={36 * c.sx}
            >
              {c.c}
            </text>
          ))}
          <polyline points={g.wave} />
        </svg>
      </div>
      <form
        className="textForm"
        onSubmit={(e) => {
          e.preventDefault();
          verify();
        }}
      >
        <input
          ref={input}
          key={round}
          value={typed}
          // only the timing of each change is kept for scoring; the text itself is compared and then discarded
          onInput={(e) => {
            keys.current.push(e.timeStamp);
            noteLength(e.currentTarget.value.length);
          }}
          // how long each key is held, and how often something is deleted (key values themselves are not kept)
          onKeyDown={(e) => {
            if (!isTypingKey(e)) return; // switching 英数 / かな etc. is not typing
            if (e.key === "Backspace" || e.key === "Delete") fixes.current++;
            if (!e.repeat) downs.current.set(e.code, e.timeStamp);
          }}
          onKeyUp={(e) => {
            const d = downs.current.get(e.code);
            if (d != null) holds.current.push(e.timeStamp - d);
            downs.current.delete(e.code);
          }}
          onChange={(e) => {
            setStatus(null);
            setTyped(e.target.value.slice(0, 12));
          }}
          placeholder={t.textPlaceholder}
          aria-label={t.textTitle}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          inputMode="text"
          maxLength={12}
        />
      </form>
    </Frame>
  );
}
