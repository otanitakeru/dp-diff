import { describe, expect, it } from "vitest";
import { type DiffOp, diffTokens } from "./diff";
import { diffText } from "./diffText";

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

function lines(count: number, length: number, char: string): string {
  return Array.from({ length: count }, () => char.repeat(length)).join("\n");
}

describe("diffText: 文字", () => {
  it("文字に分けて比べ、行の中の比較は持たない", () => {
    const result = diffText("ab", "ba", "char");
    expect(result).toEqual({
      ...diffTokens(["a", "b"], ["b", "a"]),
      lineDetails: null,
    });
  });
});

describe("diffText: 行", () => {
  it("置換になった行の組の中を、文字単位で比べる", () => {
    const result = diffText("abc\nkitten\nxyz", "abc\nsitting\nxyz", "line");
    if (!result.ok) throw new Error("計算されなかった");
    expect(describeOps(result.ops)).toBe("=abc kitten>sitting =xyz");
    expect(result.lineDetails?.status).toBe("compared");
    if (result.lineDetails?.status !== "compared") return;
    expect([...result.lineDetails.byOpIndex.keys()]).toEqual([1]);
    expect(describeOps(result.lineDetails.byOpIndex.get(1)!)).toBe(
      "k>s =i =t =t e>i =n +g",
    );
  });

  it("行の中の比較は、行どうしの距離と集計を変えない", () => {
    const result = diffText("abc\nkitten\nxyz", "abc\nsitting\nxyz", "line");
    if (!result.ok) throw new Error("計算されなかった");
    expect(result.summary).toEqual({
      distance: 1,
      counts: { match: 2, substitute: 1, delete: 0, insert: 0 },
    });
  });

  it("置換のない行の差分では、比べる組がない", () => {
    const result = diffText("a\nb", "a\nb\nc", "line");
    if (!result.ok) throw new Error("計算されなかった");
    expect(result.lineDetails).toEqual({
      status: "compared",
      byOpIndex: new Map(),
    });
  });

  it("行の中の表のセル数の合計が上限までなら、すべての組を比べる", () => {
    // 1組 (1000 + 1) × (1000 + 1) = 1,002,001 セル。3組で 3,006,003
    const result = diffText(lines(3, 1000, "x"), lines(3, 1000, "y"), "line");
    if (!result.ok) throw new Error("計算されなかった");
    expect(result.lineDetails?.status).toBe("compared");
  });

  it("行の中の表のセル数の合計が上限を超えると、どの組も比べず、行どうしの差分だけを出す", () => {
    // 4組で 4,008,004 セル。1組ずつなら上限に収まる
    const result = diffText(lines(4, 1000, "x"), lines(4, 1000, "y"), "line");
    if (!result.ok) throw new Error("計算されなかった");
    expect(result.lineDetails).toEqual({
      status: "tooLarge",
      cellCount: 4 * 1001 * 1001,
    });
    expect(result.summary.counts.substitute).toBe(4);
  });

  it("行どうしの表が上限を超えると、計算しない", () => {
    const text = lines(2000, 1, "x");
    expect(diffText(text, text, "line")).toEqual({
      ok: false,
      reason: "tooLarge",
      cellCount: 2001 * 2001,
    });
  });
});
