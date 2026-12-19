"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Frame, Verdict, useSquare, type TestProps } from "../ui";
import { pandaMetrics } from "@/lib/metrics";
import { machineView, makeTiles, TILE, type Tile } from "@/lib/panda";

export default function PandaTest(p: TestProps) {
  const { t } = p;
  const [round, setRound] = useState(0);
  const tiles = useMemo(() => makeTiles(9, (Date.now() ^ (round * 7919)) >>> 0), [round]);
  const [sel, setSel] = useState<boolean[]>(() => new Array(9).fill(false));
  const [done, setDone] = useState(false);
  const [boxRef, size] = useSquare<HTMLDivElement>(400);

  const res = done ? pandaMetrics(sel, tiles.map((x) => x.panda)) : null;
  const lines = res ? [t.pndScore(res.tp, res.total), ...(res.fp ? [t.pndWrong(res.fp)] : [])] : [];

  const retry = () => {
    setSel(new Array(9).fill(false));
    setDone(false);
    setRound((n) => n + 1);
  };

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.pndTitle}
      hint={res ? undefined : t.pndHint}
      footer={
        res ? (
          <>
            <button className="ghost" onClick={retry}>{t.retry}</button>
            <button className="primary" onClick={() => p.onDone({ id: "panda", score: res.score, lines })}>{t.results}</button>
          </>
        ) : (
          <>
            <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
            <button className="primary" onClick={() => setDone(true)}>{t.verify}</button>
          </>
        )
      }
    >
      {res ? (
        <Verdict t={t} score={res.score} lines={lines} note={t.pndReveal}>
          <div className="vizBox" ref={boxRef}>
            <Grid tiles={tiles} sel={sel} size={size} reveal />
          </div>
        </Verdict>
      ) : (
        <div className="pad" ref={boxRef}>
          <Grid tiles={tiles} sel={sel} size={size} onToggle={(i) => setSel((s) => s.map((v, j) => (j === i ? !v : v)))} />
        </div>
      )}
    </Frame>
  );
}

function Grid(p: { tiles: Tile[]; sel: boolean[]; size: number; reveal?: boolean; onToggle?(i: number): void }) {
  return (
    <div className={`grid ${p.reveal ? "reveal" : ""}`} style={{ width: p.size, height: p.size }}>
      {p.tiles.map((tile, i) => {
        const cls = p.reveal
          ? `${tile.panda ? "truth" : ""} ${p.sel[i] ? "picked" : ""}`
          : p.sel[i]
            ? "picked"
            : "";
        return p.reveal ? (
          <div key={i} className={`cell ${cls}`}>
            <TileCanvas tile={tile} reveal />
          </div>
        ) : (
          <button key={i} className={`cell ${cls}`} onClick={() => p.onToggle?.(i)} aria-pressed={p.sel[i]} aria-label={`Square ${i + 1}`}>
            <TileCanvas tile={tile} />
          </button>
        );
      })}
    </div>
  );
}

function TileCanvas({ tile, reveal }: { tile: Tile; reveal?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = c.height = TILE;
    const g = c.getContext("2d")!;
    const data = reveal ? machineView(tile.data) : tile.data;
    g.putImageData(new ImageData(new Uint8ClampedArray(data), TILE, TILE), 0, 0);
  }, [tile, reveal]);
  return <canvas ref={ref} />;
}
