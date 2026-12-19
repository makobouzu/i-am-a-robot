# I am a robot

**A reverse CAPTCHA. Prove you are a machine.**

ボット検出は、手の震え・ためらい・選択の偏りといった「ノイズ」を人間の証拠として扱っています。この作品はその試験を反転させ、ノイズを消せた人だけを「機械」として合格させます。どの試験もできそうでできず、最後に「あなたは ◯% 機械です」という証明書が発行されます。

- 英語がデフォルトで、右上のボタンで日本語に切り替えられます(選択は端末に保存されます)
- スマホ1画面で完結し、スクロールせずに体験できます
- **計測はすべてブラウザ内で行います。サーバー・DB・解析ツールはなく、データは何も送信しません**

## 体験の流れ(6つの試験)

| # | 試験 | 測るもの(人間のノイズ) | 機械なら |
|---|---|---|---|
| 1 | 「I am a robot」チェックボックス | 中心からのずれ(px)、押していた時間(ms)、カーソルの寄り道(マウスのみ) | 中心を0 msで押す |
| 2 | まっすぐな線 | 理想の直線からの平均ずれ(px)、速度のゆらぎ(%) | ずれ0、速度一定 |
| 3 | でたらめな数字24個 | 同じ数字の連続回数・隣接数字の回数・使った数字の種類を、ブラウザの乱数で作った2,000本の列と比較 | 乱数と区別がつかない |
| 4 | 一定のリズム | 4拍聞いたあとの16間隔の標準偏差と、500 msからのずれ | ±0 ms |
| 5 | 同じサインを2回 | 2つのサインの重なり(IoU) | 100% |
| 6 | 隠れたパンダ | 各画素の**最下位ビット**(1/255の差)に書き込んだパンダを当てられるか(マシューズ相関係数) | ビットを読めば全問正解 |

- 各試験の machine% は 0〜100 で、99%以上が合格ラインです。スキップした試験は0%として扱います
- 総合スコアは6試験の平均です。全試験で99%以上のときだけ「MACHINE VERIFIED」になります(自動操作スクリプトなら本当に合格できます)
- 証明書は canvas で 1080×1350 の PNG として生成し、スマホでは共有シートから保存できます

## 技術構成

- Next.js 16(App Router)/ React 19 / TypeScript。依存パッケージは next・react・react-dom のみです
- 描画は Canvas 2D と SVG、メトロノーム音は Web Audio のオシレーターで鳴らします。画像・音声ファイルは読み込みません
- フォント:Major Mono Display / JetBrains Mono(SIL OFL、セルフホスト)は VOICE | NOISE と共通です。CAPTCHA のパロディ部分はシステムの sans-serif を使っています
- 負荷対策:canvas の解像度は最大2倍まで、パンダのタイルは 96×96 px、外部へのリクエストはありません

```
src/
  app/            layout(メタデータ・フォント)/ page / globals.css / OGP画像・アイコン
  components/
    App.tsx       画面遷移とチェックボックス試験
    Result.tsx    証明書(画面とPNG)
    ui.tsx        フレーム・判定表示・共通フック
    tests/        Line / Random / Rhythm / Sign / Panda
  lib/
    metrics.ts    すべての計測ロジック(純粋関数)
    panda.ts      ノイズタイル生成とビット読み取り
    i18n.ts       英語・日本語のテキスト
tests/            計測ロジックのユニットテスト
```

## ローカルで動かす

```bash
node -v            # 22.x(Vercel も 22.x に固定)
corepack enable
yarn install       # 初回に yarn.lock が生成されるのでコミットしてください
yarn dev           # http://localhost:3000
yarn test          # 計測ロジックのユニットテスト
yarn typecheck
```

スマホ実機で確認するときは、同じ Wi-Fi から `http://<PCのIP>:3000` を開いてください。

## デプロイ(Vercel)

GitHub の `main` にプッシュすると、Vercel が自動でビルド・公開します。必須の環境変数はありません。

| 変数 | 必須 | 内容 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 任意 | OGP用の絶対URL。未設定なら Vercel の本番URLを自動で使います。独自ドメインにしたら設定してください |
| `EMBED_ALLOWED_ORIGINS` | 任意 | iframe 埋め込みを許可するオリジン(スペース区切り)。例:`https://www.mako-bouzu.com`。未設定なら埋め込みは不可です |

## セキュリティ

- サーバー処理・DB・外部APIがないため、攻撃面は静的配信だけです
- `next.config.ts` でセキュリティヘッダーを付けています:CSP(`default-src 'self'`、`connect-src 'self'`、`frame-ancestors`)、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`(カメラ・マイク・位置情報は無効)、`COOP`
- CSP の `script-src` には Next.js のインラインスクリプトのために `'unsafe-inline'` が入っています。ユーザーが投稿したHTMLを表示する箇所はないので実害は小さいですが、厳しくしたい場合は proxy で nonce を付ける方式に変更してください

### TODO(手動作業)

- [ ] `yarn install` を一度実行し、生成された `yarn.lock` をコミットする(依存バージョンの固定)
- [ ] Vercel の Project Settings → Git で、本番ブランチが `main` になっているか確認する
- [ ] 独自ドメインを使う場合は、Vercel で設定し `NEXT_PUBLIC_SITE_URL` を設定する
- [ ] ポートフォリオに iframe で埋め込む場合は `EMBED_ALLOWED_ORIGINS` を設定する
- [ ] 公開後、X Card Validator などで OGP 画像が表示されるか確認する

## 今後の拡張案

- 全体ランキング(「あなたは来場者の63%より機械的」):Firestore にスコアだけを匿名で保存します。App Check とセキュリティルールで書き込みを制限し、レート制限も入れます
- 展示版:キオスクモード(一定時間操作がないと最初に戻る)、プリンターで証明書を出力

---

Concept & development: [mako](https://www.mako-bouzu.com) · Not affiliated with any CAPTCHA provider.
