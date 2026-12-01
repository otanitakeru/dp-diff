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
  return describeRows(buildRows(result.ops, result.inner));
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

  it("似ている行どうしを同じ行に並べ、似ていない行を片側だけに置く", () => {
    expect(rows("明日は雨です。\n消える文です。", "明日は雪です。")).toEqual([
      ["1*: 明日は[~雨]です。", "1*: 明日は[~雪]です。"],
      ["2*: [-消える文です。]", "（なし）"],
    ]);
  });

  it("どちらも空なら行はない", () => {
    expect(rows("", "")).toEqual([]);
  });
});
