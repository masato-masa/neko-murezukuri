// アプリアイコン: クッションで ねむる 3 匹（ChatGPT の 絵）を 地の 上に 置く。  npm run icons
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');

const bg = (size, round) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff9ef"/><stop offset="1" stop-color="#f1e6d6"/></linearGradient></defs>` +
      (round ? `<rect width="${size}" height="${size}" fill="#f6f5ef"/><rect x="${size * 0.05}" y="${size * 0.05}" width="${size * 0.9}" height="${size * 0.9}" rx="${size * 0.22}" fill="url(#g)" stroke="#d9c9b4" stroke-width="${size * 0.02}"/>` : `<rect width="${size}" height="${size}" fill="url(#g)"/>`) +
      '</svg>',
  );

async function icon(size, name, { round, fill }) {
  const w = Math.round(size * fill);
  const herd = await sharp('src/art/herd-sleep.webp').resize({ width: w }).png().toBuffer();
  await sharp(bg(size, round)).composite([{ input: herd, gravity: 'centre' }]).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) await icon(size, name, { round: true, fill: 0.74 });
await icon(512, 'icon-maskable-512.png', { round: false, fill: 0.62 }); // 角を 切られても 猫が 入る（安全域 80%）
console.log('icons done');
