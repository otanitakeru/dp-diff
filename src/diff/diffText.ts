import {
  type Costs,
  DEFAULT_COSTS,
  type DiffOp,
  type DiffSummary,
  MAX_CELLS,
  diffTokens,
} from "./diff";
import { type TokenUnit, tokenize } from "./tokenize";

/**
 * 単位が行のときの、置換になった行の組の中の比較。決まりは docs/algorithm.md の「行の中の比較」。
 * byOpIndex は、行どうしの操作の列での置換の位置から、その2行を文字単位で比べた操作の列へ
 */
export type LineDetails =
  | { status: "compared"; byOpIndex: ReadonlyMap<number, DiffOp[]> }
  | { status: "tooLarge"; cellCount: number };

export type TextDiffResult =
  | {
      ok: true;
      ops: DiffOp[];
      summary: DiffSummary;
      /** 単位が文字のときは null */
      lineDetails: LineDetails | null;
    }
  | { ok: false; reason: "tooLarge"; cellCount: number };

/** 2つのテキストを、選んだ単位のトークンに分けて比べる */
export function diffText(
  a: string,
  b: string,
  unit: TokenUnit,
  costs: Costs = DEFAULT_COSTS,
): TextDiffResult {
  const result = diffTokens(tokenize(a, unit), tokenize(b, unit), costs);
  if (!result.ok) return result;
  if (unit === "char") return { ...result, lineDetails: null };
  return { ...result, lineDetails: compareInsideLines(result.ops, costs) };
}

function compareInsideLines(ops: readonly DiffOp[], costs: Costs): LineDetails {
  const pairs: { opIndex: number; a: string[]; b: string[] }[] = [];
  let cellCount = 0;
  ops.forEach((op, opIndex) => {
    if (op.kind !== "substitute") return;
    const a = tokenize(op.a, "char");
    const b = tokenize(op.b, "char");
    pairs.push({ opIndex, a, b });
    cellCount += (a.length + 1) * (b.length + 1);
  });
  if (cellCount > MAX_CELLS) return { status: "tooLarge", cellCount };

  const byOpIndex = new Map<number, DiffOp[]>();
  for (const { opIndex, a, b } of pairs) {
    const inner = diffTokens(a, b, costs);
    // 合計で上限を確かめたので、1組ずつの上限も超えない
    if (!inner.ok) throw new Error("行の中の比較が上限を超えました");
    byOpIndex.set(opIndex, inner.ops);
  }
  return { status: "compared", byOpIndex };
}
