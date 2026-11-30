// タッチ判定（src/ui/touch.ts）を 画面なしで 大量に 測る（常設）。  npm run touchsim
// ぶれモデル（仮定）: 狙いの ずれ z0 ~ N(0, σ²)、そのあと 6 歩で AR(1)（ρ=0.8、定常 σ）に ゆれて 離す。
//   タップ: マスの まんなかを 狙って タップ → そのマスだけが ブラシ（数字）に なったか（誤爆 = 別の マスが 変わった、不発 = 何も 変わらない）
//   ドラッグ: 同じ 行の 4 マスを 左から 右へ なぞる→ ちょうど その 4 マスだけが 塗られたか
// 素朴な 方式（?naive 相当）と 今の 方式を 同じ 乱数で くらべる。
import { Stroke, TUNES, type Env } from '../src/ui/touch.ts';

const mulberry = (a: number) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const N = Number(process.env.N ?? 20000);

function run(tuneName: string, sigma: number, kind: 'tap' | 'drag', n: number, t: number): { ok: number; wrong: number; none: number } {
  const r = mulberry(1234 + sigma * 7);
  const res = { ok: 0, wrong: 0, none: 0 };
  for (let a = 0; a < N; a++) {
    const st = new Int8Array(n * n);
    const fixed = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) fixed[i] = r() < 0.4 ? 1 : 0; // ヒントの 数字・あな（さわれない）
    const B = 1; // 数字 1 で 測る
    const env: Env = { t, n, brush: B, editable: (i) => !fixed[i],  get: (i) => st[i]!, set: (i, v) => void (st[i] = v), tune: { ...TUNES[tuneName.split('+')[0]!]!, ...(process.env.TUNE ? JSON.parse(process.env.TUNE) : {}), ...(tuneName.includes('+') ? JSON.parse(tuneName.split('+')[1]!) : {}) } };
    const rho = 0.8;
    const k = Math.sqrt(1 - rho * rho);
    let zx = gauss(r) * sigma;
    let zy = gauss(r) * sigma;
    let want: number[];
    let pts: [number, number][];
    if (kind === 'tap') {
      let i = Math.floor(r() * n * n);
      while (fixed[i]) i = Math.floor(r() * n * n);
      const cx = ((i % n) + 0.5) * t;
      const cy = (Math.floor(i / n) + 0.5) * t;
      want = [i];
      pts = [[cx, cy], ...Array.from({ length: 6 }, () => [cx, cy] as [number, number])];
    } else {
      let row = 0;
      let c0 = 0;
      for (let g = 0; g < 50; g++) {
        row = Math.floor(r() * n);
        c0 = Math.floor(r() * (n - 3));
        if (![0, 1, 2, 3].some((q) => fixed[row * n + c0 + q])) break;
        if (g === 49) for (let q = 0; q < 4; q++) fixed[row * n + c0 + q] = 0; // 空きが なければ 空ける
      }
      want = [0, 1, 2, 3].map((q) => row * n + c0 + q);
      const x0 = (c0 + 0.5) * t;
      const x1 = (c0 + 3.5) * t;
      const cy = (row + 0.5) * t;
      pts = Array.from({ length: 9 }, (_, q) => [x0 + ((x1 - x0) * q) / 8, cy] as [number, number]);
    }
    const s = new Stroke(env, pts[0]![0] + zx, pts[0]![1] + zy);
    let last: [number, number] = [pts[0]![0] + zx, pts[0]![1] + zy];
    for (const [px, py] of pts.slice(1)) {
      zx = rho * zx + k * sigma * gauss(r);
      zy = rho * zy + k * sigma * gauss(r);
      last = [px + zx, py + zy];
      s.move(last[0], last[1]);
    }
    const tap = s.up(last[0], last[1]);
    if (tap >= 0) st[tap] = st[tap] === B ? 0 : B;
    const got = Array.from(st, (v, i) => (v === B ? i : -1)).filter((i) => i >= 0);
    if (got.length === want.length && got.every((v, q) => v === want[q])) res.ok++;
    else if (!got.length) res.none++;
    else res.wrong++;
  }
  return res;
}
// 盤の 大きさ別（幅 320px の 画面で ゲームが 選ぶ マスの 大きさ。layout は game.ts と 同じ式）
const SIZES = (process.env.SIZES ?? '5,6,7,8').split(',').map(Number);
// layout は game.ts と 同じ式: t = floor((幅 - 2×PAD) / n)、最大 62px
const tOf = (n: number): number => Number(process.env.T) || Math.min(Number(process.env.MAXT ?? 62), Math.floor((Number(process.env.W ?? 318) - 8) / n));
const modes = (process.env.MODES ?? 'new').split(',');
console.log(`${N} 回ずつ（σ = 指の ぶれ px）`);
console.log('操作 | 盤 | t | σ | 方式 | 成功 % | 誤爆 % | 不発 %');
for (const kind of ['tap', 'drag'] as const)
  for (const n of SIZES)
    for (const sigma of [5, 7])
      for (const name of modes) {
        const x = run(name, sigma, kind, n, tOf(n));
        const f = (v: number): string => ((100 * v) / N).toFixed(1);
        console.log(`${kind === 'tap' ? 'タップ' : 'なぞり'} | ${n}×${n} | ${tOf(n)} | ${sigma} | ${name} | ${f(x.ok)} | ${f(x.wrong)} | ${f(x.none)}`);
      }

