import { createSign } from "node:crypto";

/**
 * Minimal Firestore REST client authenticated with a service account (no SDK dependency).
 * Env: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY (server-side only, never NEXT_PUBLIC_).
 */
// Values pasted into the Vercel dashboard often carry quotes, spaces or escaped line breaks: tolerate them.
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim();
const fromJson = (() => {
  // Optional: the whole service-account JSON in one variable.
  try {
    const raw = clean(process.env.FIREBASE_SERVICE_ACCOUNT);
    return raw ? (JSON.parse(raw) as { project_id?: string; client_email?: string; private_key?: string }) : {};
  } catch {
    return {};
  }
})();
// The JSON, when given, wins: it keeps the email and key of one service account together.
const projectId = fromJson.project_id || clean(process.env.FIREBASE_PROJECT_ID);
const clientEmail = fromJson.client_email || clean(process.env.FIREBASE_CLIENT_EMAIL);
const privateKey = (fromJson.private_key || clean(process.env.FIREBASE_PRIVATE_KEY)).replace(/\\n/g, "\n").replace(/\r/g, "");

export const dbEnabled = () => Boolean(projectId && clientEmail && privateKey);

const root = () => `projects/${projectId}/databases/(default)/documents`;
const api = () => `https://firestore.googleapis.com/v1/${root()}`;

let cached: { token: string; exp: number } | null = null;

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

async function token(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${head}.${body}`);
  const jwt = `${head}.${body}.${signer.sign(privateKey).toString("base64url")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!res.ok) {
    // Google's answer names the problem (e.g. invalid_grant: Invalid JWT Signature) and holds no secrets.
    const why = (await res.text()).slice(0, 300);
    throw new Error(`firestore auth ${res.status} ${why} (email=${clientEmail.replace(/^(.{4}).*(@.*)$/, "$1…$2")}, project=${projectId}, key=${privateKey.includes("BEGIN PRIVATE KEY") ? "pem" : "not-pem"})`);
  }
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: now + j.expires_in };
  return j.access_token;
}

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${api()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`firestore ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

// ---- value encoding -------------------------------------------------------

export type Bytes = { __bytes: string };
type Val = Record<string, unknown>;

export function enc(v: unknown): Val {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  if (typeof v === "object" && "__bytes" in (v as object)) return { bytesValue: (v as Bytes).__bytes };
  return { mapValue: { fields: encFields(v as Record<string, unknown>) } };
}

export const encFields = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));

export function dec(v: Val): unknown {
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("bytesValue" in v) return v.bytesValue;
  if ("arrayValue" in v) return (((v.arrayValue as Val).values as Val[]) ?? []).map(dec);
  if ("mapValue" in v) return decFields(((v.mapValue as Val).fields as Record<string, Val>) ?? {});
  return null;
}

export const decFields = (f: Record<string, Val>) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, dec(v)]));

type Doc = { name: string; fields?: Record<string, Val> };
const idOf = (d: Doc) => d.name.split("/").pop()!;

// ---- operations -----------------------------------------------------------

export async function create(col: string, id: string, data: Record<string, unknown>) {
  await call(`/${col}?documentId=${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ fields: encFields(data) }) });
}

export async function get(col: string, id: string): Promise<Record<string, unknown> | null> {
  const d = (await call(`/${col}/${encodeURIComponent(id)}`)) as Doc | null;
  return d ? { id: idOf(d), ...decFields(d.fields ?? {}) } : null;
}

/** Several documents of one collection in one request; missing ones are left out of the result. */
export async function getMany(col: string, ids: string[]): Promise<Record<string, Record<string, unknown>>> {
  if (!ids.length) return {};
  const rows = (await call(":batchGet", {
    method: "POST",
    body: JSON.stringify({ documents: ids.map((id) => `${root()}/${col}/${id}`) }),
  })) as { found?: Doc }[] | null;
  const out: Record<string, Record<string, unknown>> = {};
  for (const r of rows ?? []) if (r.found) out[idOf(r.found)] = decFields(r.found.fields ?? {});
  return out;
}

/** Update the given fields. A field in `remove` is deleted. The document must exist. */
export async function patch(col: string, id: string, data: Record<string, unknown>, remove: string[] = []) {
  const mask = [...Object.keys(data), ...remove].map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join("&");
  await call(`/${col}/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
    method: "PATCH",
    body: JSON.stringify({ fields: encFields(data) }),
  });
}

/** Set the given fields, creating the document if needed. */
export async function upsert(col: string, id: string, data: Record<string, unknown>) {
  const mask = Object.keys(data).map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join("&");
  await call(`/${col}/${encodeURIComponent(id)}?${mask}`, { method: "PATCH", body: JSON.stringify({ fields: encFields(data) }) });
}

/** Atomically add `by` to a numeric field (creating the document if needed); returns the new value. */
export async function increment(col: string, id: string, field: string, by = 1, mustExist = false): Promise<number> {
  const j = (await call(":commit", {
    method: "POST",
    body: JSON.stringify({
      writes: [
        {
          update: { name: `${root()}/${col}/${id}`, fields: {} },
          updateMask: { fieldPaths: [] },
          updateTransforms: [{ fieldPath: field, increment: { integerValue: String(by) } }],
          ...(mustExist ? { currentDocument: { exists: true } } : {}),
        },
      ],
    }),
  })) as { writeResults: { transformResults: Val[] }[] };
  return Number(dec(j.writeResults[0].transformResults[0]));
}

/** Documents ordered by a numeric field, descending, below `before` if given. Documents without the field are skipped. */
export async function listDesc(col: string, field: string, limit: number, before?: number) {
  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: col }],
    orderBy: [{ field: { fieldPath: field }, direction: "DESCENDING" }],
    limit,
  };
  if (before !== undefined)
    structuredQuery.where = { fieldFilter: { field: { fieldPath: field }, op: "LESS_THAN", value: enc(before) } };
  const rows = (await call(":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery }) })) as { document?: Doc }[];
  return rows.filter((r) => r.document).map((r) => ({ id: idOf(r.document!), ...decFields(r.document!.fields ?? {}) }));
}

export async function remove(col: string, id: string) {
  await call(`/${col}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Deletes a few drafts whose expireAt has passed (no TTL policy needed, so no billing needed). */
export async function sweepExpired(limit = 10) {
  const rows = (await call(":runQuery", {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "specimens" }],
        where: { fieldFilter: { field: { fieldPath: "expireAt" }, op: "LESS_THAN", value: enc(new Date()) } },
        limit,
      },
    }),
  })) as { document?: Doc }[];
  for (const r of rows) {
    if (!r.document) continue;
    const id = idOf(r.document);
    await remove("images", id).catch(() => {});
    await remove("specimens", id).catch(() => {});
  }
}
