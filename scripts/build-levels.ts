// 面を 作って src/levels.json に 書く。  npm run levels   （引数 1〜8: そのワールドだけ → scripts/lv-w<n>.tmp.json / combine: 合わせて levels.json）
// 面の 番号（ワールド・面）→ 種 → 同じ 面。 盤を むれに わけ、ヒントを 外せるだけ 外して 唯一解に し、
// 「その ワールドで 使える 手筋だけで 解ける」ものを K 個 集めて、難しさが のぼり・でたらめ成功率が 下がらない ものを 重みで えらぶ。
import { readFileSync, writeFileSync } from 'node:fs';
import { R, RULE_BY_ID, RULES, WORLD_TEXT, puzOf, solveAll, type LevelDef } from '../src/logic.ts';
import { hash2, mulberry32 } from '../src/rng.ts';
import { attempt, why, type Cand } from './gen-core.ts';
import { PLAN } from './plan.ts';

const K = Number(process.env.K ?? 80);
const ODDS_W = Number(process.env.ODDS_W ?? 1.5);
const GROW = Number(process.env.GROW ?? 1.12); // 前の 面より これだけ 難しく したい（重み。条件では ない）
const NEWB = Number(process.env.NEWB ?? 0.6); // そのワールドの 新しい 手筋を つかう 面を このむ（重み）

const arg = process.argv[2] ?? '';
if (arg === 'combine') {
  const all = [1, 2, 3, 4, 5, 6, 7, 8].map((w) => JSON.parse(readFileSync(new URL(`./lv-w${w}.tmp.json`, import.meta.url), 'utf8')));
  writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(all));
  console.log('combined');
  process.exit(0);
}
const out: { name: string; levels: LevelDef[] }[] = [];
const seen = new Set<string>();
const t00 = Date.now();
for (let w = 0; w < PLAN.length; w++) {
  if (/^[1-8]$/.test(arg) && Number(arg) !== w + 1) continue;
  const pl = PLAN[w]!;
  const newRules = RULES.filter((r) => r.world === w && r.id !== R.SEP).map((r) => r.id);
  const levels: LevelDef[] = [];
  let prev = null as Cand | null;
  for (let j = 0; j < 5; j++) {
    const rnd = mulberry32(hash2(w * 10 + j + 1, 20261201));
    const cands: Cand[] = [];
    let tries = 0;
    const t0 = Date.now();
    while (cands.length < K && tries < Number(process.env.MAXTRIES ?? 6000)) {
      tries++;
      const a = attempt(w, j, pl, rnd);
      if (!a) continue;
      if (seen.has(a.def.sol + a.def.giv)) continue;
      cands.push(a);
    }
    if (!cands.length) throw new Error(`W${w + 1}-${j + 1} が 作れない（n=${pl.sizes[j]}）${JSON.stringify(why)}`);
    const same: boolean = !!prev && prev.def.n === pl.sizes[j];
    const hmin = Math.min(...cands.map((c) => c.hard));
    const cost = (c: Cand): number => {
      const nb = j > 0 && newRules.length && !c.def.use.some((r) => newRules.includes(r)) ? NEWB : 0;
      if (!prev) return nb + 0.7 * Math.log(c.hard / hmin);
      // 同じ ワールドの 中で でたらめ成功率が 前の 面より 上がらない ほうへ（重み。条件では ない）
      const inv = ODDS_W * Math.max(0, prev.odds - c.odds);
      const drop = 2 * Math.max(0, Math.log(prev.hard / c.hard)); // 難しさが 前の 面より 下がる のも 避ける
      const g = pl.ramp?.[j] ?? (same ? GROW : 1.2);
      const steep = 3 * Math.max(0, Math.log(c.hard / prev.hard) - Math.log(1.45)); // 急な 山（前の 1.45 倍より 上）を 避ける（重み）
      return nb + inv + drop + steep + Math.abs(Math.log(c.hard / (prev.hard * g)));
    };
    cands.sort((a, b) => cost(a) - cost(b));
    const pick = cands[0]!;
    seen.add(pick.def.sol + pick.def.giv);
    prev = pick;
    levels.push(pick.def);
    console.log(`${w + 1}-${j + 1} n=${pick.def.n} m=${pick.def.m} しきり=${pick.def.wall.length} ひも=${pick.def.link.length} ヒント=${pick.nGiv} 難=${pick.hard.toFixed(1)} 率=${pick.odds.toFixed(2)} tries=${tries} ${(Date.now() - t0) / 1000}s ${pick.def.use.map((r) => RULE_BY_ID[r]!.name).join(',')}`);
    const sols = solveAll(puzOf(pick.def), 2);
    if (sols.length !== 1 || sols[0] !== pick.def.sol) throw new Error(`解が ${sols.length} 個`);
  }
  out.push({ name: WORLD_TEXT[w]!.name, levels });
  if (/^[1-8]$/.test(arg)) writeFileSync(new URL(`./lv-w${arg}.tmp.json`, import.meta.url), JSON.stringify(out[0]));
}
if (!/^[1-8]$/.test(arg)) writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(out));
console.log('done', (Date.now() - t00) / 1000, 's', JSON.stringify(why));
