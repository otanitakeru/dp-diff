import "./style.css";
import { MAX_CELLS } from "./diff/diff";
import { diffText } from "./diff/diffText";
import { buildRows } from "./ui/diffRows";
import { renderDiff } from "./ui/renderDiff";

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

const numberFormat = new Intl.NumberFormat("ja-JP");

/**
 * ボタンを押したときだけ計算する。長い入力では計算に時間がかかり、入力のたびに計算すると打つたびに止まるため。
 * 計算は同期で行う。その前に一度描画させ、「計算中…」と押せないボタンを見せる（押せない間の文言は style.css で切り替える）
 */
async function compare(): Promise<void> {
  compareButton.disabled = true;
  status.textContent = "計算中…";
  error.textContent = "";
  await nextPaint();

  try {
    show(diffText(textA.value, textB.value));
  } finally {
    compareButton.disabled = false;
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
  output.replaceChildren(renderDiff(buildRows(diff.ops, diff.inner)));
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

/**
 * 左右に並んだ入力欄の片方の高さを変えたら、もう片方も同じ高さにする。左右で同じ行を見比べやすくするため。
 * 狭い画面で上下に並んだときはそろえない。下の欄まで伸びて、ボタンと結果が下に離れていくため。
 * 高さを変える手段（右下のつまみ・画面の幅の変化）を問わず拾えるよう、ResizeObserver で見張る。
 * 合わせた側の変化でも呼ばれるが、高さが同じなら何もしないので、呼び合いは続かない
 */
function syncHeights(textareas: readonly HTMLTextAreaElement[]): void {
  const observer = new ResizeObserver((entries) => {
    // 見張っている要素の大きさをこの中で変えると、ブラウザが
    // 「ResizeObserver loop completed with undelivered notifications」のエラーを出すので、次の描画の前に変える
    requestAnimationFrame(() => {
      for (const { target } of entries) {
        if (!(target instanceof HTMLTextAreaElement)) continue;
        const height = target.offsetHeight;
        for (const other of textareas) {
          const sideBySide = other.offsetTop === target.offsetTop;
          if (other !== target && sideBySide && other.offsetHeight !== height)
            other.style.height = `${height}px`;
        }
      }
    });
  });
  for (const textarea of textareas) observer.observe(textarea);
}

syncHeights([textA, textB]);
