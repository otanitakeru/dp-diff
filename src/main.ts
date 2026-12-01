import "./style.css";
import { MAX_CELLS } from "./diff/diff";
import { diffText } from "./diff/diffText";
import { buildRows } from "./ui/diffRows";
import { renderDiffTable } from "./ui/renderDiff";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} が見つかりません`);
  return element;
}

const textA = requireElement<HTMLTextAreaElement>("#text-a");
const textB = requireElement<HTMLTextAreaElement>("#text-b");
const compareButton = requireElement<HTMLButtonElement>("#compare");
const result = requireElement<HTMLElement>("#result");
const error = requireElement<HTMLParagraphElement>("#error");
const output = requireElement<HTMLDivElement>("#output");

const BUTTON_LABEL = compareButton.textContent ?? "";
const numberFormat = new Intl.NumberFormat("ja-JP");

/**
 * ボタンを押したときだけ計算する。長い入力では計算に時間がかかり、入力のたびに計算すると打つたびに止まるため。
 * 計算は同期で行う。その前に一度描画させ、「計算中…」と押せないボタンを見せる
 */
async function compare(): Promise<void> {
  compareButton.disabled = true;
  compareButton.textContent = "計算中…";
  result.setAttribute("aria-busy", "true");
  await nextPaint();

  try {
    show(diffText(textA.value, textB.value));
  } finally {
    compareButton.disabled = false;
    compareButton.textContent = BUTTON_LABEL;
    result.removeAttribute("aria-busy");
  }
}

function show(diff: ReturnType<typeof diffText>): void {
  result.hidden = false;
  if (!diff.ok) {
    error.textContent = `入力が長すぎるため計算できません（比べる表のマスが合計 ${numberFormat.format(diff.cellCount)} になり、上限の ${numberFormat.format(MAX_CELLS)} を超えています）。入力を短くしてください。`;
    error.hidden = false;
    output.replaceChildren();
    return;
  }
  error.hidden = true;
  output.replaceChildren(renderDiffTable(buildRows(diff.ops, diff.inner)));
}

/** 次の描画が終わるまで待つ。requestAnimationFrame は描画の直前に呼ばれるので、そのあとにもう一度処理を譲る */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

compareButton.addEventListener("click", () => void compare());
