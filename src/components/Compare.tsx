"use client";

import { useMemo, useState } from "react";
import type { T } from "@/lib/i18n";
import { fmt } from "@/lib/metrics";
import { machineOf, type Model } from "@/lib/model";
import { ORDER, seconds, yourRun } from "@/lib/recorded";
import type { TestResult } from "./ui";
import Trace, { type Recorded } from "./Trace";
import RUN from "@/lib/ai-run.json";

/** a real run of the same five checks by an AI that operates a browser, recorded by the same observer */
export interface AiRun {
  name: string;
  date: string;
  results: { id: string; params: { k: string; v: number }[] }[];
  trail: Recorded[];
}
const AI = RUN as unknown as AiRun;

/** You and an AI, the same check side by side, judged by the same model. */
export default function Compare({ t, model, results, onClose }: { t: T; model: Model; results: TestResult[]; onClose(): void }) {
  const [i, setI] = useState(0);
  const you = useMemo(() => yourRun(), []);
  const id = ORDER[i];
  const yours = results.find((r) => r.id === id);
  const its = AI.results.find((r) => r.id === id);
  const side = (name: string, pct: number | null, rec: Recorded, color: string) => (
    <figure className="side">
      <figcaption style={{ color }}>{name}</figcaption>
      <Trace key={id} rec={rec} color={color} label={name} />
      <b>{pct == null ? t.skipped : t.robotPct(fmt(pct, 0))}</b>
      <span>{pct == null ? "–" : t.took(fmt(seconds(rec), 1))}</span>
    </figure>
  );
  return (
    <div className="replaySheet" role="dialog" aria-modal="true" aria-label={t.cmpTitle} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="replayCard">
        <header>
          <b>{t.cmpTitle}</b>
          <span>{`${i + 1} / 5 · ${t.names[i]}`}</span>
        </header>
        <div className="sides">
          {side(t.you, yours ? machineOf(model, id, yours.params) : null, you[i], "var(--human)")}
          {side(AI.name, its ? machineOf(model, id, its.params) : null, AI.trail[i], "var(--machine)")}
        </div>
        <p className="reportNote">{t.cmpNote(AI.date)}</p>
        <div className="row">
          <button className="ghost" onClick={onClose}>{t.close}</button>
          <button className="primary" onClick={() => setI((i + 1) % 5)}>{i === 4 ? t.replayAgain : t.replayNext}</button>
        </div>
      </div>
    </div>
  );
}
