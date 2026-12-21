import { align } from "./align";
import {
  type Costs,
  DEFAULT_COSTS,
  type DiffOp,
  type DiffSummary,
  type TokenOp,
  MAX_CHAR_TABLE_CELLS,
  type TooLarge,
  assertValidCosts,
  charStepCosts,
  countOps,
  diffTokens,
  toOps,
} from "./diff";
import { splitChars, splitLines } from "./tokenize";

export type TextDiffResult =
  | {
      ok: true;
      /** 行どうしの操作の列 */
      ops: DiffOp[];
      /** 行どうしの操作の列での置換の位置から、その2行を文字の列として比べた操作の列へ */
      inner: ReadonlyMap<number, TokenOp[]>;
      /** 距離は文字の距離の合計、数は行どうしの操作の数 */
      summary: DiffSummary;
    }
  | TooLarge;

/**
 * 2つのテキストの行どうしを対応づけ、置換になった行の中を文字で比べる。
 * 行の置換のコストは2行の文字の距離にし、似ている行どうしを対にする。似ていない行どうしは置換にしない。
 * 決まりは docs/algorithm.md の「行のコスト」。
 * onProgress には、行の組を1つ比べるたびに、比べ終えた文字の表のセル数と、その合計を渡す。
 * 時間のほとんどは行の組の比較にかかるので、そのあとの行どうしの比較は数えない
 */
export function diffText(
  a: string,
  b: string,
  costs: Costs = DEFAULT_COSTS,
  onProgress?: (doneCells: number, totalCells: number) => void,
): TextDiffResult {
  assertValidCosts(costs);
  const linesA = splitLines(a);
  const linesB = splitLines(b);
  const charsA = linesA.map(splitChars);
  const charsB = linesB.map(splitChars);

  const tooLarge = checkSize(charsA, charsB);
  if (tooLarge) return tooLarge;

  // すべての行の組を先に比べ、組ごとの一致数の表にする。
  // 表に持つのは一致数だけにする。組の距離と、置換で対にできるかは一致数から求まり、
  // 表は行数 × 行数の大きさになるので、持つ値を増やすと行の多い入力でメモリが足りなくなるため。
  // 操作の列も作らない（組の数が多いと時間がかかるため）
  const pairMatches = new Int32Array(linesA.length * linesB.length);
  // 組ごとの文字の表のセル数 (|a_i| + 1) × (|b_j| + 1) の合計は、A・B それぞれの (行の文字数 + 1) の和の積になる。
  // 表を作らない等しい行の組も数える（その分は一度に進む）
  const totalCells = cellSum(charsA) * cellSum(charsB);
  let doneCells = 0;
  charsA.forEach((lineA, i) => {
    charsB.forEach((lineB, j) => {
      pairMatches[i * linesB.length + j] =
        linesA[i] === linesB[j]
          ? lineA.length
          : align(
              lineA.length,
              lineB.length,
              charStepCosts(lineA, lineB, costs),
            ).matches;
      doneCells += (lineA.length + 1) * (lineB.length + 1);
      onProgress?.(doneCells, totalCells);
    });
  });

  // 添字は、align が渡す範囲（行の数の中）に限られる
  const alignment = align(linesA.length, linesB.length, {
    diagonalDistance: (i, j) =>
      pairDistance(
        pairMatches[i * linesB.length + j]!,
        charsA[i]!.length,
        charsB[j]!.length,
        costs,
      ),
    diagonalMatches: (i, j) => pairMatches[i * linesB.length + j]!,
    deleteDistance: (i) => charsA[i]!.length * costs.delete,
    insertDistance: (j) => charsB[j]!.length * costs.insert,
  });
  const ops = toOps(linesA, linesB, alignment.steps);

  // 置換になった組だけ、操作の列を作り直す（すべての組の操作の列を持ち続けないため）
  const inner = new Map<number, TokenOp[]>();
  ops.forEach((op, opIndex) => {
    if (op.kind !== "substitute") return;
    inner.set(
      opIndex,
      compareLine(charsA[op.aIndex]!, charsB[op.bIndex]!, costs).ops,
    );
  });

  return {
    ok: true,
    ops,
    inner,
    summary: { distance: alignment.distance, counts: countOps(ops) },
  };
}

