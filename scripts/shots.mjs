// 375×667 の スクリーンショット（home / 遊びかた / 途中の 盤 / クリア）。見た目の 確認用。
//   node scripts/shots.mjs <url> <出力フォルダ> [面,面,…]
import { readFileSync, mkdirSync } from 'node:fs';
import { launch } from './pw.mjs';
const [url = 'http://localhost:5431', out = 'shots', list = '1-1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8'));
const levels = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])));
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
const errors = [];
pg.on('pageerror', (e) => errors.push(String(e)));
pg.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await pg.goto(`${url}/?mute#/`);
await pg.evaluate(() => { const d = {}; for (let w = 1; w <= 8; w++) for (let l = 1; l <= 5; l++) d[`${w}-${l}`] = { stars: 2 }; localStorage.setItem('murezukuri:v1', JSON.stringify(d)); localStorage.removeItem('murezukuri:save:v1'); });
await pg.reload();
await pg.waitForTimeout(800);
await pg.screenshot({ path: `${out}/home.png` });
for (const id of list.split(',')) {
  const l = levels[id];
  await pg.goto(`${url}/?mute#/play/${id}`);
  await pg.reload();
  await pg.waitForSelector('.board');
  await pg.waitForTimeout(500);
  const g = await pg.evaluate(() => { const bd = document.querySelector('.board'), r = bd.getBoundingClientRect(); return { x: r.left + +bd.dataset.gx, y: r.top + +bd.dataset.gy, t: +bd.dataset.t, w: r.width }; });
  const n = l.n;
  const fill = async (vs, from, to) => {
    let k = 0;
    for (const v of vs) {
      await pg.tap(`.digit-btn[data-brush="${v}"]`);
      for (let i = 0; i < n * n; i++) {
        if (l.sol[i] !== String(v) || l.giv[i] !== '.') continue;
        if (k++ < from || k > to) continue;
        await pg.touchscreen.tap(g.x + ((i % n) + 0.5) * g.t, g.y + (Math.floor(i / n) + 0.5) * g.t);
      }
    }
  };
  const vs = Array.from({ length: l.m }, (_, i) => i + 1);
  const total = [...l.sol].filter((c, i) => c !== '#' && l.giv[i] === '.').length;
  await fill(vs, 0, total - 1);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: `${out}/mid-${id}.png` });
  await fill(vs, total - 1, 1e9);
  // 途中（あふれ顔を ひとつ 見せる: 先頭の あきマスの となりに まちがいを 置かず、クリア 直前で 撮る）
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${out}/clear-${id}.png` });
  await pg.waitForTimeout(1800);
  await pg.screenshot({ path: `${out}/clear-${id}-late.png` });
}
await pg.goto(`${url}/?mute#/play/${list.split(',')[0]}`);
await pg.reload();
await pg.waitForSelector('.board');
await pg.tap('.help-btn, [aria-label="あそびかた"], [aria-label="ヘルプ"]').catch(() => {});
await pg.waitForTimeout(600);
await pg.screenshot({ path: `${out}/help.png` });
console.log(errors.length ? `error: ${errors.join(' / ')}` : 'error なし');
await b.close();
