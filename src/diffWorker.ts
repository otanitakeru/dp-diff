/// <reference lib="webworker" />
import { diffText, type TextDiffResult } from "./diff/diffText";

/** 画面から受け取る、比べる2つのテキスト */
export interface DiffRequest {
  a: string;
  b: string;
}

/** 画面へ送る知らせ。計算の途中に進み具合（0〜100 の整数）を何度か送り、最後に結果を1回送る */
export type DiffMessage =
  | { kind: "progress"; percent: number }
  | { kind: "result"; result: TextDiffResult };

/**
 * 差分の計算を、画面とは別の処理で行う。長い入力では時間がかかり、画面と同じ処理で計算すると、その間は画面が固まるため。
 * 進み具合は 1% 増えたときだけ送る。行の組を比べるたびに送ると、知らせの数が組の数だけになるため。
 * 結果（Map を含む）は、そのまま画面へ送り返す。計算中の例外はここで捕まえず、画面の側の error イベントで受ける
 */
self.addEventListener("message", (event: MessageEvent<DiffRequest>) => {
  const { a, b } = event.data;
  let sent = 0;
  const result = diffText(a, b, undefined, (done, total) => {
    const percent = Math.floor((done / total) * 100);
    if (percent <= sent) return;
    sent = percent;
    post({ kind: "progress", percent });
  });
  post({ kind: "result", result });
});

function post(message: DiffMessage): void {
  self.postMessage(message);
}
