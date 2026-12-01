// トークンへの分け方の決まりは docs/algorithm.md の「トークン」

/** テキストを行の列に分ける */
export function splitLines(text: string): string[] {
  if (text === "") return [];
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** 行を文字の列に分ける */
export function splitChars(line: string): string[] {
  // 文字列の反復はコードポイント単位なので、サロゲートペアを分けない
  return Array.from(line);
}
