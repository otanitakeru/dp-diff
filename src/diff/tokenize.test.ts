import { describe, expect, it } from "vitest";
import { tokenize } from "./tokenize";

describe("tokenize: 文字", () => {
  it("コードポイント単位に分け、サロゲートペアを分けない", () => {
    expect(tokenize("a😀b", "char")).toEqual(["a", "😀", "b"]);
  });

  it("改行も1文字として扱う", () => {
    expect(tokenize("a\nb", "char")).toEqual(["a", "\n", "b"]);
  });

  it("空のテキストは 0 文字", () => {
    expect(tokenize("", "char")).toEqual([]);
  });
});

describe("tokenize: 行", () => {
  it("改行で区切り、改行そのものは含めない", () => {
    expect(tokenize("ab\ncd\nef", "line")).toEqual(["ab", "cd", "ef"]);
  });

  it("\\r\\n を \\n と同じ改行として扱う", () => {
    expect(tokenize("ab\r\ncd\nef", "line")).toEqual(["ab", "cd", "ef"]);
  });

  it("末尾の改行のあとの空の行は数えない", () => {
    expect(tokenize("ab\ncd\n", "line")).toEqual(["ab", "cd"]);
    expect(tokenize("ab\ncd\r\n", "line")).toEqual(["ab", "cd"]);
  });

  it("途中や末尾以外の空の行は数える", () => {
    expect(tokenize("ab\n\ncd", "line")).toEqual(["ab", "", "cd"]);
    expect(tokenize("\n", "line")).toEqual([""]);
    expect(tokenize("ab\n\n", "line")).toEqual(["ab", ""]);
  });

  it("空のテキストは 0 行", () => {
    expect(tokenize("", "line")).toEqual([]);
  });
});
