import { describe, expect, it } from "vitest";
import { splitChars, splitLines } from "./tokenize";

describe("splitLines", () => {
  it("改行で区切り、改行そのものは含めない", () => {
    expect(splitLines("ab\ncd\nef")).toEqual(["ab", "cd", "ef"]);
  });

  it("\\r\\n を \\n と同じ改行として扱う", () => {
    expect(splitLines("ab\r\ncd\nef")).toEqual(["ab", "cd", "ef"]);
  });

  it("末尾の改行のあとの空の行も数える", () => {
    expect(splitLines("ab\ncd\n")).toEqual(["ab", "cd", ""]);
    expect(splitLines("ab\ncd\r\n")).toEqual(["ab", "cd", ""]);
    expect(splitLines("\n")).toEqual(["", ""]);
    expect(splitLines("ab\n\n")).toEqual(["ab", "", ""]);
  });

  it("途中の空の行も数える", () => {
    expect(splitLines("ab\n\ncd")).toEqual(["ab", "", "cd"]);
  });

  it("空のテキストは空の行1つ", () => {
    expect(splitLines("")).toEqual([""]);
  });
});

describe("splitChars", () => {
  it("コードポイント単位に分け、サロゲートペアを分けない", () => {
    expect(splitChars("a😀b")).toEqual(["a", "😀", "b"]);
  });

  it("空の行は 0 文字", () => {
    expect(splitChars("")).toEqual([]);
  });
});
