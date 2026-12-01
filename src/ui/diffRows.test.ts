import { describe, expect, it } from "vitest";
import { diffText } from "../diff/diffText";
import {
  type Row,
  type RowSide,
  type SegmentKind,
  buildRows,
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

function rows(a: string, b: string): string[][] {
  const result = diffText(a, b);
  if (!result.ok) throw new Error("計算されなかった");
  return describeRows(buildRows(result.ops, result.lineDetails));
}

describe("buildRows", () => {
  it("一致・削除・挿入の行を、それぞれ左右・左だけ・右だけに置く", () => {
    expect(rows("a\nb", "a\nc\nb\nd")).toEqual([
      ["1: a", "1: a"],
      ["（なし）", "2*: [+c]"],
      ["2: b", "3: b"],
      ["（なし）", "4*: [+d]"],
    ]);
    expect(rows("a\nb", "a")).toEqual([
      ["1: a", "1: a"],
      ["2*: [-b]", "（なし）"],
    ]);
  });

  it("置換になった行は同じ行に並べ、行の中の変わった文字だけを区切る", () => {
    expect(rows("x\nkitten", "x\nsitting")).toEqual([
      ["1: x", "1: x"],
      ["2*: [~k]itt[~e]n", "2*: [~s]itt[~i]n[+g]"],
    ]);
  });

  it("片側に変わった文字がない置換の行も、両側を変わった行にする", () => {
    expect(rows("傘を持つ", "傘を必ず持つ")).toEqual([
      ["1*: 傘を持つ", "1*: 傘を[+必ず]持つ"],
    ]);
  });

  it("行の中を比べなかったときは、置換になった行の全体を区切る", () => {
    const result = diffText("kitten", "sitting");
    if (!result.ok) throw new Error("計算されなかった");
    const built = buildRows(result.ops, { status: "tooLarge", cellCount: 0 });
    expect(describeRows(built)).toEqual([["1*: [~kitten]", "1*: [~sitting]"]]);
  });

  it("どちらも空なら行はない", () => {
    expect(rows("", "")).toEqual([]);
  });
});
