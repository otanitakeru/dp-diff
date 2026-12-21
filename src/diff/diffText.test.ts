import { describe, expect, it } from "vitest";
import {
  type Costs,
  DEFAULT_COSTS,
  type DiffOp,
  MAX_CHAR_TABLE_CELLS,
  diffTokens,
} from "./diff";
import {
  MAX_LINE_TABLE_CELLS,
  MIN_LINE_SIMILARITY,
  diffText,
} from "./diffText";

function describeOps(ops: readonly DiffOp[]): string {
  return ops
    .map((op) => {
      switch (op.kind) {
        case "match":
          return `=${op.a}`;
        case "substitute":
          return `${op.a}>${op.b}`;
        case "delete":
          return `-${op.a}`;
        case "insert":
          return `+${op.b}`;
      }
    })
    .join(" ");
}

function diffOk(a: string, b: string, costs?: Costs) {
  const result = diffText(a, b, costs);
  if (!result.ok) throw new Error("計算されなかった");
  return result;
}

/** 結果の文字の一致数。一致した行の文字数と、置換になった行の中の一致の数の合計 */
function charMatches(result: ReturnType<typeof diffOk>): number {
  return result.ops.reduce((sum, op, opIndex) => {
    if (op.kind === "match") return sum + Array.from(op.a).length;
    if (op.kind === "substitute") {
      return (
        sum +
        result.inner.get(opIndex)!.filter((inner) => inner.kind === "match")
          .length
      );
    }
    return sum;
  }, 0);
}

/** 行どうしのすべての経路を調べて、最小の距離とその距離での最大の一致数を求める（小さな入力の検算用） */
function bruteForce(
  a: string[],
  b: string[],
  costs: Costs,
): { distance: number; matches: number } {
  const pair = (x: string, y: string) => {
    const result = diffTokens(Array.from(x), Array.from(y), costs);
    if (!result.ok) throw new Error("計算されなかった");
    return {
      distance: result.summary.distance,
      matches: result.summary.counts.match,
    };
  };
  const best = (
    i: number,
    j: number,
  ): { distance: number; matches: number } => {
    if (i === a.length && j === b.length) return { distance: 0, matches: 0 };
    const candidates: { distance: number; matches: number }[] = [];
    if (i < a.length && j < b.length) {
      const step = pair(a[i]!, b[j]!);
      // 等しくない2行は、似かた（2 × 一致数 ÷ 文字数の和）が 0.5 以上のときだけ置換にできる
      const length = Array.from(a[i]!).length + Array.from(b[j]!).length;
      if (a[i] === b[j] || 2 * step.matches >= 0.5 * length) {
        const rest = best(i + 1, j + 1);
        candidates.push({
          distance: rest.distance + step.distance,
          matches: rest.matches + step.matches,
        });
      }
    }
    if (i < a.length) {
      const rest = best(i + 1, j);
      candidates.push({
        distance: rest.distance + Array.from(a[i]!).length * costs.delete,
        matches: rest.matches,
      });
    }
    if (j < b.length) {
      const rest = best(i, j + 1);
      candidates.push({
        distance: rest.distance + Array.from(b[j]!).length * costs.insert,
        matches: rest.matches,
      });
    }
    return candidates.reduce((x, y) =>
      y.distance < x.distance ||
      (y.distance === x.distance && y.matches > x.matches)
        ? y
        : x,
    );
  };
  return best(0, 0);
}

function allLineLists(lines: readonly string[], maxCount: number): string[][] {
  let current: string[][] = [[]];
  const all: string[][] = [[]];
  for (let count = 1; count <= maxCount; count++) {
    current = current.flatMap((list) => lines.map((line) => [...list, line]));
    all.push(...current);
  }
  return all;
}

describe("diffText: docs/algorithm.md の行どうしの例", () => {
  it("似ている行どうしを置換で対にし、似ていない行を削除する", () => {
    const result = diffOk("明日は雨です。\n消える文です。", "明日は雪です。");
    expect(describeOps(result.ops)).toBe(
      "明日は雨です。>明日は雪です。 -消える文です。",
    );
    expect(result.summary).toEqual({
      distance: 9,
      counts: { match: 0, substitute: 1, delete: 1, insert: 0 },
    });
  });
});

describe("diffText: docs/algorithm.md の似ていない行どうしの例", () => {
  it("置換のほうが距離が小さくても（8）、似ていない行どうしは削除と挿入（12）にする", () => {
    const result = diffOk("消える文です。", "新しい文。");
    expect(describeOps(result.ops)).toBe("+新しい文。 -消える文です。");
    expect(result.summary.distance).toBe(12);
  });
});

