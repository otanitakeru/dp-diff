import "./style.css";
import { MAX_CELLS } from "./diff/diff";
import { diffText } from "./diff/diffText";
import { buildRows } from "./ui/diffRows";
import { renderDiffTable, renderStats } from "./ui/renderDiff";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} が見つかりません`);
  return element;
}

const textA = requireElement<HTMLTextAreaElement>("#text-a");
const textB = requireElement<HTMLTextAreaElement>("#text-b");
const stats = requireElement<HTMLDListElement>("#stats");
const note = requireElement<HTMLParagraphElement>("#note");
const error = requireElement<HTMLParagraphElement>("#error");
const output = requireElement<HTMLDivElement>("#output");

const numberFormat = new Intl.NumberFormat("ja-JP");

function update(): void {
  // 表の上限が 4,000,000 セルなので、入力のたびに同期で計算しても画面が止まるほどにはならない
  const result = diffText(textA.value, textB.value);

  if (!result.ok) {
    error.textContent = `入力が長すぎるため計算できません（比べる表が ${numberFormat.format(result.cellCount)} マスになり、上限の ${numberFormat.format(MAX_CELLS)} マスを超えています）。行を減らしてください。`;
    error.hidden = false;
    stats.replaceChildren();
    note.hidden = true;
    output.replaceChildren();
    return;
  }

  error.hidden = true;
  stats.replaceChildren(renderStats(result.summary));
  note.hidden = result.lineDetails.status !== "tooLarge";
  output.replaceChildren(
    renderDiffTable(buildRows(result.ops, result.lineDetails)),
  );
}

textA.addEventListener("input", update);
textB.addEventListener("input", update);
update();
