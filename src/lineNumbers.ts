import { splitLines } from "./diff/tokenize";

/** 行の並びを書き換えるときの、入れ替える範囲。start 行目から removed 行を除き、そこへ inserted を入れる */
export interface LineChange {
  start: number;
  removed: number;
  inserted: string[];
}

/**
 * before を after にするために入れ替える範囲を、先頭と末尾から同じ行を除いて求める。
 * 1文字打つたびに全部の行を作り直すと、行の多い文で入力が重くなるため、変わった所だけを書き換える
 */
export function changedRange(
  before: readonly string[],
  after: readonly string[],
): LineChange {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < shorter - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  return {
    start,
    removed: before.length - start - end,
    inserted: after.slice(start, after.length - end),
  };
}

/**
 * 入力欄の左の余白に行番号を出す。
 * 入力欄の上に、同じ大きさ・同じ文字の設定で1行ずつ div に分けた透明な写しを重ね、各 div の先頭に番号を付ける（style.css の .editor-lines）。
 * 折り返した行も、写しが同じ所で折り返すので、番号は1段目に並び、2段目以降には付かない。
 * 写しは入力の操作を受けず、スクロールだけを入力欄に合わせる。
 * 番号は結果の表と同じく splitLines の数え方にし、末尾の改行のあとの空の行と空の欄には付けない（style.css）。
 * 写しにはその行も置く。文字を打つ位置（カーソル）の行の高さを、入力欄とそろえるため
 */
export function attachLineNumbers(editor: HTMLElement): void {
  const textarea = editor.querySelector("textarea");
  const lines = editor.querySelector<HTMLElement>(".editor-lines");
  if (!textarea || !lines) throw new Error(".editor の中身が足りません");

  let current: string[] = [];
  const update = () => {
    const next = textarea.value.split("\n");
    const { start, removed, inserted } = changedRange(current, next);
    // children は消すたびに中身が変わり、毎回 children[start] を引くと先頭からたどり直すので、隣へ進みながら消す
    let following = lines.children[start] ?? null;
    for (let i = 0; i < removed && following; i++) {
      const removing = following;
      following = removing.nextElementSibling;
      removing.remove();
    }
    // 行が多いと引数の数に上限のある append(...rows) は使えないので、1行ずつ足す
    const rows = document.createDocumentFragment();
    for (const line of inserted) {
      const row = document.createElement("div");
      row.textContent = line;
      rows.appendChild(row);
    }
    lines.insertBefore(rows, following);
    current = next;
    // 空の欄でも1桁分は空けておく。最初の1文字で本文が右へずれないようにするため
    editor.style.setProperty(
      "--line-number-digits",
      String(String(Math.max(1, splitLines(textarea.value).length)).length),
    );
    lines.scrollTop = textarea.scrollTop;
  };

  textarea.addEventListener("input", update);
  textarea.addEventListener("scroll", () => {
    lines.scrollTop = textarea.scrollTop;
  });
  update();
}
