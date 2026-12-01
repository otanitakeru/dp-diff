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
const status = requireElement<HTMLParagraphElement>("#status");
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
  status.textContent = "計算中…";
  error.textContent = "";
  await nextPaint();

  try {
    show(diffText(textA.value, textB.value));
  } finally {
    compareButton.disabled = false;
    compareButton.textContent = BUTTON_LABEL;
    // 押せなくした間にフォーカスが外れるので、続けて押し直せるよう戻す。スクロールは結果の側に任せる
    compareButton.focus({ preventScroll: true });
  }
}

function show(diff: ReturnType<typeof diffText>): void {
  if (!diff.ok) {
    status.textContent = "";
    error.textContent = `入力が長すぎるため計算できません（比べる表のマスが合計 ${numberFormat.format(diff.cellCount)} になり、上限の ${numberFormat.format(MAX_CELLS)} を超えています）。入力を短くしてください。`;
    result.hidden = true;
    output.replaceChildren();
    return;
  }
  const changed = diff.ops.filter((op) => op.kind !== "match").length;
  status.textContent =
    changed === 0
      ? "差分を表示しました。違いはありません。"
      : `差分を表示しました。変わった行は ${numberFormat.format(changed)} 行です。`;
  result.hidden = false;
  output.replaceChildren(renderDiffTable(buildRows(diff.ops, diff.inner)));
  // 狭い画面では結果が入力欄のずっと下に出て、押しても変化が見えないため
  result.scrollIntoView({ block: "start" });
}

/** 次の描画が終わるまで待つ。requestAnimationFrame は描画の直前に呼ばれるので、そのあとにもう一度処理を譲る */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

compareButton.addEventListener("click", () => void compare());
