# Nostrat

日本語で Nostr のアカウントを作るための、小さな Web ページです。

まだ開発中です。いまは準備中の画面だけで、アカウントは作れません。

## 方針

- 名前の入力、秘密鍵の保存、リレーへの登録までを順に案内します。
- 静的ファイルだけで動きます。サーバーとデータベースはありません。
- 秘密鍵はブラウザの中で作ります。外部への送信や、ブラウザへの保存はしません。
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

## ライセンス

[THE SUSHI-WARE LICENSE](./LICENSE)
