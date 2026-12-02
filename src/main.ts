import "./style.css";
import type { TooLarge } from "./diff/diff";
import type { TextDiffResult } from "./diff/diffText";
import type { DiffRequest } from "./diffWorker";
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

const worker = new Worker(new URL("./diffWorker.ts", import.meta.url), {
  type: "module",
});

/**
 * ボタンを押したときだけ計算する。長い入力では計算に数秒かかり、入力のたびに計算し直すと待たされ続けるため。
 * 計算中はボタンを押せなくし、文言を「計算中…」にする（文言は style.css で切り替える）。
 * そのため、計算は一度に1つだけ動く
 */
async function compare(): Promise<void> {
  compareButton.disabled = true;
  status.textContent = "計算中…";
  error.textContent = "";

  try {
    show(await runDiff({ a: textA.value, b: textB.value }));
  } catch (cause) {
    status.textContent = "";
    error.textContent = "差分の計算に失敗しました。";
    hideResult();
    // 原因を開発者ツールで追えるよう、画面に伝えたあとも投げ直す
    throw cause;
  } finally {
    compareButton.disabled = false;
    // 押せなくした間にフォーカスが外れるので、続けて押し直せるよう戻す。スクロールは結果の側に任せる
    compareButton.focus({ preventScroll: true });
  }
}

/** 待っている計算の依頼。計算は一度に1つだけなので、Worker から届く返事は常にこの依頼のもの */
let pending: {
  resolve: (result: TextDiffResult) => void;
  reject: (reason: Error) => void;
} | null = null;
/** Worker が使えなくなった理由。読み込みの失敗は依頼の前にも起きるので、あとの依頼で伝えられるよう覚えておく */
let workerFailure: Error | null = null;

worker.addEventListener("message", (event: MessageEvent<TextDiffResult>) =>
  settle((request) => request.resolve(event.data)),
);
worker.addEventListener("messageerror", () =>
  fail(new Error("差分の計算の結果を受け取れませんでした")),
);
worker.addEventListener("error", (event) => {
  // 読み込みの失敗で届くのは ErrorEvent ではなく、message を持たない
  const detail = event instanceof ErrorEvent ? event.message : "";
  fail(
    new Error(
      `差分の計算で失敗しました: ${detail || "Worker を読み込めませんでした"}`,
    ),
  );
});

function fail(reason: Error): void {
  if (pending) settle((request) => request.reject(reason));
  else workerFailure = reason;
}

function settle(finish: (request: NonNullable<typeof pending>) => void): void {
  if (!pending) throw new Error("依頼していない計算の結果が届きました");
  const request = pending;
  pending = null;
  finish(request);
}

/** Worker に計算させ、結果を待つ */
function runDiff(request: DiffRequest): Promise<TextDiffResult> {
  if (workerFailure) return Promise.reject(workerFailure);
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    worker.postMessage(request);
  });
}

/** 超えた上限ごとの、何が大きすぎるかと、どう短くすればよいか */
const TOO_LARGE_MESSAGES: Record<
  TooLarge["reason"],
  { what: string; table: string; fix: string }
> = {
  charTable: {
    what: "行が長すぎる",
    table: "いちばん長い行どうしの表",
    fix: "長い行を短くするか、いくつかの行に分けてください。",
  },
  lineTable: {
    what: "行が多すぎる",
    table: "行どうしの表",
    fix: "行の数を減らしてください。",
  },
  totalCells: {
    what: "入力が長すぎる",
    table: "比べる表の合計",
    fix: "入力を短くしてください。",
  },
};

function show(diff: TextDiffResult): void {
  if (!diff.ok) {
    const { what, table, fix } = TOO_LARGE_MESSAGES[diff.reason];
    status.textContent = "";
    error.textContent = `${what}ため計算できません（${table}が ${numberFormat.format(diff.cellCount)} マスになり、上限の ${numberFormat.format(diff.limit)} を超えています）。${fix}`;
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
