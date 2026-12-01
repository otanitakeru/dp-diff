import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Pages は https://<user>.github.io/<repo>/ の下で公開される。
  // 相対パスにしておくと、リポジトリ名を変えても資産の読み込みが壊れない
  // （"/<repo>/" と書く方式はリポジトリ名と二重管理になるため採らない）。
  base: "./",
  test: {
    include: ["src/**/*.test.ts"],
  },
});
