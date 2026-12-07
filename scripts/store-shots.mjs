// 【ストア用スクショ】公開版（または dev / vite preview）で 各ワールドの 1 面目と 最終面を、320×568 の タッチ（touchscreen.tap）だけで クリアする。
//   node scripts/touch-clear.mjs <url> [面,面,…]   既定: 1-1,1-5,2-1,2-5,…,8-1,8-5
// 数字ボタンを えらんで、その 数字の マスを 1 つずつ、まんなかを タップして 入れる（ヒントの マスは とばす）。
import { readFileSync, mkdirSync } from 'node:fs';
import { launch } from './pw.mjs';
const [url = 'http://localhost:5431', list, out = 'store/screenshots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8'));
const levels = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])));
const ids = list ? list.split(',') : [1, 2, 3, 4, 5, 6, 7, 8].flatMap((w) => [`${w}-1`, `${w}-5`]);
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const pg = await ctx.newPage();
const errors = [];
pg.on('pageerror', (e) => errors.push(String(e)));
await pg.goto(`${url}/?mute#/`);
await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1200);
await pg.screenshot({ path: `${out}/01-home.png` });
await pg.evaluate(() => { const d = {}; for (let w = 1; w <= 8; w++) for (let l = 1; l <= 5; l++) d[`${w}-${l}`] = { stars: 1 }; localStorage.setItem('murezukuri:v1', JSON.stringify(d)); localStorage.removeItem('murezukuri:save:v1'); });
await pg.reload(); await pg.waitForTimeout(900);
await pg.goto(`${url}/?mute#/select`); await pg.waitForTimeout(700);
await pg.screenshot({ path: `${out}/02-select.png` });
let pass = 0;
for (const id of ids) {
  const l = levels[id];
  await pg.goto(`${url}/?mute#/play/${id}`);
  await pg.reload();
  await pg.waitForSelector('.board');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${out}/play-${id}-start.png` });
  const g = await pg.evaluate(() => { const bd = document.querySelector('.board'), r = bd.getBoundingClientRect(); return { x: r.left + +bd.dataset.gx, y: r.top + +bd.dataset.gy, t: +bd.dataset.t, w: r.width, vw: innerWidth }; });
  const n = l.n;
  const t0 = Date.now();
  for (let v = 1; v <= l.m; v++) {
    await pg.tap(`.digit-btn[data-brush="${v}"]`);
    for (let i = 0; i < n * n; i++) {
      if (l.sol[i] !== String(v) || l.giv[i] !== '.') continue;
      await pg.touchscreen.tap(g.x + ((i % n) + 0.5) * g.t, g.y + (Math.floor(i / n) + 0.5) * g.t);
    }
  }
  await pg.waitForSelector('.game-message:not([hidden])', { timeout: 6000 }).catch(() => {});
  const done = await pg.evaluate(() => !document.querySelector('.game-message').hidden);
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: `${out}/clear-${id}.png` });
  const stars = await pg.evaluate(() => document.querySelector('.message-rank')?.textContent ?? '');
  if (done) pass++;
  console.log(`${id} ${done ? 'クリア' : '×未クリア'} ${stars} ${Date.now() - t0}ms 盤幅${Math.round(g.w)}/${g.vw}`);
}
console.log(`${pass}/${ids.length}`, errors.length ? `pageerror: ${errors.join(' / ')}` : 'pageerror なし');
await b.close();
process.exit(pass === ids.length && !errors.length ? 0 : 1);
