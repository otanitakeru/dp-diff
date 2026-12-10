import type { Row, RowSide, SegmentKind } from "./diffRows";

/**
 * 区切りの種類ごとの要素。見た目はどちらも同じ差分の色にし、どちら側の差分かは置き場所（左右・上下）で示す。
 * del と ins にするのは、消えた文字・入った文字であることを、見た目だけでなく要素の意味としても持たせるため
 */
const SEGMENT_TAGS: Record<SegmentKind, "del" | "ins" | null> = {
  match: null,
  delete: "del",
  insert: "ins",
};

const SIDES = [
  { key: "a", label: "比較元" },
  { key: "b", label: "比較先" },
] as const;

/**
 * 差分を、2通りの並べ方で描く。入力は textContent で入れ、HTML として解釈しない。
 * - 左右: 比較元を左・比較先を右に、対応する行を同じ高さにそろえた表。広い画面で見せる
 * - 上下: 比較元の行の表の下に、比較先の行の表。入力欄が上下に並ぶ狭い画面で、入力と同じ並びにして見せる
 * どちらを見せるかは style.css が画面の幅で決める。見せない方は display: none なので、読み上げにも出ない
 */
export function renderDiff(rows: readonly Row[]): HTMLElement {
  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "diff-empty";
    empty.textContent = "（どちらも空です）";
    return empty;
  }

  const view = document.createElement("div");
  // 行番号の列は、いちばん大きい行番号が収まるだけの幅にする。広く取ると、本文が字下げされたように見えるため。
  // 行が多いと引数の数に上限のある Math.max(...) は使えないので、reduce で求める
  const maxLineNumber = rows.reduce(
    (max, { a, b }) => Math.max(max, a?.lineNumber ?? 0, b?.lineNumber ?? 0),
    0,
  );
  view.style.setProperty(
    "--diff-number-digits",
    String(String(maxLineNumber).length),
  );

  const stacked = document.createElement("div");
  stacked.className = "diff-stacked";
  for (const { key, label } of SIDES) {
    // 上下に並べると、もう片方にしかない行のための空きは要らないので、その側にある行だけを並べる
    const sides = rows.flatMap((row) => row[key] ?? []);
    stacked.append(renderSingleTable(sides, label));
  }

  view.append(renderSideBySideTable(rows), stacked);
  return view;
}

function renderSideBySideTable(rows: readonly Row[]): HTMLTableElement {
  const table = createTable("diff diff-side-by-side", 2);

  // 左右の位置で分かるので見出しは見せず、読み上げにだけ伝える
  const head = table.createTHead();
  head.className = "visually-hidden";
  const headRow = head.insertRow();
  for (const { label } of SIDES) {
    const cell = document.createElement("th");
    cell.colSpan = 2;
    cell.scope = "colgroup";
    cell.textContent = label;
    headRow.append(cell);
  }

  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const { key } of SIDES) {
      appendSide(tr, row[key], `diff-side-${key}`);
    }
  }
  return table;
}

function renderSingleTable(
  sides: readonly RowSide[],
  label: string,
): HTMLTableElement {
  const table = createTable("diff", 1);
  // 上が比較元・下が比較先なのは入力欄と同じ並びで分かるので、表題は見せず、読み上げにだけ伝える
  const caption = table.createCaption();
  caption.className = "visually-hidden";
  caption.textContent = label;

  const body = table.createTBody();
  for (const side of sides) appendSide(body.insertRow(), side);
  return table;
}

/**
 * 「行番号・本文」の列の組を count 組持つ表を作る。
 * 列幅はセルではなく colgroup のクラスで決める。固定レイアウトは最初の行で幅を決めるが、その行の片側が空のこともあるため
 */
function createTable(className: string, count: number): HTMLTableElement {
  const table = document.createElement("table");
  table.className = className;
  const columns = document.createElement("colgroup");
  for (let i = 0; i < count; i++) {
    for (const columnClass of ["diff-col-number", "diff-col-text"]) {
      const col = document.createElement("col");
      col.className = columnClass;
      columns.append(col);
    }
  }
  table.append(columns);
  return table;
}

function appendSide(
  tr: HTMLTableRowElement,
  side: RowSide | null,
  sideClass?: string,
): void {
  if (!side) {
    // 番号も本文もない行は空行に見えるので、この側に行がないことを斜線で示す（style.css の .diff-absent）。
    // 番号と本文の列を1つのセルにまとめるのは、列の境目で斜線が途切れないようにするため
    const absent = tr.insertCell();
    absent.colSpan = 2;
    absent.classList.add("diff-absent");
    if (sideClass) absent.classList.add(sideClass);
    return;
  }

  const number = tr.insertCell();
  const text = tr.insertCell();
  number.classList.add("diff-number");
  if (sideClass) number.classList.add(sideClass);
  text.className = "diff-text";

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
