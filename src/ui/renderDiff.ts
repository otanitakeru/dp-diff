import type { DiffOp } from "../diff/diff";
import type { LineDetails } from "../diff/diffText";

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

/** 操作の列を、A と B の両方を1列に並べた区切りにする */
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

/** 操作の列から、片方のテキストにある区切りだけを取り出す（置換になった行の A 側・B 側を1行ずつ出すため） */
function toSideSegments(ops: readonly DiffOp[], side: "a" | "b"): Segment[] {
  return ops.flatMap((op): Segment[] => {
    switch (op.kind) {
      case "match":
        return [{ kind: "match", text: op.a }];
      case "delete":
        return side === "a" ? [{ kind: "delete", text: op.a }] : [];
      case "insert":
        return side === "b" ? [{ kind: "insert", text: op.b }] : [];
      case "substitute":
        return side === "a"
          ? [{ kind: "substitute-a", text: op.a }]
          : [{ kind: "substitute-b", text: op.b }];
    }
  });
}

/** 文字単位の差分を、1つの流れの文章として DOM にする。入力は textContent で入れ、HTML として解釈しない */
export function renderCharDiff(ops: readonly DiffOp[]): DocumentFragment {
  return renderInline(toSegments(ops));
}

/** 行単位の差分を、1行ずつ行頭の記号を付けて DOM にする。置換になった行は、比べてあれば行の中も色分けする */
export function renderLineDiff(
  ops: readonly DiffOp[],
  details: LineDetails,
): DocumentFragment {
  const fragment = document.createDocumentFragment();
  ops.forEach((op, opIndex) => {
    const inner =
      details.status === "compared"
        ? details.byOpIndex.get(opIndex)
        : undefined;
    if (op.kind === "substitute" && inner) {
      fragment.append(
        renderLine("substitute-a", renderInline(toSideSegments(inner, "a"))),
        renderLine("substitute-b", renderInline(toSideSegments(inner, "b"))),
      );
      return;
    }
    for (const { kind, text } of toSegments([op])) {
      fragment.append(renderLine(kind, styledText(kind, text)));
    }
  });
  return fragment;
}

function renderLine(kind: SegmentKind, content: Node): HTMLElement {
  const row = document.createElement("div");
  row.className = "line";

  const marker = document.createElement("span");
  marker.className = "line-marker";
  marker.textContent = LINE_MARKERS[kind];

  const text = document.createElement("span");
  text.className = "line-text";
  text.append(content);

  row.append(marker, text);
  return row;
}

function renderInline(segments: readonly Segment[]): DocumentFragment {
  // 同じ種類が続く文字は1つの要素にまとめる。1文字ずつ要素にすると、読み上げや選択が細切れになるため
  const merged: Segment[] = [];
  for (const segment of segments) {
    const last = merged[merged.length - 1];
    if (last && last.kind === segment.kind) last.text += segment.text;
    else merged.push({ ...segment });
  }

  const fragment = document.createDocumentFragment();
  for (const { kind, text } of merged) {
    // 色を付けた改行は見えないので記号で示す。表示の行は B に合わせ、A だけにある改行では折り返さない
    const inB = kind === "insert" || kind === "substitute-b";
    fragment.append(
      styledText(
        kind,
        kind === "match" ? text : text.replaceAll("\n", inB ? "↵\n" : "↵"),
      ),
    );
  }
  return fragment;
}

function styledText(kind: SegmentKind, text: string): Node {
  const className = CLASS_NAMES[kind];
  if (className === null) return document.createTextNode(text);
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}
