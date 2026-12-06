// アプリアイコンとスプラッシュの元画像を作る（assets/ に出力）。
// そのあと `capacitor-assets generate` が iOS / Android の全サイズを作る（npm run icons）。
//
// 元は public/icon-512.png（猫の顔、不透明の黄色い背景）。1024 に拡大して使う。
// App Store のアイコンは「透明なし・角丸なし」が条件なので、flatten で不透明にする。
// 元画像が 512 のため、描き直した 1024 を用意すればそちらを assets/icon-only.png に置けばよい。

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const SRC = 'public/icon-512.png';
mkdirSync('assets', { recursive: true });

// 背景色は元画像の左上から取る（アイコンとスプラッシュの地色を一致させる）
const { data } = await sharp(SRC).extract({ left: 4, top: 4, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
const bg = { r: data[0], g: data[1], b: data[2] };
console.log('背景色', bg);

const icon = await sharp(SRC).resize(1024, 1024, { kernel: 'lanczos3' }).flatten({ background: bg }).removeAlpha().png().toBuffer();
await sharp(icon).toFile('assets/icon-only.png');

// スプラッシュ: 無地の地色の中央に猫（画面の短辺の約 1/3）
const cat = await sharp(SRC).resize(900, 900, { kernel: 'lanczos3' }).flatten({ background: bg }).png().toBuffer();
for (const name of ['splash', 'splash-dark']) {
  await sharp({ create: { width: 2732, height: 2732, channels: 3, background: bg } })
    .composite([{ input: cat, gravity: 'center' }])
    .png()
    .toFile(`assets/${name}.png`);
}
