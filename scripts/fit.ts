import { vector, type CheckModel } from "../src/lib/model.ts";

export interface Row { p: { k: string; v: number }[]; touch: boolean; y: 0 | 1; w: number } // y: 1 = machine
/** solve A x = b (A symmetric, positive definite, tiny) */
function solve(A: number[][], b: number[]) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < n; r++) {
      if (r === i || !M[i][i]) continue;
      const f = M[r][i] / M[i][i];
      for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** weighted ridge logistic regression; weights stay ≤ 0, so more noise can never look more like a machine */
export function fit(id: string, data: Row[], RIDGE = 5): CheckModel {
  const d = vector({ mu: [], w: [] }, id, []).length - 1;
  const m: CheckModel = { mu: new Array(d).fill(0), w: new Array(d + 1).fill(0) };
  const W = data.reduce((a, r) => a + r.w, 0);
  const raw = data.map((e) => vector(m, id, e.p, e.touch));
  m.mu = m.mu.map((_, i) => raw.reduce((a, x, r) => a + x[i] * data[r].w, 0) / W);
  const X = data.map((e) => vector(m, id, e.p, e.touch));
  for (let it = 0; it < 60; it++) {
    const g = m.w.map((v, i) => (i < d ? RIDGE * v : 0));
    const H = m.w.map((_, i) => m.w.map((_, j) => (i === j ? (i < d ? RIDGE : 1e-6) : 0)));
    X.forEach((x, r) => {
      const p = 1 / (1 + Math.exp(-x.reduce((a, v, i) => a + v * m.w[i], 0)));
      for (let i = 0; i <= d; i++) {
        g[i] += data[r].w * (p - data[r].y) * x[i];
        for (let j = 0; j <= d; j++) H[i][j] += data[r].w * p * (1 - p) * x[i] * x[j];
      }
    });
    const st = solve(H, g);
    m.w = m.w.map((v, i) => { const u = v - 0.7 * st[i]; return i < d ? Math.min(0, u) : u; });
  }
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  return { mu: m.mu.map(r4), w: m.w.map(r4) };
}
