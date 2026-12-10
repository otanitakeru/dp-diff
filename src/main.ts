import "./style.css";
import type { TooLarge } from "./diff/diff";
import type { TextDiffResult } from "./diff/diffText";
import { DiffCancelled, DiffRunner } from "./diffRunner";
import { attachLineNumbers } from "./lineNumbers";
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
const progress = requireElement<HTMLDivElement>("#progress");
const progressBar = requireElement<HTMLProgressElement>("#progress-bar");
const progressText = requireElement<HTMLSpanElement>("#progress-text");
const result = requireElement<HTMLElement>("#result");
const status = requireElement<HTMLParagraphElement>("#status");
const error = requireElement<HTMLParagraphElement>("#error");
const output = requireElement<HTMLDivElement>("#output");

const numberFormat = new Intl.NumberFormat("ja-JP");
const runner = new DiffRunner();

/**
 * 計算が続いたとき、ボタンを「中止」にして進み具合を出すまでの時間（ミリ秒）。
 * ほとんどの計算はこれより早く終わり、すぐ出して消すと表示がちらつくため。
 * ダブルクリックの2回目で、始めた計算を止めないためでもある
 */
const BUSY_DELAY_MS = 300;
let running = false;
let busyTimer: number | undefined;

/** 計算中でなければ計算を始め、「中止」を見せていれば中止する。それまでの間に押しても何もしない */
compareButton.addEventListener("click", () => {
  if (!running) void compare();
  else if (compareButton.hasAttribute("data-busy")) runner.cancel();
});

/**
 * ボタンを押したときだけ計算する。長い入力では計算に時間がかかり、入力のたびに計算し直すと待たされ続けるため。
 * 計算中は進み具合を見せる
 */
async function compare(): Promise<void> {
  setBusy(true);
  status.textContent = "計算中…";
  error.textContent = "";

  try {
    show(await runner.run({ a: textA.value, b: textB.value }, showProgress));
  } catch (cause) {
    // 中止は失敗ではないので、前の結果はそのまま残す
    if (cause instanceof DiffCancelled) {
      status.textContent = "計算を中止しました。";
      return;
    }
    status.textContent = "";
    error.textContent = "計算に失敗しました。";
    hideResult();
    // 原因を開発者ツールで追えるよう、画面に伝えたあとも投げ直す
    throw cause;
  } finally {
    setBusy(false);
  }
}

function setBusy(busy: boolean): void {
  running = busy;
  window.clearTimeout(busyTimer);
  if (busy) {
    showProgress(0);
    busyTimer = window.setTimeout(() => showBusy(true), BUSY_DELAY_MS);
  } else {
    showBusy(false);
  }
}

function showBusy(busy: boolean): void {
  compareButton.toggleAttribute("data-busy", busy);
  progress.hidden = !busy;
}

function showProgress(percent: number): void {
  progressBar.value = percent;
  progressText.textContent = `${percent}%`;
}

/** 超えた上限ごとの文。どこを直せばよいかだけを短く伝える */
const TOO_LARGE_MESSAGES: Record<TooLarge["reason"], string> = {
  charTable: "行が長すぎます。短くしてください。",
  lineTable: "行が多すぎます。減らしてください。",
};

function show(diff: TextDiffResult): void {
  if (!diff.ok) {
    status.textContent = "";
    error.textContent = TOO_LARGE_MESSAGES[diff.reason];
    hideResult();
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

function hideResult(): void {
  result.hidden = true;
  output.replaceChildren();
}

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
        // offsetTop は入れ物（.editor）からの位置で、上下に並んでも同じになるので、画面での位置で比べる
        const top = target.getBoundingClientRect().top;
        for (const other of textareas) {
          const sideBySide = other.getBoundingClientRect().top === top;
          if (other !== target && sideBySide && other.offsetHeight !== height)
            other.style.height = `${height}px`;
        }
      }
    });
  });
  for (const textarea of textareas) observer.observe(textarea);
}

syncHeights([textA, textB]);
for (const editor of document.querySelectorAll<HTMLElement>(".editor"))
  attachLineNumbers(editor);
