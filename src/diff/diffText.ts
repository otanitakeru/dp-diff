import {
  type Costs,
  DEFAULT_COSTS,
  type DiffOp,
  type DiffSummary,
  MAX_CELLS,
  diffTokens,
} from "./diff";
import { splitChars, splitLines } from "./tokenize";

/**
 * 置換になった行の組の中の比較。決まりは docs/algorithm.md の「行の中の比較」。
 * byOpIndex は、行どうしの操作の列での置換の位置から、その2行を文字の列として比べた操作の列へ
 */
export type LineDetails =
  | { status: "compared"; byOpIndex: ReadonlyMap<number, DiffOp[]> }
  | { status: "tooLarge"; cellCount: number };

export type TextDiffResult =
  | { ok: true; ops: DiffOp[]; summary: DiffSummary; lineDetails: LineDetails }
  | { ok: false; reason: "tooLarge"; cellCount: number };

/** 2つのテキストを、行どうしで対応づけ、置換になった行の中を文字で比べる */
export function diffText(
  a: string,
  b: string,
  costs: Costs = DEFAULT_COSTS,
): TextDiffResult {
  const result = diffTokens(splitLines(a), splitLines(b), costs);
  if (!result.ok) return result;
  return { ...result, lineDetails: compareInsideLines(result.ops, costs) };
}

function compareInsideLines(ops: readonly DiffOp[], costs: Costs): LineDetails {
  const pairs: { opIndex: number; a: string[]; b: string[] }[] = [];
  let cellCount = 0;
  ops.forEach((op, opIndex) => {
    if (op.kind !== "substitute") return;
    const a = splitChars(op.a);
    const b = splitChars(op.b);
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
