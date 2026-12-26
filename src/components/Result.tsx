"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { T } from "@/lib/i18n";
import { fmt, touchIn, type Param } from "@/lib/metrics";
import { observerStats } from "@/lib/observer";
import type { TestResult } from "./ui";
import { RANKS, percentAbove, robotShown, rankOf, robotPct, tells, toNext } from "@/lib/rank";
import { machineOf, type Model } from "@/lib/model";
import { HUMAN_MAX } from "@/lib/moves";
import SEED from "@/lib/model.seed.json";
import { AI_NAME, aiRun } from "@/lib/puzzle";
import { yourMove } from "@/lib/moves";
import Replay from "./Replay";
import Archive from "./Archive";

const model = SEED as Model;

const ORDER = ["checkbox", "grid", "text", "slide", "rotate"];

const show = (p: Param) => `${fmt(p.v, p.d)}${p.unit === "×" ? "×" : ` ${p.unit}`}`;

export default function Result(p: { t: T; results: TestResult[]; onAgain(): void }) {
  const { t } = p;
  // v2: the measurements are the same, but a learned model turns them into robot %
  const results = useMemo(() => p.results.map((r) => ({ ...r, score: machineOf(model, r.id, r.params, touchIn(ORDER.indexOf(r.id))) })), [p.results]);
  // the AI's own run of these puzzles, judged by the same model
  const ai = useMemo(() => aiRun()?.results.map((r) => ({ id: r.id, score: machineOf(model, r.id, r.params) })) ?? null, []);
  const aiShown = ai && robotShown(ORDER.map((id) => ai.find((x) => x.id === id)?.score ?? 0));
  const rows = ORDER.map((id, i) => ({ id, name: t.names[i], r: results.find((x) => x.id === id) }));
  const stats = useMemo(() => observerStats(), []);
  const scores = rows.map((r) => r.r?.score ?? 0); // skipped = 0% machine
  const rank = rankOf(scores);
  const pct = robotPct(scores);
  // the headline: overall robot % — higher = more like a machine, the same way as every other number here
  const robot = rank === RANKS - 1; // the top rank: judged a robot
  const shown = robotShown(scores);
  const scoreTxt = `${shown}%`;
  const next = toNext(scores);
  const gave = useMemo(() => tells(rows.flatMap((r, i) => (r.r ? r.r.params.map((pm) => ({ test: i, p: pm })) : []))), [rows]);
  // where this score sits among everyone's (only the overall robot % is sent; once per result)
  const [world, setWorld] = useState<{ n: number; bins: number[] } | null>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    fetch("/api/world", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ robot: Math.round(pct * 10) / 10 }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && Array.isArray(j.bins) && setWorld(j))
      .catch(() => {});
  }, [pct]);
  const above = world ? percentAbove(world.bins, pct) : null;
  const [replay, setReplay] = useState(false);
  const [archive, setArchive] = useState(false);
  const [left, setLeft] = useState<{ id: string; no: number } | null>(null); // the move left in the archive from this attempt
  const mine = useMemo(() => yourMove(results, gave), [results, gave]);
  const [open, setOpen] = useState<string | null>(null);
  const [ranks, setRanks] = useState(false);
  const serial = useMemo(() => Math.floor(Math.random() * 1e8).toString().padStart(8, "0"), []);
  const [copied, setCopied] = useState(false);
  const [cert, setCert] = useState<{ blob: Blob; url: string } | null>(null);
  const [certOpen, setCertOpen] = useState(false);
  useEffect(() => () => { if (cert) URL.revokeObjectURL(cert.url); }, [cert]);

  const url = typeof window !== "undefined" ? window.location.origin : "";
  const share = async () => {
    const text = t.shareText(scoreTxt);
    try {
      if (navigator.share) {
        await navigator.share({ title: "i am (not) a robot", text, url });
        return;
      }
    } catch {
      return; // cancelled
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };
  const openCert = async () => {
    setCertOpen(true);
    if (cert) return;
    const blob = await certificate({ t, scoreTxt, robot, stats, url, rows, serial, rankName: t.ranks[rank] });
    if (blob) setCert({ blob, url: URL.createObjectURL(blob) });
  };
  const save = async () => {
    if (!cert) return;
    const file = new File([cert.blob], `i-am-not-a-robot-${serial}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "i am (not) a robot" });
        return;
      }
    } catch {
      return;
    }
    const a = document.createElement("a");
    a.href = cert.url;
    a.download = file.name;
    a.click();
  };

  return (
    <section className={`reveal ${robot ? "robot" : "human"}`}>
      <div className="figures">
        <div className="dialBox">
          <Dial value={shown / 100} other={aiShown == null ? null : aiShown / 100} text={scoreTxt} label={t.scoreLabel} ends={[t.dialHuman, t.dialRobot]} />
          <div className="verdictText">
            <b>{robot ? t.bot : t.human}</b>
            {aiShown != null && <span className="aiScore">{t.aiScore(AI_NAME, String(aiShown))}</span>}
          </div>
        </div>
        <div className="rankBox">
          <button type="button" className="rankLabel" onClick={() => setRanks(true)} aria-haspopup="dialog">
            {t.rankLabel(rank + 1, RANKS)} · <u>{t.rankList}</u>
          </button>
          <b className="rankName">{t.ranks[rank]}</b>
          <span className="pips" aria-hidden>
            {Array.from({ length: RANKS }, (_, i) => (
              <i key={i} className={i <= rank ? "on" : ""} />
            ))}
          </span>
          <span className="rankNext">{next != null ? t.nextRank(next, t.ranks[rank + 1]) : t.topRank}</span>
          {world && above != null && world.n >= 2 && (
            <span className="worldBox">
              <Histogram bins={world.bins} at={pct} />
              <span className="worldTxt">
                <span>{t.worldN(world.n)}</span>
                <span>{t.worldTop(fmt(Math.max(0.1, above), above < 10 ? 1 : 0))}</span>
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="gave">
        <h2 className="watched">{t.tellsHead}</h2>
        {gave.length ? (
          <ul>
            {gave.map((g) => (
              <li key={`${g.test}-${g.p.k}`}>
                <small>{t.names[g.test]}</small>
                <span>{t.tell[g.p.k]?.(show(g.p)) ?? `${t.params[g.p.k]} ${show(g.p)}`}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="noTells">{results.length < rows.length ? t.noTellsSkipped : t.noTells}</p>
        )}
      </div>
      <p className="stats">{t.stats(stats.moves, stats.hesitations, fmt(stats.meanPause / 1000, 2))}</p>

      <div className="report" aria-label={t.tellsTitle}>
        {rows.map((row) => {
          const isOpen = open === row.id && !!row.r;
          return (
            <div key={row.id} className={`test ${row.r ? "" : "skipped"} ${isOpen ? "open" : ""}`}>
              <button
                type="button"
                className="testHead"
                aria-expanded={isOpen}
                disabled={!row.r}
                onClick={() => setOpen(isOpen ? null : row.id)}
              >
                <b className="testName">{row.name}</b>
                <span className="bar" aria-hidden style={{ ["--a" as string]: (row.r?.score ?? 0) / 100 }}>
                  <i style={{ transform: `scaleX(${(row.r?.score ?? 0) / 100})` }} />
                </span>
                {/* colour only the checks that gave you away (human enough to show); the rest stay plain */}
                <span className={`testPct ${row.r && Math.round(row.r.score) <= HUMAN_MAX ? "tell" : ""}`}>{row.r ? t.robotPct(fmt(row.r.score, 0)) : t.skipped}</span>
                <span className="chev" aria-hidden>{row.r ? (isOpen ? "−" : "+") : ""}</span>
              </button>
              {isOpen && row.r && (
                <span className="chips">
                  {row.r.params.map((pm) => (
                    <span key={pm.k} className="chip" style={{ ["--a" as string]: pm.acc / 100 }} title={t.params[pm.k]}>
                      <span className="short">{t.short[pm.k]}:</span>
                      <span className="val">{show(pm)}</span>
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
        <p className="reportNote">{t.reportNote}</p>
      </div>

      <div className="features">
        <button className="feature" onClick={() => setReplay(true)}>
          <svg viewBox="0 0 40 40" aria-hidden>
            <path d="M6 30 C 12 12, 20 26, 26 14 S 34 10, 34 10" fill="none" stroke="var(--human)" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M6 30 L 34 10" fill="none" stroke="var(--machine)" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <b className="featureText">{t.replayBtn}</b>
        </button>
        <button className="feature" onClick={() => setArchive(true)}>
          <svg viewBox="0 0 40 40" aria-hidden fill="none" stroke="var(--human)" strokeWidth="2.5" strokeLinecap="round">
            <circle cx="14" cy="13" r="5.5" />
            <path d="M4 32 C 4 24, 9 22, 14 22 S 24 24, 24 32" />
            <path d="M25 8 A 5.5 5.5 0 0 1 25 18" />
            <path d="M29 22.6 C 34 24, 36 27, 36 32" />
          </svg>
          <b className="featureText">{t.arBtn}</b>
        </button>
      </div>
      <div className="actions">
        <button className="ghost" onClick={p.onAgain}>{t.again}</button>
        <button className="ghost" onClick={openCert}>{t.cert}</button>
        <button className="ghost" onClick={share}>{copied ? t.copied : t.share}</button>
      </div>

      {archive && <Archive t={t} mine={mine} left={left} onLeft={setLeft} onClose={() => setArchive(false)} />}
      {replay && <Replay t={t} yours={results} ai={ai} onClose={() => setReplay(false)} />}

      {ranks && (
        <div className="replaySheet" role="dialog" aria-modal="true" aria-label={t.rankListTitle} onClick={(e) => e.target === e.currentTarget && setRanks(false)}>
          <div className="replayCard rankCard">
            <header>
              <b>{t.rankListTitle}</b>
            </header>
            <Pyramid names={t.ranks} conds={t.rankCond} now={rank} />
            <p className="rankListNote">{t.rankListNote}</p>
            <div className="row one">
              <button className="primary" onClick={() => setRanks(false)}>{t.close}</button>
            </div>
          </div>
        </div>
      )}

      {certOpen && (
        <div
          className="certSheet"
          role="dialog"
          aria-modal="true"
          aria-label={robot ? t.certTitleBot : t.certTitle}
          onClick={(e) => e.target === e.currentTarget && setCertOpen(false)}
        >
          <div className="certFrame">{cert ? <img src={cert.url} alt={robot ? t.certTitleBot : t.certTitle} /> : <span className="spin big" aria-label="…" />}</div>
          <div className="row">
            <button className="ghost" onClick={() => setCertOpen(false)}>{t.close}</button>
            <button className="ghost" onClick={save} disabled={!cert}>{t.save}</button>
            <button className="primary" onClick={share}>{copied ? t.copied : t.share}</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Speedometer-style dial for the overall robot %: human (red) on the left, robot (blue) on the right. */
function Dial({ value, other, text, label, ends }: { value: number; other: number | null; text: string; label: string; ends: [string, string] }) {
  const R = 78, cx = 100, cy = 98;
  const pt = (f: number, r = R) => {
    const a = Math.PI * (1 - f);
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  const [x0, y0] = pt(0), [x1, y1] = pt(1);
  const [nx, ny] = pt(value, R - 14);
  const ticks = Array.from({ length: 11 }, (_, i) => i / 10);
  return (
    <svg className="scoreDial" viewBox="0 0 200 160" role="img" aria-label={`${label}: ${text}`}>
      <defs>
        <linearGradient id="dialGrad" x1="0" x2="1">
          <stop offset="0" stopColor="var(--human)" />
          <stop offset="0.5" stopColor="#c9c9d6" />
          <stop offset="1" stopColor="var(--machine)" />
        </linearGradient>
      </defs>
      <path d={`M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`} fill="none" stroke="url(#dialGrad)" strokeWidth="12" strokeLinecap="round" />
      {ticks.map((f) => {
        const [a, b] = pt(f, R + 10), [c, d] = pt(f, R + (Math.round(f * 10) % 5 === 0 ? 17 : 13));
        return <line key={f} x1={a} y1={b} x2={c} y2={d} stroke="var(--muted)" strokeWidth={f === 0 || f === 0.5 || f === 1 ? 1.4 : 0.8} />;
      })}
      <text x={x0} y={cy + 20} textAnchor="middle" className="dialEnd">{ends[0]}</text>
      <text x={x1} y={cy + 20} textAnchor="middle" className="dialEnd">{ends[1]}</text>
      {other != null && <circle cx={pt(other)[0]} cy={pt(other)[1]} r="5" fill="var(--card)" stroke="var(--machine)" strokeWidth="2.5" />}
      <g className="needle" style={{ transformOrigin: `${cx}px ${cy}px`, ["--sweep" as string]: `${-value * 180}deg` }}>
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--fg)" strokeWidth="3" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="6" fill="var(--fg)" />
      </g>
      <text x={cx} y={cy + 36} textAnchor="middle" className="dialNum" style={{ fill: value >= 0.5 ? "var(--machine)" : "var(--human)" }}>
        {text}
      </text>
      <text x={cx} y={cy + 56} textAnchor="middle" className="dialLabel">{label}</text>
    </svg>
  );
}

/**
 * The ranks as a pyramid: the certified robot at the narrow top, the unmistakable human at the wide base.
 * The band you reached is filled; the colours run from the machine's blue down to the human's red.
 */
function Pyramid({ names, conds, now }: { names: string[]; conds: string[]; now: number }) {
  const N = names.length, W = 320, H = 300, top = 128, band = H / N;
  const w = (y: number) => top + ((W - top) * y) / H;
  const mix = (a: number[], b: number[], f: number) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  const blue = [26, 115, 232], red = [217, 48, 37];
  return (
    <svg className="pyramid" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={names.map((n, i) => `${N - i}. ${n}`).join(", ")}>
      {names
        .map((_, i) => N - 1 - i) // top band = highest rank
        .map((r, k) => {
          const y0 = k * band, y1 = y0 + band;
          const [a0, a1] = [(W - w(y0)) / 2, (W - w(y1)) / 2];
          const c = mix(blue, red, k / (N - 1));
          const on = r === now;
          return (
            <g key={r}>
              <polygon
                points={`${a0 + 1},${y0 + 1} ${W - a0 - 1},${y0 + 1} ${W - a1 - 1},${y1 - 1} ${a1 + 1},${y1 - 1}`}
                fill={on ? `rgb(${c})` : `rgba(${c},0.12)`}
                stroke={on ? `rgb(${c})` : `rgba(${c},0.35)`}
                strokeWidth={on ? 2 : 1}
              />
              <text x={W / 2} y={y0 + band / 2 - 2} textAnchor="middle" className="pyName" fill={on ? "#fff" : "var(--fg)"}>
                {names[r].replace(/\u200b/g, "")}
              </text>
              <text x={W / 2} y={y0 + band / 2 + 14} textAnchor="middle" className="pyCond" fill={on ? "#fff" : "var(--muted)"}>
                {conds[r]}
              </text>
            </g>
          );
        })}
    </svg>
  );
}

/** Everyone's robot % as 20 bars, with a marker where you are. */
function Histogram({ bins, at }: { bins: number[]; at: number }) {
  const max = Math.max(1, ...bins);
  const W = 100, H = 24;
  const bw = W / bins.length;
  const x = Math.min(W - 0.5, Math.max(0.5, (at / 100) * W));
  return (
    <svg className="hist" viewBox={`0 0 ${W} ${H + 4}`} preserveAspectRatio="none" aria-hidden>
      {bins.map((b, i) => {
        const h = b ? Math.max(1.5, (b / max) * H) : 0;
        return <rect key={i} x={i * bw + 0.4} y={H - h} width={bw - 0.8} height={h} fill={i * bw <= at && at < (i + 1) * bw ? "var(--machine)" : "var(--line)"} />;
      })}
      <line x1={0} y1={H + 0.5} x2={W} y2={H + 0.5} stroke="var(--muted)" strokeWidth="0.6" />
      <path d={`M ${x - 2} ${H + 4} L ${x} ${H + 1} L ${x + 2} ${H + 4} Z`} fill="var(--machine)" />
    </svg>
  );
}

/** 1080×1350 PNG in the form of a printed certificate: guilloche border, serif heading, seal and signature line. */
async function certificate(o: {
  t: T;
  scoreTxt: string;
  robot: boolean;
  stats: ReturnType<typeof observerStats>;
  url: string;
  rows: { name: string; r?: TestResult }[];
  serial: string;
  rankName: string;
}) {
  const css = getComputedStyle(document.documentElement);
  const serif = `${css.getPropertyValue("--font-serif").trim() || "Georgia"}, "Hiragino Mincho ProN", "Noto Serif CJK JP", serif`;
  const sans = css.getPropertyValue("--font").trim() || "Roboto, Arial, sans-serif";
  try {
    await Promise.all([document.fonts.load(`700 40px ${serif}`), document.fonts.load(`italic 400 40px ${serif}`), document.fonts.load(`400 40px ${serif}`)]);
  } catch {
    /* fall back silently */
  }
  await document.fonts?.ready;
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const navy = "#1c2b4a", gold = "#a8874a", ink = "#22252b", dim = "#6b6f78";
  const accent = o.robot || parseInt(o.scoreTxt, 10) >= 50 ? "#1a73e8" : "#c5221f"; // blue once you lean robot
  const S = (w: number, px: number, it = false) => `${it ? "italic " : ""}${w} ${px}px ${serif}`;
  const N = (w: number, px: number) => `${w} ${px}px ${sans}`;
  const center = (txt: string, y: number, font: string, color = ink, maxW = W - 240) => {
    g.font = font;
    g.fillStyle = color;
    g.textAlign = "center";
    g.fillText(txt, W / 2, y, maxW);
    g.textAlign = "left";
  };
  const wrap = (txt: string, y: number, font: string, lh: number, maxW: number) => {
    g.font = font;
    const words = /\s/.test(txt) ? txt.split(" ") : Array.from(txt); // Japanese wraps by character
    const sep = /\s/.test(txt) ? " " : "";
    let line = "";
    const lines: string[] = [];
    for (const w of words) {
      const test = line ? line + sep + w : w;
      if (g.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
      } else line = test;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => center(l, y + i * lh, font, ink, maxW));
    return y + lines.length * lh;
  };

  // paper
  g.fillStyle = "#fbf8f1";
  g.fillRect(0, 0, W, H);

  // guilloche band between two frames
  const ox = 44, oy = 44, ow = W - 88, oh = H - 88, band = 30;
  g.strokeStyle = navy;
  g.lineWidth = 3;
  g.strokeRect(ox, oy, ow, oh);
  g.lineWidth = 1;
  g.strokeRect(ox + band, oy + band, ow - 2 * band, oh - 2 * band);
  g.save();
  g.beginPath();
  g.rect(ox, oy, ow, oh);
  g.rect(ox + band, oy + band, ow - 2 * band, oh - 2 * band);
  g.clip("evenodd");
  g.strokeStyle = "rgba(28, 43, 74, 0.55)";
  g.lineWidth = 0.8;
  const per = 2 * (ow + oh);
  const along = (d: number): [number, number, number, number] => {
    // point on the band's centre line and its inward normal
    const m = band / 2;
    if (d < ow) return [ox + d, oy + m, 0, 1];
    if (d < ow + oh) return [ox + ow - m, oy + d - ow, -1, 0];
    if (d < 2 * ow + oh) return [ox + ow - (d - ow - oh), oy + oh - m, 0, -1];
    return [ox + m, oy + oh - (d - 2 * ow - oh), 1, 0];
  };
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    for (let d = 0; d <= per; d += 2) {
      const [x, y, nx, ny] = along(d);
      const w = Math.sin((d / 18) + (k * Math.PI) / 2) * (band / 2 - 3);
      if (d === 0) g.moveTo(x + nx * w, y + ny * w);
      else g.lineTo(x + nx * w, y + ny * w);
    }
    g.stroke();
  }
  g.restore();
  g.strokeStyle = gold;
  g.lineWidth = 1.5;
  g.strokeRect(ox + band + 10, oy + band + 10, ow - 2 * band - 20, oh - 2 * band - 20);

  // heading
  center(o.t.certH1, 264, S(700, o.t.certH1.length > 12 ? 64 : 72), navy);
  center(o.robot ? o.t.certH2Bot : o.t.certH2, 320, S(400, 34, true), navy);
  g.strokeStyle = gold;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(W / 2 - 160, 352);
  g.lineTo(W / 2 + 160, 352);
  g.stroke();

  // all vertical positions on an 8 px grid
  let y = wrap(o.robot ? o.t.certifyBot : o.t.certify, 416, S(400, 26), 40, 760);

  // score
  y += 16;
  center(o.t.scoreLabel, y, N(400, 20), dim);
  center(o.scoreTxt, y + 96, S(700, 104), accent);
  center(o.robot ? o.t.bot : o.t.human, y + 144, S(400, 26, true), ink);

  // the measurements: name and robot % on one line, the measured values below, wrapped rather than squeezed
  y += 184;
  const L = 184, R = W - 184;
  const rule = (yy: number) => {
    g.strokeStyle = "rgba(28, 43, 74, 0.25)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(L, yy + 0.5);
    g.lineTo(R, yy + 0.5);
    g.stroke();
  };
  g.font = S(700, 24);
  const pctW = Math.max(...o.rows.map((r) => g.measureText(r.r ? o.t.robotPct(fmt(r.r.score, 0)) : "—").width));
  const detailW = R - L;
  for (const row of o.rows) {
    rule(y);
    g.font = S(700, 24);
    g.fillStyle = row.r ? ink : dim;
    g.fillText(row.name, L, y + 28, R - L - pctW - 24);
    g.textAlign = "right";
    g.fillStyle = row.r ? navy : dim;
    g.fillText(row.r ? o.t.robotPct(fmt(row.r.score, 0)) : "—", R, y + 28);
    g.textAlign = "left";
    g.font = N(400, 16);
    g.fillStyle = dim;
    const parts = row.r ? row.r.params.map((p) => `${o.t.short[p.k]} ${show(p)}`) : [o.t.skipped];
    const lines: string[] = [];
    let line = "";
    for (const part of parts) {
      const test = line ? `${line}   ·   ${part}` : part;
      if (line && g.measureText(test).width > detailW) {
        lines.push(line);
        line = part;
      } else line = test;
    }
    if (line) lines.push(line);
    lines.forEach((l, k) => g.fillText(l, L, y + 52 + k * 24));
    y += 64 + (lines.length - 1) * 24;
  }
  rule(y);

  // signature line and issuer
  const sy = H - 224;
  g.strokeStyle = ink;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(L, sy + 0.5);
  g.lineTo(L + 360, sy + 0.5);
  g.stroke();
  g.font = S(400, 19, true);
  g.fillStyle = dim;
  g.fillText(o.t.issuer, L, sy + 32, 420);
  g.font = N(400, 16);
  g.fillText(`No. ${o.serial}  ·  ${new Date().toISOString().slice(0, 10)}`, L, sy + 56);

  // seal
  g.save();
  g.translate(R - 80, sy + 32);
  g.rotate(-0.18);
  g.strokeStyle = accent;
  g.fillStyle = accent;
  g.globalAlpha = 0.88;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(0, 0, 78, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, 70, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 46, 0, Math.PI * 2);
  g.stroke();
  const ring = `${o.robot ? o.t.sealBot : o.t.sealHuman} · i am (not) a robot · `;
  g.font = N(700, 13);
  const chars = Array.from(ring);
  chars.forEach((ch, i) => {
    g.save();
    g.rotate((i / chars.length) * Math.PI * 2);
    g.translate(0, -53);
    g.textAlign = "center";
    g.fillText(ch, 0, 0);
    g.restore();
  });
  g.font = S(700, 34);
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (o.scoreTxt.length > 3) g.font = S(700, 28);
  g.fillText(o.scoreTxt, 0, 2);
  g.restore();

  return new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
}
