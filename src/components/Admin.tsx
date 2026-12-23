"use client";

import { useCallback, useState } from "react";
import { DICT } from "@/lib/i18n";
import { amount, type Move } from "@/lib/moves";
import MoveView from "./MoveView";

const t = DICT.ja;

/** 作家用:「みんなの動き」の削除 */
export default function Admin() {
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  const [moves, setMoves] = useState<Move[]>([]);
  const [sure, setSure] = useState<string | null>(null);

  const load = useCallback(async (k: string) => {
    setMsg("");
    const r = await fetch("/api/admin", { headers: { "x-admin-key": k }, cache: "no-store" }).catch(() => null);
    if (!r?.ok) {
      setMsg(r?.status === 404 ? "管理画面は無効です(ADMIN_PASSWORD が未設定)。" : r?.status === 401 ? "パスワードが違います。" : r?.status === 429 ? "間違いが続いたため、しばらく開けません。" : "読み込めませんでした。");
      return;
    }
    const j = (await r.json()) as { moves: Move[] };
    setMoves(j.moves);
    setKey(k);
  }, []);
  const del = async (m: Move) => {
    if (sure !== m.id) return setSure(m.id);
    setSure(null);
    const r = await fetch("/api/admin", { method: "DELETE", headers: { "Content-Type": "application/json", "x-admin-key": key }, body: JSON.stringify({ id: m.id }) }).catch(() => null);
    if (r?.ok) setMoves((a) => a.filter((x) => x.id !== m.id));
    else setMsg("削除できませんでした。");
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
