import { describe, expect, it } from "vitest";
import {
  type Costs,
  DEFAULT_COSTS,
  MAX_CHAR_TABLE_CELLS,
  type TokenOp,
  diffTokens,
} from "./diff";

function chars(text: string): string[] {
  return Array.from(text);
}

function diffOk(a: string[], b: string[], costs?: Costs) {
  const result = diffTokens(a, b, costs);
  if (!result.ok) throw new Error("計算されなかった");
  return result;
}

/** 操作の列を、種類とトークンだけの短い表記にする */
function describeOps(ops: TokenOp[]): string[] {
  return ops.map((op) => {
    switch (op.kind) {
      case "match":
        return `=${op.a}`;
      case "delete":
        return `-${op.a}`;
      case "insert":
        return `+${op.b}`;
    }
  });
}

/** すべての経路を調べて、最小の距離とその距離での最大の一致数を求める（小さな入力の検算用） */
function bruteForce(
  a: string[],
  b: string[],
  costs: Costs,
): { distance: number; matches: number } {
  const memo = new Map<string, { distance: number; matches: number }>();
  const best = (
    i: number,
    j: number,
  ): { distance: number; matches: number } => {
    if (i === a.length && j === b.length) return { distance: 0, matches: 0 };
    const key = `${i},${j}`;
    const cached = memo.get(key);
    if (cached) return cached;
    const candidates: { distance: number; matches: number }[] = [];
    // 文字の置換はないので、対角に進めるのは等しい文字どうしだけ
    if (i < a.length && j < b.length && a[i] === b[j]) {
      const rest = best(i + 1, j + 1);
      candidates.push({ distance: rest.distance, matches: rest.matches + 1 });
    }
    if (i < a.length) {
      const rest = best(i + 1, j);
      candidates.push({
        distance: rest.distance + costs.delete,
        matches: rest.matches,
      });
    }
    if (j < b.length) {
      const rest = best(i, j + 1);
      candidates.push({
        distance: rest.distance + costs.insert,
        matches: rest.matches,
      });
    }
    const result = candidates.reduce((x, y) =>
      y.distance < x.distance ||
      (y.distance === x.distance && y.matches > x.matches)
        ? y
        : x,
    );
    memo.set(key, result);
    return result;
  };
  return best(0, 0);
}

function allStrings(alphabet: string, maxLength: number): string[] {
  let current = [""];
  const all = [""];
  for (let length = 1; length <= maxLength; length++) {
    current = current.flatMap((s) => [...alphabet].map((c) => s + c));
    all.push(...current);
  }
  return all;
}

describe("diffTokens: docs/algorithm.md の例", () => {
  it("ab と ba は、一致の多い経路のうち、右下から削除が先に当たる 挿入→一致→削除 を選ぶ", () => {
    const result = diffOk(chars("ab"), chars("ba"));
    expect(describeOps(result.ops)).toEqual(["+b", "=a", "-b"]);
    expect(result.summary).toEqual({
      distance: 2,
      counts: { match: 1, substitute: 0, delete: 1, insert: 1 },
    });
  });
});

describe("diffTokens: 距離が同じで一致数だけが違う経路", () => {
  it("削除・挿入のコストが 0 でどの経路も距離 0 なら、一致を最も多く含む経路を選ぶ", () => {
    // 文字の置換がないので、削除・挿入のどちらかのコストが正なら、距離が最小の経路は一致数も最大になる。
    // 距離が同じで一致数だけが違う経路は、両方のコストが 0 のときに出る
    const result = diffOk(chars("xab"), chars("xba"), { delete: 0, insert: 0 });
    expect(describeOps(result.ops)).toEqual(["=x", "+b", "=a", "-b"]);
    expect(result.summary.distance).toBe(0);
    expect(result.summary.counts.match).toBe(2);
  });

  it("どの入力でも、すべての経路を調べた最小の距離と最大の一致数に等しい", () => {
    const costSets: Costs[] = [
      DEFAULT_COSTS,
      { delete: 2, insert: 3 },
      { delete: 3, insert: 1 },
      { delete: 0, insert: 1 },
      { delete: 0, insert: 0 },
    ];
    const strings = allStrings("ab", 4);
    for (const costs of costSets) {
      for (const a of strings) {
        for (const b of strings) {
          const result = diffOk(chars(a), chars(b), costs);
          const expected = bruteForce(chars(a), chars(b), costs);
          const label = `${a} → ${b} ${JSON.stringify(costs)}`;
          expect(result.summary.distance, label).toBe(expected.distance);
          expect(result.summary.counts.match, label).toBe(expected.matches);
        }
      }
    }
  });
});

