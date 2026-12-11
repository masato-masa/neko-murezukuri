# App Store 掲載情報（日本語・案）

ねこのなかまあつめ の掲載文のたたき台。**仮置き**: アプリ名・サブタイトル・カテゴリは審査前に変えられる。
手順は にゃんどくの `store/SUBMIT.md`（nyandoku リポジトリ）と、Vault の `Knowledge/ios-app-store-release-guide.md`。
プライバシー申告・年齢レーティングの回答は、にゃんどくの `store/listing.md` と同じ（広告は AdMob のバナーとインタースティシャル）。

| 項目 | 内容 | 文字数の上限 |
|---|---|---|
| アプリ名 | ねこのなかまあつめ - 猫のパズル | 30 字 |
| サブタイトル | 猫のむれの大きさをそろえるパズル | 30 字 |
| Bundle ID | `com.masatomasa.nekonakamaatsume` | |
| SKU（任意の社内用 ID） | `neko-murezukuri` | |
| カテゴリ（主） | ゲーム → パズル | |
| カテゴリ（副） | ゲーム → ボード | |
| 年齢レーティング | 4+（質問票の「広告」は「はい」） | |
| 価格 | 無料（広告つき） | |
| サポート URL | https://github.com/masato-masa/neko-murezukuri/issues | |
| マーケティング URL | https://masato-masa.github.io/neko-murezukuri/ （任意） | |
| プライバシーポリシー URL | https://masato-masa.github.io/neko-murezukuri/privacy.html | |
| 著作権 | 2026 masato-masa | |

## キーワード（100 字以内、カンマ区切り、スペースなし）

```
パズル,論理,ロジック,猫,ねこ,ネコ,頭の体操,脳トレ,ひとり遊び,暇つぶし,数字,区画,フィルオミノ,むれ
```

## プロモーション用テキスト（170 字以内・いつでも変更可）

```
数字の大きさのむれに、盤をわけよう。しきり・あな・ひもを手がかりに、論理だけで必ず解ける。やさしい入門から手ごたえのある面まで、100 面。
```

## 説明文（4000 字以内）

```
ねこのなかまあつめは、ひとり用の論理パズルです。

■ ルール
・猫のボタンの点の数が、その猫がつながる数です。同じ種類の猫が隣り合ってできる「むれ」は、点の数と同じ大きさになります。
・すべてのマスを猫で埋めたらクリアです。
・盤のしきり・あな・ひもが手がかりになります。
・猫のボタンを選んでマスをタップ。なぞると続けて置けます。けしごむで消せます。

■ 特長
・運ではなく、考えれば必ず解ける。どの面も答えはひとつだけ。
・最初の数十面で、手筋を 1 つずつ覚えられます。
・盤の大きさと難しさがだんだん上がる、100 面のステージ。
・ヒントボタンで詰まったときも安心。「ひとつ戻す」「やり直し」も自由。
・指でなぞって、まとめて入力できます。
・やわらかい音とBGM、触覚フィードバック。
・ログイン不要・通信なしで遊べます（広告の表示時のみ通信）。

■ こんな人に
・ナンプレやフィルオミノなどの論理パズルが好きな人
・すきま時間に、頭をつかって少しだけ遊びたい人
・かわいい絵が好きな人

■ 広告について
無料で遊べるよう、画面の下にバナー広告を表示し、ステージクリア後にも広告を表示することがあります（ゲーム中の盤面やボタンには重なりません）。ヒントは 1 ステージに 3 回まで無料です。4 回目からは、動画広告（リワード広告）を見ると使えます（見るかどうかは自分で選べます）。
```

## スクリーンショット

`store/screenshots/`（1206×2622、iPhone 6.3 インチ枠）。ブラウザ表示（実機ではない）。広告と ATT は写っていない。
撮り直しは `npm run build:app` のあと `npx vite preview --mode app --outDir dist-app --port <ポート> --strictPort` を立てて
`node scripts/store-shots.mjs http://localhost:<ポート> "<面,面,面>" store/screenshots`。

## 審査員へのメモ（App Review Information → Notes）

**にゃんどくの審査で、Apple から「画面録画・目的・外部サービス…」の追加情報を求められた（Guideline 2.1 Information Needed）。
最初から下の内容を Notes に書いておく。さらに、実機の画面録画（起動 → ステージ選択 → プレイ → クリア → 設定。1〜2 分）を
提出前に撮っておき、聞かれたらすぐ返信に添付する。**

```
ねこのなかまあつめ (Nyandoku-style logic puzzle family; this app is an independent game with its own rules, levels and art).
The player fills every cell of a grid with cats. Each cat button shows dots that tell how many cats of that kind must be connected, so the player forms "herds" of exactly that size, using walls, holes and links on the board as clues. Every puzzle has exactly one solution and can be solved by logic alone.
It is a free, single-player, offline-capable game with 100 hand-ordered, solver-verified levels, native haptics, original art and bundled music/sound. No login or account is required, there is no user-generated content, and there are no In-App Purchases.
How to use: Launch the app, tap "Start" (or choose a stage), select a cat button and tap or drag over cells to place cats. Progress is saved on the device only.
Ads: Google AdMob banner ads are shown in a fixed strip at the bottom of the screen (reserved so they never overlap the board or buttons), and interstitial ads only after clearing a stage (from stage 4, every 3 clears), never during play. The app shows the Google UMP consent form where required and the App Tracking Transparency prompt on first launch. The game is fully playable if tracking is denied. Hints: each stage includes 3 free hints; from the 4th hint in a stage, the player can choose to watch an optional rewarded video ad (Google AdMob) to get another hint. Nothing happens unless the player taps the hint button and agrees, and if no ad is available the hint is simply given for free.
External services: Google AdMob and Google User Messaging Platform only. The game itself runs entirely on the device.
Regional differences: none; the app works identically in all regions where it is available (the consent message is shown only where legally required). Ads may be limited during review because the AdMob store link can only be completed after the app is published.
Regulated industry / third-party material: none.
No demo account is needed.
```

## 審査で突っ込まれそうな点

| 点 | 対策 |
|---|---|
| 4.2 Web ラッパー | 上のメモで、独自の生成・検証・触覚・広告・同意・オフライン動作を説明 |
| 4.3 類似アプリ（4.3(b) 強化） | 説明文・画像・ルールは独自。**同じ構成の猫パズルを続けて出さない。にゃんどくが通ってから 1 本ずつ、間をあけて出す** |
| ホームの「テスト用」ボタン | アプリ用ビルドでは非表示（2026-12-07 に確認） |
| 効果音の権利 | ElevenLabs の作成時プランが不明（収益が出たら確認する約束） |
