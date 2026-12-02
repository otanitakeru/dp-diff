/// <reference lib="webworker" />
import { diffText } from "./diff/diffText";

/** 画面から受け取る、比べる2つのテキスト */
export interface DiffRequest {
  a: string;
  b: string;
}

/**
 * 差分の計算を、画面とは別の処理で行う。長い入力では数秒かかり、画面と同じ処理で計算すると、その間は画面が固まるため。
 * 結果（Map を含む）は、そのまま画面へ送り返す。計算中の例外はここで捕まえず、画面の側の error イベントで受ける
 */
self.addEventListener("message", (event: MessageEvent<DiffRequest>) => {
  const { a, b } = event.data;
  self.postMessage(diffText(a, b));
});
