"use client";

import { useEffect, useRef, useState } from "react";
import { DICT, SITE_TITLE, type Lang } from "@/lib/i18n";
import { checkboxScore, fmt, PASS } from "@/lib/metrics";
import { Verdict, type TestResult } from "./ui";
import LineTest from "./tests/LineTest";
import RandomTest from "./tests/RandomTest";
import RhythmTest from "./tests/RhythmTest";
import SignTest from "./tests/SignTest";
import PandaTest from "./tests/PandaTest";
import Result from "./Result";

const TESTS = [LineTest, RandomTest, RhythmTest, SignTest, PandaTest];
const TOTAL = TESTS.length + 1; // + the checkbox

type Phase = "intro" | "checking" | "flagged" | "test" | "result";

function initialLang(): Lang {
  try {
    const v = localStorage.getItem("iar.lang");
    if (v === "en" || v === "ja") return v;
  } catch {
    /* storage unavailable */
  }
  return "en";
}

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const t = DICT[lang];
  const [phase, setPhase] = useState<Phase>("intro");
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<TestResult[]>([]);
  const [about, setAbout] = useState(false);

  useEffect(() => setLang(initialLang()), []);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("iar.lang", lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  // --- the checkbox is test 1: how did you reach it and press it?
  const path = useRef<{ x: number; y: number }[]>([]);
  const pressAt = useRef(0);
  const cbRes = useRef<{ offset: number; hold: number; ratio: number | null } | null>(null);
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || phase !== "intro") return;
      path.current.push({ x: e.clientX, y: e.clientY });
      if (path.current.length > 600) path.current.shift();
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [phase]);

  const onBoxDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== "intro") return;
    const r = e.currentTarget.getBoundingClientRect();
    const offset = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    let ratio: number | null = null;
    const pts = path.current;
    if (e.pointerType === "mouse" && pts.length > 5) {
      const a = pts[0];
      let L = 0;
      for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      const straight = Math.hypot(e.clientX - a.x, e.clientY - a.y);
      if (straight > 60) ratio = L / straight;
    }
    pressAt.current = e.timeStamp;
    cbRes.current = { offset, hold: 0, ratio };
  };
  const onBoxUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== "intro" || !cbRes.current) return;
    cbRes.current.hold = e.timeStamp - pressAt.current;
    setPhase("checking");
    window.setTimeout(() => setPhase("flagged"), 1400);
  };
  // keyboard users: Enter / Space on the box
  const onBoxKey = (e: React.KeyboardEvent) => {
    if (phase !== "intro" || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    cbRes.current = { offset: 0, hold: 0, ratio: null };
    setPhase("checking");
    window.setTimeout(() => setPhase("flagged"), 1400);
  };

  const cb = cbRes.current;
  const cbScore = cb ? checkboxScore(cb.offset, cb.hold, cb.ratio) : 0;
  const cbLines = cb
    ? [
        t.cbOffset(fmt(cb.offset, 1)),
        t.cbHesitate(fmt(cb.hold, 0)),
        ...(cb.ratio != null ? [t.cbPath(fmt((cb.ratio - 1) * 100, 0))] : []),
        t.cbMachine,
      ]
    : [];

  const begin = () => {
    setResults([{ id: "checkbox", score: cbScore, lines: cbLines }]);
    setIdx(0);
    setPhase("test");
  };
  const advance = (r: TestResult | null) => {
    if (r) setResults((a) => [...a, r]);
    if (idx + 1 < TESTS.length) setIdx(idx + 1);
    else setPhase("result");
  };
  const restart = () => {
    path.current = [];
    cbRes.current = null;
    setResults([]);
    setIdx(0);
    setPhase("intro");
  };

  const Test = TESTS[idx];
  const started = phase !== "intro" && phase !== "checking";

  return (
    <div className={`app phase-${phase}`}>
      <header className="top">
        <button className="mark" onClick={restart} aria-label={SITE_TITLE}>
          i am a robot
        </button>
        <nav>
          <button onClick={() => setLang(lang === "en" ? "ja" : "en")} lang={lang === "en" ? "ja" : "en"}>
            {t.langLabel}
          </button>
          <button onClick={() => setAbout(true)}>{t.about}</button>
        </nav>
      </header>

      <main className="main">
        {(phase === "intro" || phase === "checking" || phase === "flagged") && (
          <div className="landing">
            <div className={`hero ${phase === "flagged" ? "small" : ""}`}>
              <h1>i am a robot</h1>
              <p className="lead">{t.lead}</p>
              <p className="sub">{t.sub}</p>
            </div>
            <div className={`widget ${phase}`}>
              <button
                className="box"
                role="checkbox"
                aria-checked={phase !== "intro"}
                aria-label={t.checkbox}
                onPointerDown={onBoxDown}
                onPointerUp={onBoxUp}
                onKeyDown={onBoxKey}
                disabled={phase !== "intro"}
              >
                {phase === "checking" && <span className="spin" aria-label={t.checking} />}
                {phase === "flagged" && <span className="cross">✕</span>}
              </button>
              <span className="label">{t.checkbox}</span>
              <span className="brand" aria-hidden>
                <Logo />
                <b>AHCTPAC</b>
                <small>{t.privacy}</small>
              </span>
            </div>
            {phase === "flagged" ? (
              <div className="flagged">
                <p className={`flagMsg ${cbScore >= PASS ? "ok" : ""}`}>{cbScore >= PASS ? t.cbPass : t.cbVerdict}</p>
                <Verdict t={t} score={cbScore} lines={cbLines} />
                <button className="primary wide" onClick={begin}>
                  {t.begin} ⟶
                </button>
              </div>
            ) : (
              <p className="startHint">{t.start}</p>
            )}
          </div>
        )}

        {phase === "test" && <Test key={`${idx}-${lang}`} t={t} step={idx + 2} total={TOTAL} onDone={(r) => advance(r)} onSkip={() => advance(null)} />}

        {phase === "result" && <Result t={t} lang={lang} results={results} total={TOTAL} onAgain={restart} />}
      </main>

      {about && (
        <div className="about" role="dialog" aria-modal="true" aria-label={t.aboutTitle}>
          <div className="aboutInner">
            <header>
              <h2>{t.aboutTitle}</h2>
              <button onClick={() => setAbout(false)} aria-label={t.close}>
                ×
              </button>
            </header>
            <h3>I am a robot</h3>
            {t.statement.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
            <p className="credits">{t.credits}</p>
            <p className="credits">
              Concept &amp; development: <a href="https://www.mako-bouzu.com" target="_blank" rel="noopener noreferrer">mako</a>
            </p>
          </div>
        </div>
      )}
      {started && phase !== "result" && <span className="sr" aria-live="polite">{t.step(phase === "flagged" ? 1 : idx + 2, TOTAL)}</span>}
    </div>
  );
}

/** An original mark: a tiny square face. Not any provider's logo. */
function Logo() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden>
      <rect x="3" y="5" width="18" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="7.5" y="10" width="3" height="3" fill="currentColor" />
      <rect x="13.5" y="10" width="3" height="3" fill="currentColor" />
      <line x1="8" y1="16.5" x2="16" y2="16.5" stroke="currentColor" strokeWidth="1.6" />
      <line x1="12" y1="2" x2="12" y2="5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
