# i am (not) a robot

**Prove you are a robot. How you move gives you away.**

見慣れたCAPTCHAが並びますが、採点されるのは答えではなく「動き方」です。今のボット検出は、パズルを出さずに訪問者のふるまいを裏で見て、0.0(ロボット)〜1.0(人間)のスコアを付けています。この作品はその見えない採点を反転させ、ロボットのフリをして通過するよう求めます。

- 最後に「あなたはずっと見られていました」と種明かしをし、記録していたカーソルの軌跡を再生します
- 非ロボット証明書(PNG)を発行し、保存・シェアできます
- 英語がデフォルトで、右上のボタンで日本語に切り替えられます
- スマホ1画面で完結し、スクロールせずに体験できます
- **計測はすべてブラウザ内のメモリで行います。サーバー・DB・解析ツールはなく、何も送信しません。キー入力は内容を保存せず、タイミングだけを使います**

## 体験の流れ

| # | 見た目(本物どおり) | 裏で見ているもの | ロボットなら |
|---|---|---|---|
| 1 | 「I am a robot」チェックボックス | 中心からのずれ、押していた時間、カーソルの寄り道(マウスのみ) | 中心を0 msで押す |
| 2 | 「◯◯の画像をすべて選択」(3×3) | 最初に押すまでの迷い、押す間隔のばらつき、マスの中心からのずれ | 即座に、等間隔で、中心を押す |
| 3 | 歪んだ文字を入力 | 最初のキーまでの間、キー間隔のばらつき(ms) | 等間隔に打つ |
| 4 | スライダーでパズルをはめる | 止めた位置の誤差(px)、向きを変えた回数、速度のゆらぎ | 一定速度でぴったり止める |
| 5 | 画像をまっすぐに回転 | 止めた角度の誤差(°)、修正した回数、速度のゆらぎ | 一定速度でぴったり止める |

- 答えは本物のCAPTCHAと同じように判定します(間違えると新しい問題に変わります)。正解すると「✓ Correct」と表示されますが、点数は最後まで見せません
- 各チェックの「機械度」は 0〜100% です。総合スコアは reCAPTCHA に合わせて 0.0〜1.0 を0.1刻み(11段階)で表示します
- 全チェックで機械度99%以上のときだけ 0.0(ロボットと認定)になります。自動操作のスクリプトなら本当に合格できます
- スキップしたチェックは機械度0%として扱います
- 画像のマスにはスクリーンリーダー用に答えのラベルを付けています。目の見えない人も遊べるようにするためで、ボットにも読めますが、この作品ではそれで構いません

## 技術構成

- Next.js 16(App Router)/ React 19 / TypeScript。依存パッケージは next・react・react-dom のみです
- 描画は SVG と Canvas 2D です。ピクトグラム・パズル画像・歪んだ文字はすべてその場で生成しているので、画像ファイルを読み込みません
- フォント:Major Mono Display / JetBrains Mono(SIL OFL、セルフホスト)は VOICE | NOISE と共通です。CAPTCHA のパロディ部分はシステムの sans-serif を使っています
- 負荷対策:canvas の解像度は最大2倍まで、記録するイベントは最大3万件まで、外部へのリクエストはありません

```
src/
  app/            layout(メタデータ・フォント)/ page / globals.css / OGP画像・アイコン
  components/
    App.tsx       画面遷移とチェックボックス
    Result.tsx    種明かし(スコア・軌跡の再生)と証明書PNG
    ui.tsx        フレーム・共通フック
    icons.tsx     オリジナルのピクトグラム
    tests/        Grid / Text / Slider / Rotate
  lib/
    observer.ts   見えない記録(ポインタとキーのタイミング、メモリ内のみ)
    metrics.ts    採点ロジック(純粋関数)
    i18n.ts       英語・日本語のテキスト
tests/            採点ロジックのユニットテスト
```

## ローカルで動かす

```bash
node -v            # 22.x(Vercel も 22.x に固定)
corepack enable
yarn install       # 初回に yarn.lock が生成されるのでコミットしてください
yarn dev           # http://localhost:3000
yarn test          # 採点ロジックのユニットテスト
yarn typecheck
```

## デプロイ(Vercel)

`main` にプッシュすると、Vercel のプロジェクト `i-am-a-robot` が自動でビルド・公開します。公開URLは https://i-am-a-robot-two.vercel.app です。必須の環境変数はありません。

| 変数 | 必須 | 内容 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 任意 | OGP用の絶対URL。未設定なら Vercel の本番URLを自動で使います |
| `EMBED_ALLOWED_ORIGINS` | 任意 | iframe 埋め込みを許可するオリジン(スペース区切り)。例:`https://www.mako-bouzu.com`。未設定なら埋め込みは不可です |

## セキュリティ

- サーバー処理・DB・外部APIがないため、攻撃面は静的配信だけです
- `next.config.ts` でセキュリティヘッダーを付けています:CSP(`default-src 'self'`、`connect-src 'self'`、`frame-ancestors`)、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`(カメラ・マイク・位置情報は無効)、`COOP`
- CSP の `script-src` には Next.js のインラインスクリプトのために `'unsafe-inline'` が入っています。ユーザーが投稿したHTMLを表示する箇所はないので実害は小さいです

### TODO(手動作業)

- [ ] `yarn install` を一度実行し、生成された `yarn.lock` をコミットする
- [ ] 独自ドメインやプロジェクト名を変える場合は Vercel で設定し、`NEXT_PUBLIC_SITE_URL` を設定する(`i-am-a-robot.vercel.app` は他の人が使用中です)
- [ ] ポートフォリオに iframe で埋め込む場合は `EMBED_ALLOWED_ORIGINS` を設定する
- [ ] 公開後、X などで OGP 画像が表示されるか確認する
- [ ] 実機(iPhone / Android)でスライダーと回転の操作感を確認し、必要なら `metrics.ts` の各 scale を調整する

## 関連作品と差別化

- Neal Agarwal『I'm Not a Robot』(2025):48レベルのCAPTCHAパロディゲームです。パズルの答えそのものを難しくしていく作品です
- damjanski『Humans Not Invited』(2018):AIの画像認識にしか解けない画像で人間を締め出す、逆CAPTCHAの作品です
- 本作は、パズルではなく、その裏にある見えない行動の採点を主題にしています。答えは簡単で、採点されるのは動き方です

## 今後の拡張案

- ノイズのアーカイブ:希望者だけが軌跡(間引いた座標のみ・匿名)を Firestore に保存し、みんなの「消せないノイズ」を重ねて見られるギャラリーを作ります。App Check とセキュリティルール、レート制限を入れます
- 展示版:キオスクモード(一定時間操作がないと最初に戻る)、証明書の印刷出力

---

Concept & development: [mako](https://www.mako-bouzu.com) · Not affiliated with any CAPTCHA provider.
