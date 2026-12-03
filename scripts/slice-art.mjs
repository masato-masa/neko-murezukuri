// ChatGPT に描かせた 透明 PNG のシートを、使う絵ごとに切り出す。  npm run art
//
// 生成物は 縁に 低アルファの ごみ（赤・黄の点）が のるので、アルファ >= 96 の
// 連結成分を 数えて、大きい成分だけ 残し、その近く（6px）の ほかは 透明に する。
// 矩形は シート上の 座標（目で 測った 値。シートを 描き直したら ここだけ 直す）。
// 出力は src/art/*.webp。盤に 出る 小さな絵は Vite の ?inline で base64 に 埋める。

import sharp from 'sharp';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';

const OUT = 'src/art';
const SHEET = 'assets-src/murezukuri-sheet1.png';
const COATS = 'assets-src/coats-sheet.png';
mkdirSync(OUT, { recursive: true });

const THR = 96;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

/** rect を切り、成分で 掃除して { data(RGBA), w, h } に（外接矩形で 詰める） */
async function cut(src, [l, t, w, h], { mode = 'largest', noGreen = false, minFrac = 0.004 } = {}) {
  const { data } = await sharp(src).extract({ left: l, top: t, width: w, height: h }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
    const green = noGreen && g > r + 4 && g > b + 12;
    if (green) data[i * 4 + 3] = 0; // 草は 近くの 画素ごと 消す
    m[i] = a >= THR && !green ? 1 : 0;
  }
  const lab = new Int32Array(w * h).fill(-1);
  const comps = [];
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    const id = comps.length;
    const q = [s];
    lab[s] = id;
    for (let k = 0; k < q.length; k++) {
      const p = q[k], px = p % w, py = (p / w) | 0;
      for (const [dx, dy] of N8) {
        const nx = px + dx, ny = py + dy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h && m[ny * w + nx] && lab[ny * w + nx] < 0) { lab[ny * w + nx] = id; q.push(ny * w + nx); }
      }
    }
    comps.push(q.length);
  }
  const big = Math.max(...comps);
  const keep = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (lab[i] >= 0 && (mode === 'largest' ? comps[lab[i]] === big : comps[lab[i]] >= Math.max(300, big * minFrac))) keep[i] = 1;
  // 6px だけ ふくらませた 範囲の 外を 透明に
  const R = 6;
  const near = new Uint8Array(w * h);
  const rows = new Uint8Array(w * h); // 横方向に ふくらませる
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++) { if (keep[y * w + x]) last = x; if (x - last <= R) rows[y * w + x] = 1; }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) { if (keep[y * w + x]) last = x; if (last - x <= R) rows[y * w + x] = 1; }
  }
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) { if (rows[y * w + x]) last = y; if (y - last <= R) near[y * w + x] = 1; }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) { if (rows[y * w + x]) last = y; if (last - y <= R) near[y * w + x] = 1; }
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) {
    if (!near[i]) { data[i * 4 + 3] = 0; continue; }
    if (keep[i]) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer();
  return { png, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const written = [];
const sizes = {};
async function save(name, part, longSide, { square = 0, scale } = {}) {
  const s = scale ?? longSide / Math.max(part.w, part.h);
  const w = Math.max(1, Math.round(part.w * s)), h = Math.max(1, Math.round(part.h * s));
  let img = sharp(part.png).resize(w, h, { kernel: 'lanczos3' });
  if (square) {
    const buf = await img.toBuffer();
    img = sharp({ create: { width: square, height: square, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: buf, gravity: 'centre' }]);
  }
  const file = `${OUT}/${name}.webp`;
  sizes[name] = square ? [square, square] : [w, h];
  await img.webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(file);
  written.push([name, statSync(file).size]);
}

// ---- むれ（寝る 3 匹・あわてる 3 匹） ----
await save('herd-sleep', await cut(SHEET, [10, 70, 640, 560], { mode: 'all' }), 560);
await save('herd-worry', await cut(SHEET, [660, 80, 570, 540], { mode: 'all' }), 380);

// ---- 盤の 記号 ----
await save('drop', await cut(SHEET, [802, 138, 58, 46]), 48);
await save('plank', await cut(SHEET, [700, 745, 100, 156], { noGreen: true }), 128);
await save('hole', await cut(SHEET, [745, 906, 262, 195], { noGreen: true }), 128);
await save('yarn', await cut(SHEET, [52, 760, 322, 330]), 128);
// ---- 飾り・クリア演出に 散らす もの ----
await save('teaser', await cut(SHEET, [455, 825, 200, 205]), 128);
await save('paw1', await cut(SHEET, [1075, 1040, 115, 110]), 96);
await save('paw2', await cut(SHEET, [920, 1090, 120, 115]), 96);
await save('grass', await cut(SHEET, [650, 1005, 200, 185], { noGreen: false }), 128);

// ---- 毛色の 顔（3 列 x 2 行）。6 枚で 共通の 縮尺・正方形の 中央 ----
const FACE = 128;
const faces = [];
for (let i = 0; i < 6; i++) faces.push(await cut(COATS, [(i % 3) * 512, Math.floor(i / 3) * 512, 512, 512], {}));
const scale = (FACE * 0.97) / Math.max(...faces.flatMap((p) => [p.w, p.h]));
for (let i = 0; i < 6; i++) await save(`face${i}`, faces[i], 0, { square: FACE, scale });

writeFileSync(`${OUT}/sizes.json`, JSON.stringify(sizes));
let total = 0;
for (const [n, s] of written) { total += s; console.log(n.padEnd(11), String(s).padStart(6), 'B'); }
console.log(`${written.length} 枚 / 合計 ${(total / 1024).toFixed(1)} KB`);
