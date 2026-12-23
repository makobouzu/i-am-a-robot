import { checkMove, type Move } from "@/lib/moves";
import { create, increment, listDesc, patch, remove } from "./firestore";

/** Firestore: robot_moves (what visitors left), robot_counts (running numbers), robot_samples (recordings for training) */
const MOVES = "robot_moves", COUNTS = "robot_counts", SAMPLES = "robot_samples";

/** newest day first; the hour is random, so this says nothing about when someone was here */
export const blurredNow = () => Math.floor(Date.now() / 86_400_000) * 86_400_000 + Math.floor(Math.random() * 86_400_000);

export async function listMoves(limit: number): Promise<Move[]> {
  const rows: Record<string, unknown>[] = await listDesc(MOVES, "at", limit);
  const out = rows.flatMap((d) => {
    try {
      const m = checkMove(JSON.parse(String(d.m)));
      return m ? [{ id: String(d.id), no: Number(d.no ?? 0), ...m }] : [];
    } catch {
      return [];
    }
  });
  // the first few were left before there were numbers: count them from the oldest
  const bare = out.filter((m) => !m.no);
  bare.forEach((m, i) => (m.no = bare.length - i));
  return out.sort((a, b) => b.no - a.no);
}

export async function addMove(id: string, m: Omit<Move, "id" | "no">) {
  let no = await increment(COUNTS, "moves", "n");
  if (no === 1) {
    // first numbered one: give the earlier ones their numbers for good, then continue after them
    const old = (await listMoves(300)).filter((q) => q.no);
    for (const q of old) await patch(MOVES, q.id, { no: q.no });
    if (old.length) no = await increment(COUNTS, "moves", "n", old.length);
  }
  await create(MOVES, id, { m: JSON.stringify(m), at: blurredNow(), no });
  return no;
}
export const removeMove = (id: string) => remove(MOVES, id);

export async function addSample(id: string, checks: unknown) {
  await create(SAMPLES, id, { c: JSON.stringify(checks), at: blurredNow() });
  return increment(COUNTS, "samples", "n");
}
export async function listSamples() {
  const rows: Record<string, unknown>[] = await listDesc(SAMPLES, "at", 1000);
  return rows.flatMap((d) => {
    try {
      return [JSON.parse(String(d.c)) as unknown];
    } catch {
      return [];
    }
  });
}
