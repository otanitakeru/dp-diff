import type { Row, RowSide, SegmentKind } from "./diffRows";

/**
 * 区切りの種類ごとの要素。見た目はどちらも同じ差分の色にし、どちら側の差分かは左右の列で示す。
 * del と ins にするのは、消えた文字・入った文字であることを、見た目だけでなく要素の意味としても持たせるため
 */
const SEGMENT_TAGS: Record<SegmentKind, "del" | "ins" | null> = {
  match: null,
  delete: "del",
  insert: "ins",
};

/**
 * 差分を、左に比較元（A）・右に比較先（B）を並べた表にする。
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
  // 行番号の列は、いちばん大きい行番号が収まるだけの幅にする。広く取ると、本文が字下げされたように見えるため
  // 行が多いと引数の数に上限のある Math.max(...) は使えないので、reduce で求める
  const maxLineNumber = rows.reduce(
    (max, { a, b }) => Math.max(max, a?.lineNumber ?? 0, b?.lineNumber ?? 0),
    0,
  );
  table.style.setProperty(
    "--diff-number-digits",
    String(String(maxLineNumber).length),
  );

  // 見出しの行は2列をまとめたセルなので、列幅はセルではなく colgroup で決める（固定レイアウトは最初の行で幅を決めるため）
  const columns = document.createElement("colgroup");
  for (let i = 0; i < 2; i++) {
    for (const className of ["diff-col-number", "diff-col-text"]) {
      const col = document.createElement("col");
      col.className = className;
      columns.append(col);
    }
  }
  table.append(columns);

  // 広い画面では左右の位置で分かるので見出しを見せず、読み上げにだけ伝える。見せるのは狭い画面だけ（style.css）
  const head = table.createTHead().insertRow();
  for (const label of ["比較元", "比較先"]) {
    const cell = document.createElement("th");
    cell.colSpan = 2;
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
  const text = tr.insertCell();
  number.className = `diff-number diff-side-${which}`;
  text.className = "diff-text";
  if (!side) return;

  number.textContent = String(side.lineNumber);
  for (const { kind, text: segmentText } of side.segments) {
    const tag = SEGMENT_TAGS[kind];
    if (tag === null) {
      text.append(segmentText);
      continue;
    }
    const element = document.createElement(tag);
    element.className = "diff-mark";
    element.textContent = segmentText;
    text.append(element);
  }
}
