import type { DiffSummary, OpKind } from "../diff/diff";
import type { Row, RowSide, SegmentKind } from "./diffRows";

const SEGMENT_CLASS_NAMES: Record<SegmentKind, string | null> = {
  match: null,
  delete: "op-delete",
  insert: "op-insert",
  "substitute-a": "op-substitute-a",
  "substitute-b": "op-substitute-b",
};

/** 集計の並びと見出し。見出しは操作の色で示し、凡例を兼ねる */
const STAT_ITEMS: { kind: OpKind; label: string; className: string | null }[] =
  [
    { kind: "match", label: "一致", className: null },
    { kind: "substitute", label: "置換", className: "op-substitute" },
    { kind: "delete", label: "削除", className: "op-delete" },
    { kind: "insert", label: "挿入", className: "op-insert" },
  ];

/** 距離と操作ごとの数を、項目ごとに分けて並べる */
export function renderStats(summary: DiffSummary): DocumentFragment {
  const fragment = document.createDocumentFragment();
  fragment.append(stat("距離", null, summary.distance));
  for (const { kind, label, className } of STAT_ITEMS) {
    fragment.append(stat(label, className, summary.counts[kind]));
  }
  return fragment;
}

function stat(
  label: string,
  className: string | null,
  value: number,
): HTMLElement {
  const item = document.createElement("div");
  item.className = "stat";
  const term = document.createElement("dt");
  const labelText = document.createElement("span");
  if (className) labelText.className = className;
  labelText.textContent = label;
  term.append(labelText);
  const description = document.createElement("dd");
  description.textContent = String(value);
  item.append(term, description);
  return item;
}

/**
 * 差分を、左に A・右に B を並べた表にする。変わった行には A 側に「-」、B 側に「+」を付ける。
 * 入力は textContent で入れ、HTML として解釈しない
 */
export function renderDiffTable(rows: readonly Row[]): HTMLElement {
  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "diff-empty";
    empty.textContent = "（どちらも空です）";
    return empty;
  }

  const table = document.createElement("table");
  table.className = "diff";

  // 見出しの行は3列をまとめたセルなので、列幅はセルではなく colgroup で決める（固定レイアウトは最初の行で幅を決めるため）
  const columns = document.createElement("colgroup");
  for (let i = 0; i < 2; i++) {
    for (const className of [
      "diff-col-number",
      "diff-col-marker",
      "diff-col-text",
    ]) {
      const col = document.createElement("col");
      col.className = className;
      columns.append(col);
    }
  }
  table.append(columns);

  const head = table.createTHead().insertRow();
  for (const label of ["A", "B"]) {
    const cell = document.createElement("th");
    cell.colSpan = 3;
    cell.scope = "colgroup";
    cell.textContent = label;
    head.append(cell);
  }

  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    appendSide(tr, row.a, "a");
    appendSide(tr, row.b, "b");
  }
  return table;
}

function appendSide(
  tr: HTMLTableRowElement,
  side: RowSide | null,
  which: "a" | "b",
): void {
  const number = tr.insertCell();
  const marker = tr.insertCell();
  const text = tr.insertCell();
  number.className = `diff-number diff-side-${which}`;
  marker.className = "diff-marker";
  text.className = "diff-text";

  if (!side) {
    for (const cell of [number, marker, text]) cell.classList.add("diff-blank");
    return;
  }
  number.textContent = String(side.lineNumber);
  if (side.changed) {
    marker.textContent = which === "a" ? "-" : "+";
    for (const cell of [number, marker, text])
      cell.classList.add(`diff-changed-${which}`);
  }
  for (const { kind, text: segmentText } of side.segments) {
    const className = SEGMENT_CLASS_NAMES[kind];
    if (className === null) {
      text.append(segmentText);
      continue;
    }
    const span = document.createElement("span");
    span.className = className;
    span.textContent = segmentText;
    text.append(span);
  }
}
