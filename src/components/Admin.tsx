"use client";

import { useCallback, useState } from "react";
import { DICT } from "@/lib/i18n";
import { amount, type Move } from "@/lib/moves";
import MoveView from "./MoveView";

const t = DICT.ja;
const NEED = 20;

/** 作家用:「みんなの動き」の削除と、学習用の記録の書き出し */
export default function Admin() {
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  const [moves, setMoves] = useState<Move[]>([]);
  const [samples, setSamples] = useState<unknown[]>([]);
  const [sure, setSure] = useState<string | null>(null);

  const load = useCallback(async (k: string) => {
    setMsg("");
    const r = await fetch("/api/admin", { headers: { "x-admin-key": k }, cache: "no-store" }).catch(() => null);
    if (!r?.ok) {
      setMsg(r?.status === 404 ? "管理画面は無効です(ADMIN_PASSWORD が未設定)。" : r?.status === 401 ? "パスワードが違います。" : r?.status === 429 ? "間違いが続いたため、しばらく開けません。" : "読み込めませんでした。");
      return;
    }
    const j = (await r.json()) as { moves: Move[]; samples: unknown[] };
    setMoves(j.moves);
    setSamples(j.samples);
    setKey(k);
  }, []);
  const del = async (m: Move) => {
    if (sure !== m.id) return setSure(m.id);
    setSure(null);
    const r = await fetch("/api/admin", { method: "DELETE", headers: { "Content-Type": "application/json", "x-admin-key": key }, body: JSON.stringify({ id: m.id }) }).catch(() => null);
    if (r?.ok) setMoves((a) => a.filter((x) => x.id !== m.id));
    else setMsg("削除できませんでした。");
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(samples)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "human.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className="admin" lang="ja">
      <h1>管理画面</h1>
      {msg && <p className="bad" role="alert">{msg}</p>}
      {!key ? (
        <form onSubmit={(e) => { e.preventDefault(); void load(draft); }}>
          <input type="password" autoComplete="current-password" aria-label="パスワード" placeholder="パスワード" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="primary" disabled={!draft}>開く</button>
        </form>
      ) : (
        <>
          <h2>学習用の記録</h2>
          <p>{samples.length} 人分{samples.length < NEED ? `(あと ${NEED - samples.length} 人で学習できます)` : "(学習できます)"}</p>
          <button className="ghost" onClick={download} disabled={!samples.length}>human.json を書き出す</button>
          <h2>みんなの動き {moves.length} 件</h2>
          <ul>
            {moves.map((m) => (
              <li key={m.id}>
                <MoveView m={m} />
                <b>{t.no(m.no)}</b>
                <span>{t.tell[m.k]?.(amount(m.k, m.v)) ?? amount(m.k, m.v)}</span>
                <button className="ghost" onClick={() => void del(m)}>{sure === m.id ? "本当に削除" : "削除"}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
