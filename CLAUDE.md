# ねこのなかまあつめ（neko-murezukuri）

フィルオミノ系（数字 = そのむれの大きさ。盤をむれにわける。しきり・あな・ひもの要素つき。全 100 面・20 グループ×5 面（画面にワールドは出さない））。仕様・検証は README.md。全アプリ共通の進め方は C:\claude\CLAUDE.md。

- ヘッダー・シート・ホームは shared-ui（`src/styles/shared/`・`src/ui/shared/` は生成物。直接編集しない）。
- 面は `npm run levels`（README の固定コマンド。20 グループ並列 → combine）。設計図は `scripts/plan.ts`、候補は `scripts/gen-core.ts`。パラメータを変えたら `npm test`（audit）を必ず流す。
- 論理は `src/logic.ts`（実装 A: 手筋の推論 + 深さ優先）、独立の検算は `scripts/audit.ts`（実装 B: むれの形を選ぶ全探索）。
- タッチ判定は純粋関数 `src/ui/touch.ts`。測定は `scripts/touch-sim.ts`（純粋）と `scripts/touch-audit.mjs`（ブラウザ）。
- 保存キーの接頭辞は `murezukuri:`（クリアは v3、BGM は `murezukuri:bgm`。BGM は `src/assets/bgm/main.mp3`＝にゃんどくと同じ曲）。難易度の肉球は 20 面ごと 1 段（「ねこ段」は 2026-12-09 に廃止）。★ は使わない。公開は `npm run deploy`（gh-pages）。
- 絵（猫・むれ・柵・穴・毛糸・足あと）は ChatGPT が描いた透明 PNG（`assets-src/`）。SVG で描き直さない。`npm run art`（`scripts/slice-art.mjs`）で `src/art/*.webp` に切り出し、盤の小さな絵は `?inline` で埋め込む（`src/ui/images.ts`）。アイコンは `npm run icons`。盤の色のかたまりと数字だけがコード（`src/ui/draw.ts`）。
- iPhone アプリ版（Capacitor 9 + AdMob バナー、にゃんどくと同じ構成）: `npm run build:app`（相対 base・出力 `dist-app/`）、`npm run cap:sync`、`npm run icons`。広告は `src/native/ads.ts`（`initAds`、UMP→ATT→初期化→画面下バナー）。アプリ版では `html.has-ad` と `--ad-h` で画面下に余白を最初から確保（CSS は `game.css` 末尾）。本番 ID は環境変数 `VITE_ADMOB_BANNER_IOS` / `ADMOB_IOS_APP_ID`（Codemagic の `nakama_secrets`）。Web 版は不変。ボタンの音は `main.ts` の委譲 `sfx.tap`（専用音のあるボタンは除外）。