describe("diffText: 置換を選べる似かた", () => {
  it(`似かたがちょうど ${MIN_LINE_SIMILARITY} なら置換で対にする`, () => {
    // ab と ac: 一致 1、2 × 1 ÷ 4 = 0.5
    expect(describeOps(diffOk("ab", "ac").ops)).toBe("ab>ac");
  });

  it(`似かたが ${MIN_LINE_SIMILARITY} 未満なら削除と挿入に分ける`, () => {
    // abc と axy: 一致 1、2 × 1 ÷ 6 ≒ 0.33。置換なら距離 4 だが、選べないので 6
    const result = diffOk("abc", "axy");
    expect(describeOps(result.ops)).toBe("+axy -abc");
    expect(result.summary.distance).toBe(6);
  });

  it("空の行と空でない行は置換にしない", () => {
    // 削除と挿入の順は、右下からたどって削除を先に選ぶ決まりで決まる
    expect(describeOps(diffOk("\nx", "a\nx").ops)).toBe("+a - =x");
  });
});

describe("diffText: 行のコスト", () => {
  it("置換になった行の中を文字で比べ、その距離を行の置換のコストにする", () => {
    const result = diffOk("abc\nkitten\nxyz", "abc\nsitting\nxyz");
    expect(describeOps(result.ops)).toBe("=abc kitten>sitting =xyz");
    expect([...result.inner.keys()]).toEqual([1]);
    // 行の中に置換はなく、変わった文字は削除と挿入になる
    expect(describeOps(result.inner.get(1)!)).toBe(
      "+s -k =i =t =t +i -e =n +g",
    );
    expect(result.summary.distance).toBe(5);
  });

  it("行の削除・挿入のコストは、行の文字数 × 文字の削除・挿入のコスト", () => {
    const costs: Costs = { delete: 2, insert: 3 };
    expect(diffOk("abc", "", costs).summary.distance).toBe(6);
    expect(diffOk("", "ab", costs).summary.distance).toBe(6);
  });

  it("集計の数は行どうしの操作の数", () => {
    const result = diffOk("a\nbx\nc", "a\nby\nc\nd");
    expect(result.summary.counts).toEqual({
      match: 2,
      substitute: 1,
      delete: 0,
      insert: 1,
    });
  });

  it("末尾の改行の有無だけが違うと、空の行1つの挿入・削除になる", () => {
    expect(describeOps(diffOk("a", "a\n").ops)).toBe("=a +");
    expect(describeOps(diffOk("a\n", "a").ops)).toBe("=a -");
    expect(describeOps(diffOk("a\n", "a\r\n").ops)).toBe("=a =");
  });

  it("空のテキストは空の行1つなので、相手の空の行と一致にする", () => {
    expect(diffOk("", "\n").summary.counts).toEqual({
      match: 1,
      substitute: 0,
      delete: 0,
      insert: 1,
    });
  });

  it("どちらも空なら、空の行どうしの一致1つになる", () => {
    const result = diffOk("", "");
    expect(describeOps(result.ops)).toBe("=");
    expect(result.summary).toEqual({
      distance: 0,
      counts: { match: 1, substitute: 0, delete: 0, insert: 0 },
    });
  });
});

describe("diffText: 距離が同じで一致数だけが違う経路", () => {
  it("どの入力でも、行どうしのすべての経路を調べた最小の距離と最大の一致数に等しい", () => {
    const costSets: Costs[] = [
      DEFAULT_COSTS,
      { delete: 2, insert: 3 },
      // 削除・挿入のどちらかのコストが正なら、距離が最小の経路は一致数も最大になる。
      // 距離が同じで一致数だけが違う経路は、両方のコストが 0 のときに出る
      { delete: 0, insert: 1 },
      { delete: 0, insert: 0 },
    ];
    // cd は、ほかの空でない行と似かたが 0.5 未満になる組を作るために入れる
    const lists = allLineLists(["", "a", "ab", "ba", "cd"], 3);
    for (const costs of costSets) {
      for (const a of lists) {
        for (const b of lists) {
          const result = diffOk(a.join("\n"), b.join("\n"), costs);
          const expected = bruteForce(textLines(a), textLines(b), costs);
          const label = `${JSON.stringify(a)} → ${JSON.stringify(b)} ${JSON.stringify(costs)}`;
          expect(result.summary.distance, label).toBe(expected.distance);
          expect(charMatches(result), label).toBe(expected.matches);
        }
      }
    }
  });

  it("同点なら、右下からたどって削除を挿入より先に選ぶ", () => {
    // 「削除 a → 一致 x → 挿入 a」と「挿入 x → 一致 a → 削除 x」は、どちらも距離 2・一致 1
    const result = diffOk("a\nx", "x\na");
    expect(describeOps(result.ops)).toBe("+x =a -x");
  });
});

