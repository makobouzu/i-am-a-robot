"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { T } from "@/lib/i18n";
import { touchIn } from "@/lib/metrics";
import { FEATURES } from "@/lib/model";
import { CHECKS } from "@/lib/moves";
import type { Sample } from "@/lib/samples";
import type { TestResult } from "./ui";

/** the end of a recording (/record): send the measurements, say thank you */
export default function Recorded({ t, results }: { t: T; results: TestResult[] }) {
  const [state, setState] = useState<"busy" | "ok" | "ng">("busy");
  const sent = useRef(false);
  const send = useCallback(async () => {
    setState("busy");
    const s: Sample = {};
    for (const r of results) s[r.id] = { touch: touchIn(CHECKS.indexOf(r.id)), p: Object.fromEntries(r.params.filter((p) => FEATURES[r.id]?.includes(p.k)).map((p) => [p.k, p.v])) };
    try {
      const r = await fetch("/api/samples", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
      setState(r.ok ? "ok" : "ng");
    } catch {
      setState("ng");
    }
  }, [results]);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void send();
  }, [send]);
  return (
    <div className="judging" role="status">
      {state === "busy" ? <span className="spin big" /> : <p>{state === "ok" ? t.recDone : t.recFail}</p>}
      {state === "ok" && <a className="recGo" href="/">{t.recGo}</a>}
      {state === "ng" && <button className="primary" onClick={() => void send()}>{t.recRetry}</button>}
    </div>
  );
}
