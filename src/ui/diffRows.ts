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

/** 文字単位で改行が一致・不一致になった所を、目に見える記号で示す */
const NEWLINE_MARK = "↵";

/**
 * 文字単位の差分を、左右2列の行に分ける。
 * 一致した改行で A と B の行をそろえ、その間で行数が違うときは、足りない側を空けて並べる
 */
export function rowsFromCharOps(ops: readonly DiffOp[]): Row[] {
  const rows: Row[] = [];
  const numbers = { a: 1, b: 1 };
  let aLines: Segment[][] = [[]];
  let bLines: Segment[][] = [[]];

  const flush = () => {
    for (let i = 0; i < Math.max(aLines.length, bLines.length); i++) {
      const a = aLines[i];
      const b = bLines[i];
      rows.push({
        a: a ? toSide(numbers.a++, a) : null,
        b: b ? toSide(numbers.b++, b) : null,
      });
    }
    aLines = [[]];
    bLines = [[]];
  };

  /** 片側に1文字足す。一致しなかった改行は記号を付けて、その側だけ次の行に移る */
  const add = (lines: Segment[][], kind: SegmentKind, char: string) => {
    if (char === "\n") {
      appendSegment(lines[lines.length - 1]!, { kind, text: NEWLINE_MARK });
      lines.push([]);
    } else {
      appendSegment(lines[lines.length - 1]!, { kind, text: char });
    }
  };

  for (const op of ops) {
    switch (op.kind) {
      case "match":
        if (op.a === "\n") flush();
        else {
          add(aLines, "match", op.a);
          add(bLines, "match", op.b);
        }
        break;
      case "delete":
        add(aLines, "delete", op.a);
        break;
      case "insert":
        add(bLines, "insert", op.b);
        break;
      case "substitute":
        add(aLines, "substitute-a", op.a);
        add(bLines, "substitute-b", op.b);
        break;
    }
  }
  // 末尾の改行のあとの空の行は出さない（行単位のトークンの決まりと同じ見え方にするため）
  if (aLines[aLines.length - 1]!.length === 0) aLines.pop();
  if (bLines[bLines.length - 1]!.length === 0) bLines.pop();
  flush();
  return rows;
}

/** 行単位の差分を、左右2列の行に分ける。置換になった行は、比べてあれば行の中も区切る */
export function rowsFromLineOps(
  ops: readonly DiffOp[],
  details: LineDetails,
): Row[] {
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
        return {
          a: toSide(
            numbers.a++,
            inner
              ? sideSegments(inner, "a")
              : [{ kind: "substitute-a", text: op.a }],
          ),
          b: toSide(
            numbers.b++,
            inner
              ? sideSegments(inner, "b")
              : [{ kind: "substitute-b", text: op.b }],
          ),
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
