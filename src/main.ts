import "./style.css";
import { MAX_CELLS } from "./diff/diff";
import { diffText } from "./diff/diffText";
import type { TokenUnit } from "./diff/tokenize";
import { renderCharDiff, renderLineDiff } from "./ui/renderDiff";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} が見つかりません`);
  return element;
}

const textA = requireElement<HTMLTextAreaElement>("#text-a");
const textB = requireElement<HTMLTextAreaElement>("#text-b");
const unitInputs =
  document.querySelectorAll<HTMLInputElement>('input[name="unit"]');
const summary = requireElement<HTMLParagraphElement>("#summary");
const note = requireElement<HTMLParagraphElement>("#note");
const error = requireElement<HTMLParagraphElement>("#error");
const output = requireElement<HTMLDivElement>("#output");

const numberFormat = new Intl.NumberFormat("ja-JP");

function selectedUnit(): TokenUnit {
  for (const input of unitInputs) {
    if (input.checked) return input.value as TokenUnit;
  }
  return "char";
}

function update(): void {
  const unit = selectedUnit();
  // 表の上限が 4,000,000 セルなので、入力のたびに同期で計算しても画面が止まるほどにはならない
  const result = diffText(textA.value, textB.value, unit);

  if (!result.ok) {
    const hint =
      unit === "char"
        ? "入力を短くするか、単位を「行」にしてください。"
        : "入力を短くしてください。";
    error.textContent = `入力が長すぎるため計算できません（比べる表が ${numberFormat.format(result.cellCount)} マスになり、上限の ${numberFormat.format(MAX_CELLS)} マスを超えています）。${hint}`;
    error.hidden = false;
    summary.textContent = "";
    note.hidden = true;
    output.replaceChildren();
    output.hidden = true;
    return;
  }

  const { distance, counts } = result.summary;
  summary.textContent = `距離 ${distance}　一致 ${counts.match}・置換 ${counts.substitute}・削除 ${counts.delete}・挿入 ${counts.insert}`;
  note.hidden = result.lineDetails?.status !== "tooLarge";
  error.hidden = true;
  output.hidden = false;
  output.replaceChildren(
    result.lineDetails === null
      ? renderCharDiff(result.ops)
      : renderLineDiff(result.ops, result.lineDetails),
  );
}

textA.addEventListener("input", update);
textB.addEventListener("input", update);
for (const input of unitInputs) input.addEventListener("change", update);
update();
