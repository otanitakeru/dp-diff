import { describe, expect, it } from "vitest";
import { changedRange, type LineChange } from "./lineNumbers";

function apply(before: readonly string[], change: LineChange): string[] {
  const result = [...before];
  result.splice(change.start, change.removed, ...change.inserted);
  return result;
}

describe("changedRange", () => {
  it("同じなら何も入れ替えない", () => {
    expect(changedRange(["a", "b"], ["a", "b"])).toMatchObject({
      removed: 0,
      inserted: [],
    });
  });

  it("1行の中を書き換えたら、その行だけを入れ替える", () => {
    expect(changedRange(["a", "b", "c"], ["a", "bx", "c"])).toEqual({
      start: 1,
      removed: 1,
      inserted: ["bx"],
    });
  });

  it("途中に行を足したら、足した行だけを入れる", () => {
    expect(changedRange(["a", "c"], ["a", "b", "c"])).toEqual({
      start: 1,
      removed: 0,
      inserted: ["b"],
    });
  });

  it("途中の行を消したら、消した行だけを除く", () => {
    expect(changedRange(["a", "b", "c"], ["a", "c"])).toEqual({
      start: 1,
      removed: 1,
      inserted: [],
    });
  });

  it.each([
    [[], ["a", "b"]],
    [["a", "b"], []],
    [
      ["a", "a"],
      ["a", "a", "a"],
    ],
    [
      ["a", "a", "a"],
      ["a", "a"],
    ],
    [
      ["x", "a", "y"],
      ["y", "a", "x"],
    ],
  ])("当てはめると後の行の並びになる: %j → %j", (before, after) => {
    expect(apply(before, changedRange(before, after))).toEqual(after);
  });
});
