// 面を 作って src/levels.json に 書く。  npm run levels   （引数 1〜8: そのワールドだけ → scripts/lv-w<n>.tmp.json / combine: 合わせて levels.json）
// 面の 番号（ワールド・面）→ 種 → 同じ 面。 盤を むれに わけ、ヒントを 外せるだけ 外して 唯一解に し、
// 「その ワールドで 使える 手筋だけで 解ける」ものを K 個 集めて、難しさが のぼり・でたらめ成功率が 下がらない ものを 重みで えらぶ。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { R, RULE_BY_ID, RULES, WORLD_TEXT, puzOf, solveAll, type LevelDef } from '../src/logic.ts';
import { hash2, mulberry32 } from '../src/rng.ts';
import { attempt, why, type Cand } from './gen-core.ts';
import { PLAN } from './plan.ts';
import { solveB } from './solve-b.ts';

const K = Number(process.env.K ?? 80);
const ODDS_W = Number(process.env.ODDS_W ?? 1.5);
const GROW = Number(process.env.GROW ?? 1.12); // 前の 面より これだけ 難しく したい（重み。条件では ない）
const NEWB = Number(process.env.NEWB ?? 0.6); // そのワールドの 新しい 手筋を つかう 面を このむ（重み）

const arg = process.argv[2] ?? '';
if (arg === 'combine') {
  const all = Array.from({ length: PLAN.length }, (_, i) => i + 1).map((w) => JSON.parse(readFileSync(new URL(`./lv-w${w}.tmp.json`, import.meta.url), 'utf8')));
  writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(all));
  console.log('combined');
  process.exit(0);
}
const out: { name: string; levels: LevelDef[] }[] = [];
const t00 = Date.now();
const STEP = Number(process.env.STEP ?? 3.5); // でたらめ成功率（-log10）が 前の 面より これ以上 上がると 急な 山（重み）
const HT = Number(process.env.HT ?? 2);
const OT = Number(process.env.OT ?? 0.4);
const JUMP = Number(process.env.JUMP ?? 2.5);
const cacheOf = (w: number): URL => new URL(`./pool-w${w + 1}.tmp.json`, import.meta.url);
for (let w = 0; w < PLAN.length; w++) {
  if (/^\d+$/.test(arg) && Number(arg) !== w + 1) continue;
  const pl = PLAN[w]!;
  const newRules = RULES.filter((r) => r.world === w && r.id !== R.SEP).map((r) => r.id);
  // 1. 候補を 面ごとに あつめる（面の 番号から きまる 乱数。選ぶ ほうとは 独立）。POOL=1 なら 前に あつめた ものを つかう（調整用）
  let pools: Cand[][];
  if (process.env.POOL && existsSync(cacheOf(w))) pools = JSON.parse(readFileSync(cacheOf(w), 'utf8'));
  else {
    pools = [];
    for (let j = 0; j < 5; j++) {
      const rnd = mulberry32(hash2(w * 10 + j + 1, 20261201));
      const cands: Cand[] = [];
      const seen = new Set<string>();
      let tries = 0;
      const t0 = Date.now();
      while (cands.length < K && tries < Number(process.env.MAXTRIES ?? 6000)) {
        tries++;
        const a = attempt(w, j, pl, rnd);
        if (!a) continue;
        if (seen.has(a.def.sol + a.def.giv)) continue;
        // 独立実装 B でも解が 1 つだけの盤だけ（しきりをまたいで同じ数が入る別解がある盤を除く）
        if (solveB(a.def, 2).length !== 1) continue;
        seen.add(a.def.sol + a.def.giv);
        cands.push(a);
      }
      if (!cands.length) throw new Error(`W${w + 1}-${j + 1} が 作れない（n=${pl.sizes[j]}）${JSON.stringify(why)}`);
      console.log(`  pool ${w + 1}-${j + 1} ${cands.length} 個 tries=${tries} ${(Date.now() - t0) / 1000}s`);
      pools.push(cands);
    }
    writeFileSync(cacheOf(w), JSON.stringify(pools));
  }
  // 2. 5 面ぶんを まとめて えらぶ（前の 面との つながりの 重みの 合計が 最も 小さい 並び。動的計画法。決定的）
  const node = (j: number, c: Cand): number => {
    const nb = j > 0 && newRules.length && !c.def.use.some((r) => newRules.includes(r)) ? NEWB : 0;
    const tg = (pl.hardT ? HT * Math.abs(Math.log(c.hard / pl.hardT[j]!)) : 0) + (pl.oddsT ? OT * Math.abs(c.odds - pl.oddsT[j]!) : 0);
    return nb + tg + (j === 0 && !pl.hardT ? 0.7 * Math.log(c.hard / Math.min(...pools[0]!.map((x) => x.hard))) : 0);
  };
  const trans = (j: number, prev: Cand, c: Cand): number => {
    const same = prev.def.n === pl.sizes[j]!;
    const d = c.odds - prev.odds;
    const inv = ODDS_W * Math.max(0, -d); // でたらめ成功率が 前の 面より 下がる のを 避ける
    const jump = JUMP * Math.max(0, d - STEP); // 急な 山を 避ける
    const drop = 2 * Math.max(0, Math.log(prev.hard / c.hard)); // 難しさが 前の 面より 下がる のも 避ける
    const g = pl.ramp?.[j] ?? (same ? GROW : 1.2);
    const steep = 3 * Math.max(0, Math.log(c.hard / prev.hard) - Math.log(1.45)); // 急な 山（前の 1.45 倍より 上）を 避ける
    return inv + jump + drop + steep + Math.abs(Math.log(c.hard / (prev.hard * g)));
  };
  const best: number[][] = [];
  const from: number[][] = [];
  for (let j = 0; j < 5; j++) {
    best.push([]);
    from.push([]);
    pools[j]!.forEach((c, i) => {
      if (j === 0) {
        best[j]!.push(node(0, c));
        from[j]!.push(-1);
        return;
      }
      let bv = Infinity;
      let bi = -1;
      pools[j - 1]!.forEach((pc, k) => {
        const v = best[j - 1]![k]! + trans(j, pc, c);
        if (v < bv) {
          bv = v;
          bi = k;
        }
      });
      best[j]!.push(bv + node(j, c));
      from[j]!.push(bi);
    });
  }
  let idx = best[4]!.indexOf(Math.min(...best[4]!));
  const picks: Cand[] = [];
  for (let j = 4; j >= 0; j--) {
    picks.unshift(pools[j]![idx]!);
    idx = from[j]![idx]!;
  }
  const levels: LevelDef[] = [];
  picks.forEach((pick, j) => {
    levels.push(pick.def);
    console.log(`${w + 1}-${j + 1} n=${pick.def.n} m=${pick.def.m} しきり=${pick.def.wall.length} ひも=${pick.def.link.length} ヒント=${pick.nGiv} 難=${pick.hard.toFixed(1)} 率=${pick.odds.toFixed(2)} ${pick.def.use.map((r) => RULE_BY_ID[r]!.name).join(',')}`);
    const sols = solveAll(puzOf(pick.def), 2);
    if (sols.length !== 1 || sols[0] !== pick.def.sol) throw new Error(`解が ${sols.length} 個`);
  });
  out.push({ name: WORLD_TEXT[w]!.name, levels });
  if (/^\d+$/.test(arg)) writeFileSync(new URL(`./lv-w${arg}.tmp.json`, import.meta.url), JSON.stringify(out[0]));
}
if (!/^\d+$/.test(arg)) writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(out));
console.log('done', (Date.now() - t00) / 1000, 's', JSON.stringify(why));
