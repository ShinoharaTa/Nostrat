# Nostrat

日本語で Nostr のアカウントを作るための、小さな Web ページです。

公開 URL は https://nostrat.shino3.net です。

## 方針

- 名前の入力、秘密鍵の保存、リレーへの登録までを順に案内します。
- 静的ファイルだけで動きます。サーバーとデータベースはありません。
- 秘密鍵はブラウザの中で作ります。外部への送信や、端末への保存はしません。
- 外部のスクリプトやフォントは読み込みません。
- Nostr そのものの解説は [welcome-nostr](https://welcome.nostr-jp.org) に任せます。

## 開発

Node.js 22.12 以上が必要です。

```bash
npm ci
npm run dev
```

開発サーバーは `127.0.0.1` だけで待ち受けます。URL は起動時に表示されます。

PR を出す前に、次のコマンドが通ることを確認してください。

```bash
npm run check
npm run lint
npm test
npm run build
```

`npm run build` を実行すると、配信用のファイルが `build/` に出ます。`npm run preview` で確認できます。

## Cloudflare Pages へのデプロイ

本番ブランチを `main`、Build command を `npm run build`、Build output directory を `build`、環境変数 `NODE_VERSION` を `24` に設定します。
初回デプロイ後、プロジェクトの「カスタム ドメイン」で `nostrat.shino3.net` を追加し、画面の案内に従って DNS を設定します。

ビルド時に起動スクリプトのハッシュを `build/_headers` に書き込みます。配信時に HTML を書き換える機能は無効にしてください。

## ライセンス

[THE SUSHI-WARE LICENSE](./LICENSE)