/** 行の置換を選べる、2行の似かたの下限。決まりは docs/algorithm.md の「行のコスト」 */
export const MIN_LINE_SIMILARITY = 0.5;

/**
 * 2行を対角（一致か置換）で対応づけたときの距離を、その2行を文字の列として比べた一致数から求める。
 * 文字の置換がないので、距離は、一致しなかった文字の削除と挿入のコストの合計になる（docs/algorithm.md の「経路の選び方」の式）。
 * 等しい行どうしは、一致数が文字数と同じなので 0 になる。
 * 似ていない組は無限大にし、行どうしの DP で対角を選べなくする（削除・挿入の経路は常に有限なので、必ずそちらになる）
 */
function pairDistance(
  matches: number,
  lengthA: number,
  lengthB: number,
  costs: Costs,
): number {
  if (!isSimilar(matches, lengthA, lengthB)) return Infinity;
  return (
    costs.delete * (lengthA - matches) + costs.insert * (lengthB - matches)
  );
}

/** 2行が対角で対にできるほど似ているか。似かたは 2 × 一致数 ÷ 2行の文字数の和で、等しい行どうしは 1 */
function isSimilar(matches: number, lengthA: number, lengthB: number): boolean {
  // 割り算をせずに比べる（空の行どうしで文字数の和が 0 になっても比べられ、割り算の誤差も避けられるため）
  return 2 * matches >= MIN_LINE_SIMILARITY * (lengthA + lengthB);
}

/**
 * 行どうしを比べる DP 表のセル数の上限。この表は、1組の文字の表より1セルあたりのメモリが大きい（組ごとの一致数も持つため）。
 * 決まりは docs/algorithm.md の「大きさの上限」
 */
export const MAX_LINE_TABLE_CELLS = 36_000_000;

/**
 * 1つの表が上限を超えていれば、超えた上限を返す。計算の時間（表のセル数の合計）には上限を設けない。
 * 時間がかかっても画面は固まらず、待つのをやめたければ中止できるため。決まりは docs/algorithm.md の「大きさの上限」。
 * 両方を超えたときは1組の文字の表を伝える。長すぎる行を短くすれば済むことが多く、直す所が絞れるため
 */
function checkSize(
  charsA: readonly (readonly string[])[],
  charsB: readonly (readonly string[])[],
): TooLarge | null {
  const longestA = charsA.reduce(
    (max, chars) => Math.max(max, chars.length),
    0,
  );
  const longestB = charsB.reduce(
    (max, chars) => Math.max(max, chars.length),
    0,
  );
  const charTable = (longestA + 1) * (longestB + 1);
  if (charTable > MAX_CHAR_TABLE_CELLS)
    return tooLarge("charTable", charTable, MAX_CHAR_TABLE_CELLS);

  const lineTable = (charsA.length + 1) * (charsB.length + 1);
  if (lineTable > MAX_LINE_TABLE_CELLS)
    return tooLarge("lineTable", lineTable, MAX_LINE_TABLE_CELLS);
  return null;
}

function cellSum(lines: readonly (readonly string[])[]): number {
  return lines.reduce((sum, chars) => sum + chars.length + 1, 0);
}

function tooLarge(
  reason: TooLarge["reason"],
  cellCount: number,
  limit: number,
): TooLarge {
  return { ok: false, reason, cellCount, limit };
}

function compareLine(a: readonly string[], b: readonly string[], costs: Costs) {
  const result = diffTokens(a, b, costs);
  // いちばん長い行どうしの表で上限を確かめたので、どの組の表も上限を超えない
  if (!result.ok) throw new Error("行の中の比較が上限を超えました");
  return result;
}