describe("diffTokens: 同点のときの選び方", () => {
  it("等しくない文字は置換にせず、削除と挿入にする。同点なら右下からたどって削除を先に選ぶ", () => {
    const result = diffOk(["a"], ["b"]);
    // 右下から 削除 a → 挿入 b の順にたどるので、先頭からは 挿入 → 削除 の並びになる
    expect(describeOps(result.ops)).toEqual(["+b", "-a"]);
    expect(result.summary.counts.substitute).toBe(0);
  });
});

describe("diffTokens: 出力", () => {
  it("操作の列から A と B を組み立て直せ、位置も正しい", () => {
    const a = chars("kitten sitting");
    const b = chars("sitting kitten");
    const result = diffOk(a, b);
    const aIndexes: number[] = [];
    const bIndexes: number[] = [];
    for (const op of result.ops) {
      if (op.kind !== "insert") {
        expect(a[op.aIndex]).toBe(op.a);
        aIndexes.push(op.aIndex);
      }
      if (op.kind !== "delete") {
        expect(b[op.bIndex]).toBe(op.b);
        bIndexes.push(op.bIndex);
      }
    }
    expect(aIndexes).toEqual(a.map((_, i) => i));
    expect(bIndexes).toEqual(b.map((_, i) => i));
  });

  it("集計の距離は、操作のコストの合計に等しい", () => {
    const costs: Costs = { delete: 3, insert: 1 };
    const result = diffOk(chars("abcde"), chars("axcyz"), costs);
    const { counts } = result.summary;
    expect(result.summary.distance).toBe(
      counts.delete * costs.delete + counts.insert * costs.insert,
    );
  });

  it("同じ列はすべて一致で、距離 0", () => {
    const result = diffOk(chars("abc"), chars("abc"));
    expect(describeOps(result.ops)).toEqual(["=a", "=b", "=c"]);
    expect(result.summary.distance).toBe(0);
  });

  it("片方が空なら、すべて削除かすべて挿入", () => {
    expect(describeOps(diffOk(chars("ab"), []).ops)).toEqual(["-a", "-b"]);
    expect(describeOps(diffOk([], chars("ab")).ops)).toEqual(["+a", "+b"]);
    expect(diffOk([], []).ops).toEqual([]);
  });
});

describe("diffTokens: 大きさの上限とコストの検証", () => {
  it(`表のセル数が ${MAX_CHAR_TABLE_CELLS} までなら計算する`, () => {
    // (1999 + 1) × (1999 + 1) = 4,000,000
    const a = Array.from({ length: 1999 }, () => "x");
    expect(diffTokens(a, a).ok).toBe(true);
  });

  it(`表のセル数が ${MAX_CHAR_TABLE_CELLS} を超えると計算しない`, () => {
    const a = Array.from({ length: 2000 }, () => "x");
    expect(diffTokens(a, a)).toEqual({
      ok: false,
      reason: "charTable",
      cellCount: 2001 * 2001,
      limit: MAX_CHAR_TABLE_CELLS,
    });
  });

  it("コストが負の数や整数でないときは例外を投げる", () => {
    expect(() => diffTokens(["a"], ["b"], { delete: -1, insert: 1 })).toThrow(
      RangeError,
    );
    expect(() => diffTokens(["a"], ["b"], { delete: 0.5, insert: 1 })).toThrow(
      RangeError,
    );
  });
});