describe("diffText: 大きさの上限", () => {
  it(`いちばん長い行どうしの文字の表が ${MAX_CHAR_TABLE_CELLS} セルまでなら計算する`, () => {
    // (1999 + 1) × (1999 + 1) = 4,000,000
    expect(diffText(lines(1, 1999, "x"), lines(1, 1999, "y")).ok).toBe(true);
  });

  it(`いちばん長い行どうしの文字の表が ${MAX_CHAR_TABLE_CELLS} セルを超えると計算しない`, () => {
    // 短い行が多くあっても、いちばん長い行どうしで数える
    const a = `${lines(3, 5, "a")}\n${"x".repeat(2000)}`;
    expect(diffText(a, lines(1, 1999, "y"))).toEqual({
      ok: false,
      reason: "charTable",
      cellCount: 2001 * 2000,
      limit: MAX_CHAR_TABLE_CELLS,
    });
  });

  // 上限ちょうどの大きさの表を実際に作るので、手元でも2秒近くかかる。遅い環境で既定の5秒を超えないよう、時間を長く取る
  it(
    `行どうしの表が ${MAX_LINE_TABLE_CELLS} セルまでなら計算する`,
    { timeout: 30_000 },
    () => {
      // (5999 + 1) × (5999 + 1) = 36,000,000。等しい行どうしなので、文字の表は作らない
      expect(diffText(lines(5999, 1, "x"), lines(5999, 1, "x")).ok).toBe(true);
    },
  );

  it(`行どうしの表が ${MAX_LINE_TABLE_CELLS} セルを超えると計算しない`, () => {
    expect(diffText(lines(6000, 1, "x"), lines(5999, 1, "x"))).toEqual({
      ok: false,
      reason: "lineTable",
      cellCount: 6001 * 6000,
      limit: MAX_LINE_TABLE_CELLS,
    });
  });

  it("末尾の改行のあとの空の行も、行どうしの表の行数に入る", () => {
    // 5999 行に末尾の改行を付けると 6000 行になり、上の例と同じ大きさになる
    expect(diffText(lines(5999, 1, "x") + "\n", lines(5999, 1, "x"))).toEqual({
      ok: false,
      reason: "lineTable",
      cellCount: 6001 * 6000,
      limit: MAX_LINE_TABLE_CELLS,
    });
  });

  it("組ごとの文字の表のセル数の合計には上限を設けない", () => {
    // (1999 + 1) × 1000 行 と (1999 + 1) × 1 行 で、合計 2,000,000,000 セル。
    // どの表も上限以内なので計算する（等しい行どうしなので、文字の表は作らず、すぐ終わる）
    expect(diffText(lines(1000, 1999, "x"), lines(1, 1999, "x")).ok).toBe(true);
  });

  it("両方の上限を超えたときは、1組の文字の表の上限を伝える", () => {
    const a = `${lines(6000, 1, "a")}\n${"x".repeat(2000)}`;
    const b = `${lines(5998, 1, "b")}\n${"y".repeat(1999)}`;
    expect(diffText(a, b)).toMatchObject({ reason: "charTable" });
  });
});

describe("diffText: 進み具合", () => {
  it("行の組を比べるたびに、比べ終えたセル数と合計を渡す", () => {
    const calls: [number, number][] = [];
    diffText("ab\nc", "a\nxyz", DEFAULT_COSTS, (done, total) =>
      calls.push([done, total]),
    );
    // A の (行の文字数 + 1) は 3・2、B は 2・4 で、合計は (3 + 2) × (2 + 4) = 30。
    // 組の順は A の行ごとに B の行を回る: 3×2, 3×4, 2×2, 2×4
    expect(calls).toEqual([
      [6, 30],
      [18, 30],
      [22, 30],
      [30, 30],
    ]);
  });

  it("文字の表を作らない等しい行の組も、比べ終えたセル数に数える", () => {
    const calls: [number, number][] = [];
    diffText("ab\nc", "ab\nxyz", DEFAULT_COSTS, (done, total) =>
      calls.push([done, total]),
    );
    // 1つ目の組（ab と ab）は等しい。A の (行の文字数 + 1) は 3・2、B は 3・4 で、合計は 5 × 7 = 35
    expect(calls).toEqual([
      [9, 35],
      [21, 35],
      [27, 35],
      [35, 35],
    ]);
  });

  it("上限を超えて計算しないときは、進み具合を渡さない", () => {
    const calls: number[] = [];
    diffText("x".repeat(2000), "y".repeat(1999), DEFAULT_COSTS, (done) =>
      calls.push(done),
    );
    expect(calls).toEqual([]);
  });
});

function lines(count: number, length: number, char: string): string {
  return Array.from({ length: count }, () => char.repeat(length)).join("\n");
}

/** 行の列を join("\n") したテキストの行。0 行の列は空のテキストになり、空の行1つと数える */
function textLines(list: string[]): string[] {
  return list.length === 0 ? [""] : list;
}
