import { dbEnabled } from "@/lib/server/firestore";
import { listMoves, removeMove } from "@/lib/server/archive";
import { adminHeaders, checkAdmin } from "@/lib/server/admin";
import { sameOrigin } from "@/lib/server/guard";

export const runtime = "nodejs";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...adminHeaders } });
const gate = async (req: Request) => {
  const a = await checkAdmin(req);
  return a === "ok" ? null : json({ error: a }, a === "off" ? 404 : a === "slow" ? 429 : 401);
};

/** the moves people left */
export async function GET(req: Request) {
  const no = await gate(req);
  if (no) return no;
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  try {
    return json({ moves: await listMoves(300) });
  } catch (e) {
    console.error("admin list", e);
    return json({ error: "storage" }, 500);
  }
}

/** remove one move for good */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const no = await gate(req);
  if (no) return no;
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  let id = "";
  try {
    id = String(((await req.json()) as { id?: unknown }).id ?? "");
  } catch {}
  if (!/^[\w-]{8,16}$/.test(id)) return json({ error: "bad_request" }, 400);
  try {
    await removeMove(id);
    return json({ ok: true });
  } catch (e) {
    console.error("admin delete", e);
    return json({ error: "storage" }, 500);
  }
}
