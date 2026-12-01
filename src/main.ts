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
const error = requireElement<HTMLParagraphElement>("#error");
const output = requireElement<HTMLDivElement>("#output");

const numberFormat = new Intl.NumberFormat("ja-JP");

function update(): void {
  // 入力のたびに同期で計算する。1行1文の入力なら数十ミリ秒で終わり、Worker に分ける手間に見合わないため
  const result = diffText(textA.value, textB.value);

  if (!result.ok) {
    error.textContent = `入力が長すぎるため計算できません（比べる表のマスが合計 ${numberFormat.format(result.cellCount)} になり、上限の ${numberFormat.format(MAX_CELLS)} を超えています）。入力を短くしてください。`;
    error.hidden = false;
    stats.replaceChildren();
    output.replaceChildren();
    return;
  }

  error.hidden = true;
  stats.replaceChildren(renderStats(result.summary));
  output.replaceChildren(renderDiffTable(buildRows(result.ops, result.inner)));
}

textA.addEventListener("input", update);
textB.addEventListener("input", update);
update();
