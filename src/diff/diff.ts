/** 一致以外の操作のコスト。一致は常に 0 */
export interface Costs {
  substitute: number;
  delete: number;
  insert: number;
}

export const DEFAULT_COSTS: Costs = { substitute: 1, delete: 1, insert: 1 };

/** 計算する DP 表のセル数の上限 */
export const MAX_CELLS = 4_000_000;

/** aIndex・bIndex は、それぞれ A・B のトークン列での位置（0 始まり） */
export type DiffOp =
  | { kind: "match"; a: string; b: string; aIndex: number; bIndex: number }
  | { kind: "substitute"; a: string; b: string; aIndex: number; bIndex: number }
  | { kind: "delete"; a: string; aIndex: number }
  | { kind: "insert"; b: string; bIndex: number };

export type OpKind = DiffOp["kind"];

export interface DiffSummary {
  distance: number;
  counts: Record<OpKind, number>;
}

export type DiffResult =
  | { ok: true; ops: DiffOp[]; summary: DiffSummary }
  | { ok: false; reason: "tooLarge"; cellCount: number };

// 各セルに、そこへ来た最後の操作を持たせる
const FROM_DIAGONAL = 0;
const FROM_DELETE = 1;
const FROM_INSERT = 2;

/**
 * トークン列 a を b に変える操作の列を、DP マッチングで求める。
 * 距離が最小の経路のうち一致数が最大のものを選ぶ。決まりは docs/algorithm.md の「経路の選び方」
 */
export function diffTokens(
  a: readonly string[],
  b: readonly string[],
  costs: Costs = DEFAULT_COSTS,
): DiffResult {
  assertValidCosts(costs);

  const rows = a.length + 1;
  const cols = b.length + 1;
  const cellCount = rows * cols;
  if (cellCount > MAX_CELLS)
    return { ok: false, reason: "tooLarge", cellCount };

  // 距離と一致数の組をセルごとに持ち、(距離が小さい, 一致数が大きい) の辞書式順で比べる。
  // 2つの値はどちらも経路に沿って足し合わせるだけなので、この順で各セルの最良を取れば全体でも最良になる
  const distance = new Float64Array(cellCount);
  const matches = new Int32Array(cellCount);
  const from = new Uint8Array(cellCount);

  // この関数と traceBack の添字は、ループの範囲から常に表とトークン列の中にある。
  // 最も内側のループで毎回範囲を確かめ直さないよう、非 null 表明（!）で済ませる
  for (let i = 1; i < rows; i++) {
    distance[i * cols] = distance[(i - 1) * cols]! + costs.delete;
    from[i * cols] = FROM_DELETE;
  }
  for (let j = 1; j < cols; j++) {
    distance[j] = distance[j - 1]! + costs.insert;
    from[j] = FROM_INSERT;
  }

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cell = i * cols + j;
      const diag = cell - cols - 1;
      const up = cell - cols;
      const left = cell - 1;

      // 候補は 対角 → 削除 → 挿入 の順に見て、より良いときだけ置き換える。
      // 同点なら先に見たものが残り、たどるときにこの順で先に当たる経路になる
      const isMatch = a[i - 1] === b[j - 1];
      let bestDistance = distance[diag]! + (isMatch ? 0 : costs.substitute);
      let bestMatches = matches[diag]! + (isMatch ? 1 : 0);
      let bestFrom = FROM_DIAGONAL;

      const deleteDistance = distance[up]! + costs.delete;
      if (isBetter(deleteDistance, matches[up]!, bestDistance, bestMatches)) {
        bestDistance = deleteDistance;
        bestMatches = matches[up]!;
        bestFrom = FROM_DELETE;
      }

      const insertDistance = distance[left]! + costs.insert;
      if (isBetter(insertDistance, matches[left]!, bestDistance, bestMatches)) {
        bestDistance = insertDistance;
        bestMatches = matches[left]!;
        bestFrom = FROM_INSERT;
      }

      distance[cell] = bestDistance;
      matches[cell] = bestMatches;
      from[cell] = bestFrom;
    }
  }

  const ops = traceBack(a, b, from, cols);
  return {
    ok: true,
    ops,
    summary: { distance: distance[cellCount - 1]!, counts: countOps(ops) },
  };
}

function isBetter(
  distance: number,
  matches: number,
  bestDistance: number,
  bestMatches: number,
): boolean {
  return (
    distance < bestDistance ||
    (distance === bestDistance && matches > bestMatches)
  );
}

function traceBack(
  a: readonly string[],
  b: readonly string[],
  from: Uint8Array,
  cols: number,
): DiffOp[] {
  const ops: DiffOp[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    switch (from[i * cols + j]) {
      case FROM_DIAGONAL: {
        const tokenA = a[i - 1]!;
        const tokenB = b[j - 1]!;
        ops.push({
          kind: tokenA === tokenB ? "match" : "substitute",
          a: tokenA,
          b: tokenB,
          aIndex: i - 1,
          bIndex: j - 1,
        });
        i--;
        j--;
        break;
      }
      case FROM_DELETE:
        ops.push({ kind: "delete", a: a[i - 1]!, aIndex: i - 1 });
        i--;
        break;
      case FROM_INSERT:
        ops.push({ kind: "insert", b: b[j - 1]!, bIndex: j - 1 });
        j--;
        break;
    }
  }
  return ops.reverse();
}

function countOps(ops: readonly DiffOp[]): Record<OpKind, number> {
  const counts: Record<OpKind, number> = {
    match: 0,
    substitute: 0,
    delete: 0,
    insert: 0,
  };
  for (const op of ops) counts[op.kind]++;
  return counts;
}

function assertValidCosts(costs: Costs): void {
  for (const [name, value] of Object.entries(costs)) {
    if (!Number.isInteger(value) || value < 0) {
      throw new RangeError(
        `コスト ${name} は 0 以上の整数にしてください（${value}）`,
      );
    }
  }
}
