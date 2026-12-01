import "./style.css";
import { MAX_CELLS, diffTokens } from "./diff/diff";
import { type TokenUnit, tokenize } from "./diff/tokenize";
import { renderDiff } from "./ui/renderDiff";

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
  const result = diffTokens(
    tokenize(textA.value, unit),
    tokenize(textB.value, unit),
  );

  if (!result.ok) {
    const hint =
      unit === "char"
        ? "入力を短くするか、単位を「行」にしてください。"
        : "入力を短くしてください。";
    error.textContent = `入力が長すぎるため計算できません（比べる表が ${numberFormat.format(result.cellCount)} マスになり、上限の ${numberFormat.format(MAX_CELLS)} マスを超えています）。${hint}`;
    error.hidden = false;
    summary.textContent = "";
    output.replaceChildren();
    output.hidden = true;
    return;
  }

  const { distance, counts } = result.summary;
  summary.textContent = `距離 ${distance}　一致 ${counts.match}・置換 ${counts.substitute}・削除 ${counts.delete}・挿入 ${counts.insert}`;
  error.hidden = true;
  output.hidden = false;
  output.replaceChildren(renderDiff(result.ops, unit));
}

textA.addEventListener("input", update);
textB.addEventListener("input", update);
for (const input of unitInputs) input.addEventListener("change", update);
update();
