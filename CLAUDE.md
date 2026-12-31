# Nostrat

日本語話者向けの小さな Nostr アカウント作成ウィザード。静的ファイルだけで配信し、サーバーと DB は持たない。
公開先は `shino3.net` のサブドメインを想定。

## 構成

SvelteKit 2 / Svelte 5（runes）/ Vite 6 / TypeScript 5 / nostr-tools 2 / adapter-static

- `src/routes/` — 画面。`+layout.ts` の `prerender = true` で全ページを静的に出力する
- `src/lib/` — 画面から独立した処理。Nostr の処理は `nostr/` に置く
- `src/lib/wizard/` — ウィザードの状態（`wizard.svelte.ts`）と各ステップの部品
- `src/styles/style.css` — 共通の CSS
- `static/` — そのまま配信するファイル。スタイルは `src/styles/style.css` の独自 CSS のみを使う
- `build/` — ビルドの出力（git 管理外）

## コマンド

Node 22.12 以上（CI は 24）。先に `source ~/.nvm/nvm.sh` が要る環境がある。

| コマンド         | 内容                                   |
| ---------------- | -------------------------------------- |
| `npm ci`         | 依存の導入                             |
| `npm run check`  | 型と Svelte の検査（警告も失敗にする） |
| `npm run lint`   | Prettier と ESLint                     |
| `npm run format` | Prettier で整形                        |
| `npm test`       | Vitest を 1 回実行                     |
| `npm run build`  | `build/` に静的ファイルを出力          |

最小テストは、変更したファイルの隣にある `*.test.ts` だけを回す: `npx vitest run src/routes/page.test.ts`
全件の check / lint / test / build は PR の前に 1 回。

## dev サーバー

- 起動: `npm run dev -- --port 5173 --strictPort`。先に `ss -ltnp` でポートの空きを確認する
- 待ち受けは `127.0.0.1` のみ（`vite.config.ts`）。`--host` で外部に公開しない
- 停止: `ss -ltnp` で PID を確かめて `kill <pid>`。確認が終わったら必ず止める

## セキュリティの前提

- 秘密鍵はブラウザの中だけで扱う。外部へ送らない。ログ、URL、Cookie、localStorage などにも残さない
- 外部のスクリプト、CSS、フォント、CDN を読み込まない。必要なものは同梱する
- テストで実際のリレーに接続しない。リレーはモックにする
- 依存は必要なものだけにし、追加するときは PR に理由を書く

## PR の方針

- issue を立ててからブランチを切り、本文に `Closes #<issue>` を書く。1 PR = 1 論点
- `main` に直接コミットしない。マージはオーナーの指示があったときだけ行う
