import { type Step, type StepCosts, align } from "./align";

/** 文字の削除・挿入のコスト。一致は常に 0 で、文字の置換はない */
export interface Costs {
  delete: number;
  insert: number;
}

export const DEFAULT_COSTS: Costs = { delete: 1, insert: 1 };

/**
 * 1つの DP 表のセル数の上限。表は1セルあたり十数バイトのメモリを使うので、これで一度に持つメモリを抑える。
 * 決まりは docs/algorithm.md の「大きさの上限」
 */
export const MAX_TABLE_CELLS = 4_000_000;

/**
 * 上限を超えたため計算しなかったときの結果。
 * reason は超えた上限: 1組の文字の表（charTable）、行どうしの表（lineTable）、表のセル数の合計（totalCells）
 */
export interface TooLarge {
  ok: false;
  reason: "charTable" | "lineTable" | "totalCells";
  cellCount: number;
  limit: number;
}

/** aIndex・bIndex は、それぞれ A・B の列での位置（0 始まり） */
export type DiffOp =
  | { kind: "match"; a: string; b: string; aIndex: number; bIndex: number }
  | { kind: "substitute"; a: string; b: string; aIndex: number; bIndex: number }
  | { kind: "delete"; a: string; aIndex: number }
  | { kind: "insert"; b: string; bIndex: number };

/** 文字どうしの比較の操作。文字の置換はないので、一致・削除・挿入だけ */
export type TokenOp = Exclude<DiffOp, { kind: "substitute" }>;

export type OpKind = DiffOp["kind"];

export interface DiffSummary {
  distance: number;
  counts: Record<OpKind, number>;
}

export type DiffResult =
  { ok: true; ops: TokenOp[]; summary: DiffSummary } | TooLarge;

/**
 * 文字の列 a を b に変える操作の列を、DP マッチングで求める。
 * 距離が最小の経路のうち一致数が最大のものを選ぶ。決まりは docs/algorithm.md の「文字のコスト」と「経路の選び方」
 */
export function diffTokens(
  a: readonly string[],
  b: readonly string[],
  costs: Costs = DEFAULT_COSTS,
): DiffResult {
  assertValidCosts(costs);
  const cellCount = (a.length + 1) * (b.length + 1);
  if (cellCount > MAX_TABLE_CELLS)
    return {
      ok: false,
      reason: "charTable",
      cellCount,
      limit: MAX_TABLE_CELLS,
    };

  const alignment = align(a.length, b.length, charStepCosts(a, b, costs));
  const ops = toOps(a, b, alignment.steps).map((op) => {
    // 等しくない文字の対角は距離が無限大で選ばれないので、置換は出ない
    if (op.kind === "substitute")
      throw new Error("文字どうしの比較で置換が選ばれました");
    return op;
  });
  return {
    ok: true,
    ops,
    summary: { distance: alignment.distance, counts: countOps(ops) },
  };
}

/** 文字どうしを比べるときの1歩ごとのコスト。決まりは docs/algorithm.md の「文字のコスト」 */
export function charStepCosts(
  a: readonly string[],
  b: readonly string[],
  costs: Costs,
): StepCosts {
  return {
    // 等しくない文字どうしは対応づけない（文字の置換はない）。削除・挿入の経路は常に有限なので、必ずそちらになる
    diagonalDistance: (i, j) => (a[i] === b[j] ? 0 : Infinity),
    diagonalMatches: (i, j) => (a[i] === b[j] ? 1 : 0),
    deleteDistance: () => costs.delete,
    insertDistance: () => costs.insert,
  };
}

/** 経路の操作を、A・B の要素を持たせた操作の列にする。対角は、要素が等しければ一致、違えば置換 */
export function toOps(
  a: readonly string[],
  b: readonly string[],
  steps: readonly Step[],
): DiffOp[] {
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  // 経路は A・B の長さどおりに進むので、添字は常に範囲の中にある
  for (const step of steps) {
    switch (step) {
      case "diagonal": {
        const tokenA = a[i]!;
        const tokenB = b[j]!;
        ops.push({
          kind: tokenA === tokenB ? "match" : "substitute",
          a: tokenA,
          b: tokenB,
          aIndex: i++,
          bIndex: j++,
        });
        break;
      }
      case "delete":
        ops.push({ kind: "delete", a: a[i]!, aIndex: i++ });
        break;
      case "insert":
        ops.push({ kind: "insert", b: b[j]!, bIndex: j++ });
        break;
    }
  }
  return ops;
}

export function countOps(ops: readonly DiffOp[]): Record<OpKind, number> {
  const counts: Record<OpKind, number> = {
    match: 0,
    substitute: 0,
    delete: 0,
    insert: 0,
  };
  for (const op of ops) counts[op.kind]++;
  return counts;
}

export function assertValidCosts(costs: Costs): void {
  for (const [name, value] of Object.entries(costs)) {
    if (!Number.isInteger(value) || value < 0) {
      throw new RangeError(
        `コスト ${name} は 0 以上の整数にしてください（${value}）`,
      );
    }
  }
}
