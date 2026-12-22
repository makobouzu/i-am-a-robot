import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { create, dbEnabled, get, listDesc, remove } from "@/lib/server/firestore";
import { clientIp, rateLimited, sameOrigin } from "@/lib/server/guard";
import { checkMove } from "@/lib/moves";

export const runtime = "nodejs";

/**
 * The archive of human moves. Only what a visitor agreed to leave: one check's positions and timing (numbers only).
 * No name, no address, no time of day. Whoever left a move can take it back with the key kept on their device.
 */
const COL = "robot_moves";
const LIST = 96;
const json = (data: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function GET() {
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  try {
    const rows: Record<string, unknown>[] = await listDesc(COL, "at", LIST);
    const moves = rows.flatMap((d) => {
      try {
        const m = checkMove(JSON.parse(String(d.m)));
        return m ? [{ id: String(d.id), ...m }] : [];
      } catch {
        return [];
      }
    });
    return json({ moves }, 200, "public, s-maxage=5, stale-while-revalidate=30");
  } catch (e) {
    console.error("moves list", e);
    return json({ error: "storage" }, 500);
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  if (rateLimited(`moves:${clientIp(req)}`, 4, 10 * 60 * 1000)) return json({ error: "slow_down" }, 429);
  const text = await req.text();
  if (text.length > 24_000) return json({ error: "too_big" }, 413);
  let m = null;
  try {
    m = checkMove(JSON.parse(text));
  } catch {}
  if (!m) return json({ error: "bad_request" }, 400);
  const id = randomBytes(9).toString("base64url").replace(/^[-_]/, "a");
  const key = randomBytes(18).toString("base64url");
  // "at" only orders the list: the day, with a random hour, so it says nothing about when someone was here
  const at = Math.floor(Date.now() / 86_400_000) * 86_400_000 + Math.floor(Math.random() * 86_400_000);
  try {
    await create(COL, id, { m: JSON.stringify(m), at, keyHash: sha(key) });
    return json({ id, key });
  } catch (e) {
    console.error("moves create", e);
    return json({ error: "storage" }, 500);
  }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  if (rateLimited(`moves-del:${clientIp(req)}`, 20, 10 * 60 * 1000)) return json({ error: "slow_down" }, 429);
  let id = "", key = "";
  try {
    const b = (await req.json()) as { id?: unknown; key?: unknown };
    id = String(b.id ?? "");
    key = String(b.key ?? "");
  } catch {}
  if (!/^[\w-]{8,16}$/.test(id) || !/^[\w-]{20,40}$/.test(key)) return json({ error: "bad_request" }, 400);
  try {
    const d = await get(COL, id);
    if (!d) return json({ ok: true });
    if (!timingSafeEqual(Buffer.from(String(d.keyHash)), Buffer.from(sha(key)))) return json({ error: "forbidden" }, 403);
    await remove(COL, id);
    return json({ ok: true });
  } catch (e) {
    console.error("moves delete", e);
    return json({ error: "storage" }, 500);
  }
}
