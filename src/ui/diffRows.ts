import type { DiffOp } from "../diff/diff";
import type { LineDetails } from "../diff/diffText";

/** 表示上の区切りの種類。置換は、A 側と B 側で別の種類にする */
export type SegmentKind =
  "match" | "delete" | "insert" | "substitute-a" | "substitute-b";

export interface Segment {
  kind: SegmentKind;
  text: string;
}

/** 左右2列の表示の、片側の1行。lineNumber は A・B それぞれでの行番号（1 始まり） */
export interface RowSide {
  lineNumber: number;
  segments: Segment[];
  changed: boolean;
}

/** 左右2列の表示の1行。片側に対応する行がないときは null */
export interface Row {
  a: RowSide | null;
  b: RowSide | null;
}

/**
 * 行どうしの差分を、左右2列の行に分ける。一致は左右、削除は左だけ、挿入は右だけ、置換は同じ行に置く。
 * 削除と挿入を同じ行に詰めないのは、DP が対応づけていない行どうしを対応しているように見せないため。
 * 置換になった行は、行の中を比べてあれば、変わった文字だけを区切る
 */
export function buildRows(ops: readonly DiffOp[], details: LineDetails): Row[] {
  const numbers = { a: 1, b: 1 };
  return ops.map((op, opIndex): Row => {
    switch (op.kind) {
      case "match":
        return {
          a: toSide(numbers.a++, [{ kind: "match", text: op.a }]),
          b: toSide(numbers.b++, [{ kind: "match", text: op.b }]),
        };
      case "delete":
        return {
          a: toSide(numbers.a++, [{ kind: "delete", text: op.a }]),
          b: null,
        };
      case "insert":
        return {
          a: null,
          b: toSide(numbers.b++, [{ kind: "insert", text: op.b }]),
        };
      case "substitute": {
        const inner =
          details.status === "compared"
            ? details.byOpIndex.get(opIndex)
            : undefined;
        // 片側に変わった文字がなくても（文字を足しただけなど）、行としては書き換わったので両側を変わった行にする
        return {
          a: {
            lineNumber: numbers.a++,
            segments: inner
              ? sideSegments(inner, "a")
              : [{ kind: "substitute-a", text: op.a }],
            changed: true,
          },
          b: {
            lineNumber: numbers.b++,
            segments: inner
              ? sideSegments(inner, "b")
              : [{ kind: "substitute-b", text: op.b }],
            changed: true,
          },
        };
      }
    }
  });
}

/** 行の中の操作の列から、片側にある区切りだけを取り出す */
function sideSegments(ops: readonly DiffOp[], side: "a" | "b"): Segment[] {
  const segments: Segment[] = [];
  for (const op of ops) {
    switch (op.kind) {
      case "match":
        appendSegment(segments, { kind: "match", text: op.a });
        break;
      case "delete":
        if (side === "a")
          appendSegment(segments, { kind: "delete", text: op.a });
        break;
      case "insert":
        if (side === "b")
          appendSegment(segments, { kind: "insert", text: op.b });
        break;
      case "substitute":
        appendSegment(
          segments,
          side === "a"
            ? { kind: "substitute-a", text: op.a }
            : { kind: "substitute-b", text: op.b },
        );
        break;
    }
  }
  return segments;
}

/** 同じ種類が続く区切りは1つにまとめる。1文字ずつ要素にすると、読み上げや選択が細切れになるため */
function appendSegment(segments: Segment[], segment: Segment): void {
  const last = segments[segments.length - 1];
  if (last && last.kind === segment.kind) last.text += segment.text;
  else segments.push({ ...segment });
}

function toSide(lineNumber: number, segments: Segment[]): RowSide {
  return {
    lineNumber,
    segments,
    changed: segments.some((segment) => segment.kind !== "match"),
  };
}
