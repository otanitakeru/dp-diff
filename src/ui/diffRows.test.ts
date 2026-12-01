import { describe, expect, it } from "vitest";
import { diffText } from "../diff/diffText";
import {
  type Row,
  type RowSide,
  type SegmentKind,
  rowsFromCharOps,
  rowsFromLineOps,
} from "./diffRows";

const MARKS: Record<SegmentKind, string> = {
  match: "",
  delete: "-",
  insert: "+",
  "substitute-a": "~",
  "substitute-b": "~",
};

/** 片側の1行を「行番号: 区切り」の短い表記にする。一致以外の区切りは [記号 文字] で囲む */
function describeSide(side: RowSide | null): string {
  if (!side) return "（なし）";
  const text = side.segments
    .map(({ kind, text }) =>
      kind === "match" ? text : `[${MARKS[kind]}${text}]`,
    )
    .join("");
  return `${side.lineNumber}${side.changed ? "*" : ""}: ${text}`;
}

function describeRows(rows: readonly Row[]): string[][] {
  return rows.map((row) => [describeSide(row.a), describeSide(row.b)]);
}

function charRows(a: string, b: string): string[][] {
  const result = diffText(a, b, "char");
  if (!result.ok) throw new Error("計算されなかった");
  return describeRows(rowsFromCharOps(result.ops));
}

function lineRows(a: string, b: string): string[][] {
  const result = diffText(a, b, "line");
  if (!result.ok || !result.lineDetails) throw new Error("計算されなかった");
  return describeRows(rowsFromLineOps(result.ops, result.lineDetails));
}

describe("rowsFromCharOps", () => {
  it("一致した改行で A と B の行をそろえ、変わった文字だけを区切る", () => {
    expect(charRows("same\nkitten\nend", "same\nsitting\nend")).toEqual([
      ["1: same", "1: same"],
      ["2*: [~k]itt[~e]n", "2*: [~s]itt[~i]n[+g]"],
      ["3: end", "3: end"],
    ]);
  });

  it("片側だけの改行は記号で示し、その側だけ次の行に移る。足りない側は空ける", () => {
    expect(charRows("ab\ncd", "abcd\nef")).toEqual([
      ["1*: ab[-↵]", "1*: abcd[+↵]"],
      ["2: cd", "2*: [+ef]"],
    ]);
    expect(charRows("a\nb\nc", "a\nc")).toEqual([
      ["1*: a[-↵]", "1: a"],
      ["2*: [-b]", "（なし）"],
      ["3: c", "2: c"],
    ]);
  });

  it("末尾の改行のあとの空の行は出さない", () => {
    expect(charRows("a\n", "a\n")).toEqual([["1: a", "1: a"]]);
    expect(charRows("a\n", "a")).toEqual([["1*: a[-↵]", "1: a"]]);
  });

  it("どちらも空なら行はない", () => {
    expect(charRows("", "")).toEqual([]);
  });
});

describe("rowsFromLineOps", () => {
  it("一致・削除・挿入の行を、それぞれ左右・左だけ・右だけに置く", () => {
    expect(lineRows("a\nb", "a\nc\nb\nd")).toEqual([
      ["1: a", "1: a"],
      ["（なし）", "2*: [+c]"],
      ["2: b", "3: b"],
      ["（なし）", "4*: [+d]"],
    ]);
    expect(lineRows("a\nb", "a")).toEqual([
      ["1: a", "1: a"],
      ["2*: [-b]", "（なし）"],
    ]);
  });

  it("置換になった行は同じ行に並べ、行の中の変わった文字だけを区切る", () => {
    expect(lineRows("x\nkitten", "x\nsitting")).toEqual([
      ["1: x", "1: x"],
      ["2*: [~k]itt[~e]n", "2*: [~s]itt[~i]n[+g]"],
    ]);
  });

  it("行の中を比べなかったときは、置換になった行の全体を区切る", () => {
    const result = diffText("kitten", "sitting", "line");
    if (!result.ok) throw new Error("計算されなかった");
    const rows = rowsFromLineOps(result.ops, {
      status: "tooLarge",
      cellCount: 0,
    });
    expect(describeRows(rows)).toEqual([["1*: [~kitten]", "1*: [~sitting]"]]);
  });
});
