# DP Diff

2つの文の差分を DP マッチング（編集距離）で求めて表示する Web アプリです。1行に1文ずつ入力して「差分を表示」を押すと、行どうしを対応づけ、書き換わった行は中の文字まで比べます。結果は比較元と比較先を左右に並べて表示します。距離が最小になる経路が複数あるときは、一致する行や文字が最も多い経路を選びます。

## 起動方法

Node.js 24 が必要です。

```bash
npm ci
npm run dev
```

ブラウザで http://localhost:5173/ を開きます。

main ブランチに push すると、GitHub Actions がビルドして GitHub Pages に公開します。

## ドキュメント

| 内容                      | 場所                                   |
| ------------------------- | -------------------------------------- |
| 差分の計算の仕様          | [docs/algorithm.md](docs/algorithm.md) |
| 開発の原則                | [docs/guidelines/](docs/guidelines/)   |
| AI エージェント向けの指示 | [AGENTS.md](AGENTS.md)                 |
