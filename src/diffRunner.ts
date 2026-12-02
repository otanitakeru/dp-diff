import type { TextDiffResult } from "./diff/diffText";
import type { DiffMessage, DiffRequest } from "./diffWorker";

/** 中止したため結果が出なかったことを示す。失敗と分けて扱えるよう、別の型にする */
export class DiffCancelled extends Error {
  constructor() {
    super("差分の計算を中止しました");
    this.name = "DiffCancelled";
  }
}

interface Pending {
  resolve: (result: TextDiffResult) => void;
  reject: (reason: Error) => void;
  onProgress: (percent: number) => void;
}

/**
 * 差分の計算を Web Worker で行い、結果を待つ。計算は一度に1つだけ受け付ける（画面は計算中、ボタンを「中止」に変える）。
 * 中止は、Worker を止めて作り直して行う。計算は途中で止まる所を持たない1つの関数なので、外から止めるほかないため
 */
export class DiffRunner {
  /** 使える Worker。失敗した Worker は捨てて null にし、次の依頼のときに作り直す（読み込みの失敗なら、そこで読み込み直す） */
  private worker: Worker | null;
  private pending: Pending | null = null;

  constructor() {
    this.worker = this.createWorker();
  }

  /** onProgress には、計算の途中で進み具合（0〜100 の整数）を渡す */
  run(
    request: DiffRequest,
    onProgress: (percent: number) => void,
  ): Promise<TextDiffResult> {
    if (this.pending)
      throw new Error("前の計算が終わる前に、次の計算を頼みました");
    const worker = (this.worker ??= this.createWorker());
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject, onProgress };
      worker.postMessage(request);
    });
  }

  /** 計算中なら止め、待っている run を DiffCancelled で終える。計算中でなければ何もしない */
  cancel(): void {
    if (!this.pending) return;
    this.discardWorker();
    this.settle().reject(new DiffCancelled());
  }

  private createWorker(): Worker {
    const worker = new Worker(new URL("./diffWorker.ts", import.meta.url), {
      type: "module",
    });
    // 捨てた Worker から遅れて届いたイベントは、今の依頼のものではないので受け取らない
    const isCurrent = () => worker === this.worker;
    worker.addEventListener(
      "message",
      ({ data }: MessageEvent<DiffMessage>) => {
        if (!isCurrent()) return;
        if (data.kind === "progress") this.pending?.onProgress(data.percent);
        else this.settle().resolve(data.result);
      },
    );
    worker.addEventListener("messageerror", () => {
      if (isCurrent())
        this.fail(new Error("差分の計算の結果を受け取れませんでした"));
    });
    worker.addEventListener("error", (event) => {
      if (!isCurrent()) return;
      // 読み込みの失敗で届くのは ErrorEvent ではなく、message を持たない
      const detail = event instanceof ErrorEvent ? event.message : "";
      this.fail(
        new Error(
          `差分の計算で失敗しました: ${detail || "Worker を読み込めませんでした"}`,
        ),
      );
    });
    return worker;
  }

  /**
   * 失敗した Worker を捨て、待っている依頼があれば失敗で終える。
   * 依頼の前に起きた失敗（読み込みの失敗）は伝える先がないが、次の依頼で作り直した Worker がもう一度試し、失敗すればそこで伝わる
   */
  private fail(reason: Error): void {
    this.discardWorker();
    if (this.pending) this.settle().reject(reason);
  }

  private discardWorker(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  /** 待っている依頼を取り出して、待ちを終える */
  private settle(): Pending {
    if (!this.pending) throw new Error("依頼していない計算の結果が届きました");
    const request = this.pending;
    this.pending = null;
    return request;
  }
}
