export type TokenUnit = "char" | "line";

/** テキストを、比べる単位のトークンの列に分ける。決まりは docs/algorithm.md の「トークン」 */
export function tokenize(text: string, unit: TokenUnit): string[] {
  switch (unit) {
    case "char":
      // 文字列の反復はコードポイント単位なので、サロゲートペアを分けない
      return Array.from(text);
    case "line": {
      if (text === "") return [];
      const lines = text.split(/\r?\n/);
      if (lines[lines.length - 1] === "") lines.pop();
      return lines;
    }
  }
}
