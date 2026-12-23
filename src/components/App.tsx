"use client";

import { useEffect, useRef, useState } from "react";
import { DICT, SITE_TITLE, type Lang } from "@/lib/i18n";
import { checkboxMetrics } from "@/lib/metrics";
import { resetObserver, setPhase as setObsPhase, startObserver } from "@/lib/observer";
import type { TestResult } from "./ui";
import GridTest from "./tests/GridTest";
import TextTest from "./tests/TextTest";
import SliderTest from "./tests/SliderTest";
import RotateTest from "./tests/RotateTest";
import Result from "./Result";
import Recorded from "./Recorded";
import { nextSet } from "@/lib/puzzle";
import ASSETS from "@/lib/assets.generated.json";

const TESTS = [GridTest, TextTest, SliderTest, RotateTest];
const TOTAL = TESTS.length + 1; // + the checkbox

type Phase = "intro" | "checking" | "flagged" | "test" | "judging" | "result";

export default function App({ record = false }: { record?: boolean }) {
  const [lang, setLang] = useState<Lang>("en");
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    // shown inside an <iframe> (e.g. the artist's portfolio): offer the full-size page in its own tab
    try {
      setEmbedded(window.self !== window.top);
    } catch {
      setEmbedded(true);
    }
  }, []);
  // a small embed (a portfolio thumbnail such as 280×360) shows a poster with a link to the full work instead
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!embedded) return;
    const fit = () => setCompact(window.innerWidth < 480 || window.innerHeight < 560);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [embedded]);
  const t = DICT[lang];
  const [phase, setPhase] = useState<Phase>("intro");
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<TestResult[]>([]);
  const [about, setAbout] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    startObserver();
    try {
      const v = localStorage.getItem("iar.lang");
      if (v === "en" || v === "ja") setLang(v);
    } catch {
      /* storage unavailable */
    }
    return () => timers.current.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("iar.lang", lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  // --- the checkbox: how you reached it and how you pressed it
  const path = useRef<{ x: number; y: number }[]>([]);
  const pressAt = useRef(0);
  const cb = useRef<{ offset: number; hold: number; ratio: number | null }>({ offset: 0, hold: 0, ratio: null });
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || phase !== "intro" || (!e.clientX && !e.clientY)) return; // (0, 0): no position yet
      path.current.push({ x: e.clientX, y: e.clientY });
      if (path.current.length > 600) path.current.shift();
    };
    // a press elsewhere (language, About) is not part of the way to the box: start again from there
    const off = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(".widget .box")) path.current = [];
    };
    window.addEventListener("pointermove", on, { passive: true });
    window.addEventListener("pointerdown", off, { passive: true });
    return () => {
      window.removeEventListener("pointermove", on);
      window.removeEventListener("pointerdown", off);
    };
  }, [phase]);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const tick = () => {
    const c = cb.current;
    setResults([{ id: "checkbox", ...checkboxMetrics(c.offset, c.hold, c.ratio) }]);
    setPhase("checking");
    later(() => setPhase("flagged"), 1300);
    later(() => {
      setIdx(0);
      setObsPhase(1);
      setPhase("test");
    }, 2500);
  };
  const onBoxDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== "intro") return;
    const r = e.currentTarget.getBoundingClientRect();
    const offset = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    let ratio: number | null = null;
    const pts = path.current;
    if (e.pointerType === "mouse" && pts.length > 5) {
      let L = 0;
      for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      const straight = Math.hypot(e.clientX - pts[0].x, e.clientY - pts[0].y);
      if (straight > 60) ratio = L / straight;
    }
    pressAt.current = e.timeStamp;
    cb.current = { offset, hold: 0, ratio };
  };
  const onBoxUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== "intro" || !pressAt.current) return;
    cb.current.hold = e.timeStamp - pressAt.current;
    tick();
  };
  const onBoxKey = (e: React.KeyboardEvent) => {
    if (phase !== "intro" || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    cb.current = { offset: 0, hold: 0, ratio: null };
    tick();
  };

  const advance = (r: TestResult | null) => {
    if (r) setResults((a) => [...a, r]);
    if (idx + 1 < TESTS.length) {
      setIdx(idx + 1);
      setObsPhase(idx + 2);
    } else {
      setObsPhase(0);
      setPhase("judging");
      later(() => setPhase("result"), 2200);
    }
  };
  const restart = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    path.current = [];
    pressAt.current = 0;
    resetObserver();
    nextSet();
    setResults([]);
    setIdx(0);
    setPhase("intro");
  };

  const Test = TESTS[idx];
  const onLanding = phase === "intro" || phase === "checking" || phase === "flagged";

  if (compact)
    return (
      <div className="embedPoster hero">
        <h1>
          i am <span>(not)</span> a robot
        </h1>
        <p className="lead">{t.lead}</p>
        <a className="embedOpen" href="/" target="_blank" rel="noopener">
          <span className="box" aria-hidden />
          {t.openTab} ↗
        </a>
      </div>
    );

  return (
    <div className={`app phase-${phase}`}>
      <header className="top">
        <button className="mark" onClick={restart} aria-label={SITE_TITLE}>
          i am (not) a robot
        </button>
        <nav>
          <button onClick={() => setLang(lang === "en" ? "ja" : "en")} lang={lang === "en" ? "ja" : "en"}>
            {t.langLabel}
          </button>
          <button onClick={() => setAbout(true)}>{t.about}</button>
          {embedded && (
            <a className="openTab" href="/" target="_blank" rel="noopener" aria-label={t.openTab} title={t.openTab}>
              ↗
            </a>
          )}
        </nav>
      </header>

      <main className="main">
        {onLanding && (
          <div className="landing">
            <div className="hero">
              <h1>
                i am <span>(not)</span> a robot
              </h1>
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
                {phase === "flagged" && <span className="cross">!</span>}
              </button>
              <span className="label">{t.checkbox}</span>
              <span className="brand" aria-hidden>
                {ASSETS.brand ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="brandImg" src={ASSETS.brand} alt="" width={32} height={32} />
                ) : (
                  <Logo />
                )}
                <b>AHCTPAC</b>
              </span>
            </div>
            {record && phase === "intro" && <p className="recNote">{t.recNote}</p>}
            {phase === "intro" && (
              <p className="robotTip landingTip">
                <b>{t.tipLabel}</b> {t.tips[0]}
              </p>
            )}
            <p className={`startHint ${phase === "flagged" ? "flag" : ""}`}>{phase === "flagged" ? t.cbNext : phase === "intro" ? t.start : t.checking}</p>
          </div>
        )}

        {phase === "test" && <Test key={`${idx}-${lang}`} t={t} step={idx + 2} total={TOTAL} onDone={(r) => advance(r)} onSkip={() => advance(null)} />}

        {phase === "judging" && (
          <div className="judging" role="status">
            <span className="spin big" />
            <p>{t.judging}</p>
          </div>
        )}

        {phase === "result" && record && <Recorded t={t} results={results} />}
        {phase === "result" && !record && <Result t={t} results={results} onAgain={restart} />}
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
            <h3>
              i am <span>(not)</span> a robot
            </h3>
            {t.statement.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
            <h4 className="creditHead">{t.creditTitle}</h4>
            <dl className="creditList">
              <dt>Concept &amp; Development</dt>
              <dd>
                <a href="https://www.mako-bouzu.com" target="_blank" rel="noopener noreferrer">
                  makobouzu
                </a>{" "}
                <span className="nowrap">(Makoto Amano)</span>
              </dd>
              <dt>AHCTPAC</dt>
              <dd>{t.ahctpac}</dd>
            </dl>
            <p className="credits">{t.credits}</p>
          </div>
        </div>
      )}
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
