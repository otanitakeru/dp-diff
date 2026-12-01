import type { DiffOp } from "../diff/diff";
import type { TokenUnit } from "../diff/tokenize";

/** 表示上の区切り。置換は、A 側と B 側を並べて2つで表す */
type SegmentKind =
  "match" | "delete" | "insert" | "substitute-a" | "substitute-b";

const CLASS_NAMES: Record<SegmentKind, string | null> = {
  match: null,
  delete: "op-delete",
  insert: "op-insert",
  "substitute-a": "op-substitute-a",
  "substitute-b": "op-substitute-b",
};

/** 行単位で、色に頼らずに操作を見分けるための行頭の記号 */
const LINE_MARKERS: Record<SegmentKind, string> = {
  match: " ",
  delete: "-",
  insert: "+",
  "substitute-a": "~",
  "substitute-b": "~",
};

interface Segment {
  kind: SegmentKind;
  text: string;
}

function toSegments(ops: readonly DiffOp[]): Segment[] {
  return ops.flatMap((op): Segment[] => {
    switch (op.kind) {
      case "match":
        return [{ kind: "match", text: op.a }];
      case "delete":
        return [{ kind: "delete", text: op.a }];
      case "insert":
        return [{ kind: "insert", text: op.b }];
      case "substitute":
        return [
          { kind: "substitute-a", text: op.a },
          { kind: "substitute-b", text: op.b },
        ];
    }
  });
}

/** 差分の操作の列を、単位に合った形の DOM にする。入力は textContent で入れ、HTML として解釈しない */
export function renderDiff(
  ops: readonly DiffOp[],
  unit: TokenUnit,
): DocumentFragment {
  const segments = toSegments(ops);
  return unit === "char" ? renderChars(segments) : renderLines(segments);
}

function renderChars(segments: readonly Segment[]): DocumentFragment {
  // 同じ種類が続く文字は1つの要素にまとめる。1文字ずつ要素にすると、読み上げや選択が細切れになるため
  const merged: Segment[] = [];
  for (const segment of segments) {
    const last = merged[merged.length - 1];
    if (last && last.kind === segment.kind) last.text += segment.text;
    else merged.push({ ...segment });
  }

  const fragment = document.createDocumentFragment();
  for (const { kind, text } of merged) {
    const className = CLASS_NAMES[kind];
    if (className === null) {
      fragment.append(text);
      continue;
    }
    const span = document.createElement("span");
    span.className = className;
    // 色を付けた改行は見えないので記号で示す。表示の行は B に合わせ、A だけにある改行では折り返さない
    const inB = kind === "insert" || kind === "substitute-b";
    span.textContent = text.replaceAll("\n", inB ? "↵\n" : "↵");
    fragment.append(span);
  }
  return fragment;
}

function renderLines(segments: readonly Segment[]): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const { kind, text } of segments) {
    const row = document.createElement("div");
    row.className = "line";

    const marker = document.createElement("span");
    marker.className = "line-marker";
    marker.textContent = LINE_MARKERS[kind];

    const content = document.createElement("span");
    content.className = "line-text";
    const className = CLASS_NAMES[kind];
    if (className !== null) content.classList.add(className);
    content.textContent = text;

    row.append(marker, content);
    fragment.append(row);
  }
  return fragment;
}
