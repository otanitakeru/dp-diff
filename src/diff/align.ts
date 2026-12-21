/**
 * DP 表の1歩ごとのコスト。i・j は A・B の要素の位置（0 始まり）。
 * 文字どうしと行どうしで、コストと一致数の決め方だけが違い、経路の選び方は同じなので、ここで共通にする
 */
export interface StepCosts {
  /** A の i 番目と B の j 番目を対角で対応づけたときの距離 */
  diagonalDistance(i: number, j: number): number;
  /** A の i 番目と B の j 番目を対角で対応づけたときの一致数 */
  diagonalMatches(i: number, j: number): number;
  deleteDistance(i: number): number;
  insertDistance(j: number): number;
}

export type Step = "diagonal" | "delete" | "insert";

export interface Alignment {
  /** 左上から右下への順の操作 */
  steps: Step[];
  distance: number;
  matches: number;
}

// 各セルに、そこへ来た最後の操作を持たせる
const FROM_DIAGONAL = 0;
const FROM_DELETE = 1;
const FROM_INSERT = 2;

/**
 * 長さ lengthA の A を長さ lengthB の B に対応づける経路を、DP で選ぶ。決まりは docs/algorithm.md の「経路の選び方」。
 * 表のセル数の上限は、呼ぶ側が確かめてから呼ぶ
 */
export function align(
  lengthA: number,
  lengthB: number,
  costs: StepCosts,
): Alignment {
  const rows = lengthA + 1;
  const cols = lengthB + 1;

  // 距離と一致数の組をセルごとに求め、(距離が小さい, 一致数が大きい) の辞書式順で比べる。
  // 2つの値はどちらも経路に沿って足し合わせるだけなので、この順で各セルの最良を取れば全体でも最良になる。
  // セルの計算に使うのは同じ行と1つ上の行だけなので、距離と一致数は2行分だけを持ち、表の全体で持つのは from だけにする
  // （表の全体で持つと1セルあたり 13 バイトになり、行の多い入力でメモリが足りなくなるため）
  const from = new Uint8Array(rows * cols);
  let aboveDistance = new Float64Array(cols);
  let aboveMatches = new Int32Array(cols);
  let distance = new Float64Array(cols);
  let matches = new Int32Array(cols);

  // この関数の添字は、ループの範囲から常に表の中にある。
  // 最も内側のループで毎回範囲を確かめ直さないよう、非 null 表明（!）で済ませる
  for (let j = 1; j < cols; j++) {
    aboveDistance[j] = aboveDistance[j - 1]! + costs.insertDistance(j - 1);
    from[j] = FROM_INSERT;
  }

  for (let i = 1; i < rows; i++) {
    const rowStart = i * cols;
    distance[0] = aboveDistance[0]! + costs.deleteDistance(i - 1);
    matches[0] = 0;
    from[rowStart] = FROM_DELETE;

    for (let j = 1; j < cols; j++) {
      // 候補は 対角 → 削除 → 挿入 の順に見て、より良いときだけ置き換える。
      // 同点なら先に見たものが残り、たどるときにこの順で先に当たる経路になる
      let bestDistance =
        aboveDistance[j - 1]! + costs.diagonalDistance(i - 1, j - 1);
      let bestMatches =
        aboveMatches[j - 1]! + costs.diagonalMatches(i - 1, j - 1);
      let bestFrom = FROM_DIAGONAL;

      const deleteDistance = aboveDistance[j]! + costs.deleteDistance(i - 1);
      if (
        isBetter(deleteDistance, aboveMatches[j]!, bestDistance, bestMatches)
      ) {
        bestDistance = deleteDistance;
        bestMatches = aboveMatches[j]!;
        bestFrom = FROM_DELETE;
      }

      const insertDistance = distance[j - 1]! + costs.insertDistance(j - 1);
      if (
        isBetter(insertDistance, matches[j - 1]!, bestDistance, bestMatches)
      ) {
        bestDistance = insertDistance;
        bestMatches = matches[j - 1]!;
        bestFrom = FROM_INSERT;
      }

      distance[j] = bestDistance;
      matches[j] = bestMatches;
      from[rowStart + j] = bestFrom;
    }

    [aboveDistance, distance] = [distance, aboveDistance];
    [aboveMatches, matches] = [matches, aboveMatches];
  }

  // 行を終えるたびに入れ替えるので、最後に計算した行は above の側にある
  return {
    steps: traceBack(from, rows, cols),
    distance: aboveDistance[cols - 1]!,
    matches: aboveMatches[cols - 1]!,
  };
}

function isBetter(
  distance: number,
  matches: number,
  bestDistance: number,
  bestMatches: number,
): boolean {
  return (
    distance < bestDistance ||
    (distance === bestDistance && matches > bestMatches)
  );
}

function traceBack(from: Uint8Array, rows: number, cols: number): Step[] {
  const steps: Step[] = [];
  let i = rows - 1;
  let j = cols - 1;
  while (i > 0 || j > 0) {
    switch (from[i * cols + j]) {
      case FROM_DIAGONAL:
        steps.push("diagonal");
        i--;
        j--;
        break;
      case FROM_DELETE:
        steps.push("delete");
        i--;
        break;
      case FROM_INSERT:
        steps.push("insert");
        j--;
        break;
    }
  }
  return steps.reverse();
}