// ---- 数字ボタン（320px 幅・ボタン m+1 個を 1 行に）。狙い = ボタンの まんなか。
//   前 = 指を はなした 点が ボタンの 中に あれば 押せる（click の 素朴な 近似。すきまは 不発）
//   後 = 触って いる あいだの 重心に いちばん 近い ボタン（src/ui/screens/game.ts の onDigUp と 同じ 規則）
console.log('\n数字ボタン | ボタン数 | 幅 | σ | 方式 | 成功 % | 誤 % | 不発 %');
for (const m of [5, 6, 7, 8, 9])
  for (const sigma of [5, 7])
    for (const mode of ['前', '後'] as const) {
      const c = m + 1;
      const W = (316 - 3 * (c - 1)) / c;
      const H = 44;
      const r = mulberry(4321 + sigma * 11 + m);
      const res = { ok: 0, wrong: 0, none: 0 };
      for (let a = 0; a < N; a++) {
        const tg = Math.floor(r() * c);
        const cx = 2 + tg * (W + 3) + W / 2;
        const cy = H / 2;
        const rho = 0.8;
        const k = Math.sqrt(1 - rho * rho);
        let zx = gauss(r) * sigma;
        let zy = gauss(r) * sigma;
        let sx = cx + zx;
        let sy = cy + zy;
        let cnt = 1;
        let lx = sx;
        let ly = sy;
        for (let q = 0; q < 6; q++) {
          zx = rho * zx + k * sigma * gauss(r);
          zy = rho * zy + k * sigma * gauss(r);
          lx = cx + zx;
          ly = cy + zy;
          sx += lx;
          sy += ly;
          cnt++;
        }
        let pick = -1;
        if (mode === '前') {
          for (let b = 0; b < c; b++) {
            const l = 2 + b * (W + 3);
            if (lx >= l && lx <= l + W && ly >= 0 && ly <= H) pick = b;
          }
        } else {
          let bd = 22;
          const mx = sx / cnt;
          const my = sy / cnt;
          for (let b = 0; b < c; b++) {
            const l = 2 + b * (W + 3);
            const d = Math.hypot(Math.max(l - mx, 0, mx - (l + W)), Math.max(0 - my, 0, my - H)) + Math.abs(mx - (l + W / 2)) * 0.001;
            if (d < bd) {
              bd = d;
              pick = b;
            }
          }
        }
        if (pick === tg) res.ok++;
        else if (pick < 0) res.none++;
        else res.wrong++;
      }
      const f = (v: number): string => ((100 * v) / N).toFixed(1);
      console.log(`数字ボタン | ${c} | ${W.toFixed(0)}px | ${sigma} | ${mode} | ${f(res.ok)} | ${f(res.wrong)} | ${f(res.none)}`);
    }
