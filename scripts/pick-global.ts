// 41〜100 面目（グループ 9〜20）を 通して 選びなおす（動的計画法。決定的）。 npm run levels の あと:  node --experimental-strip-types scripts/pick-global.ts
// グループごとに 選ぶと グループの つなぎ目で 難しさが 戻るので、60 面ぶんの 候補（pool-w9〜20.tmp.json）から 通しで えらぶ。
// 書き出し: scripts/lv-w9〜20.tmp.json（その あと combine）。
import { readFileSync, writeFileSync } from 'node:fs';
import { WORLD_TEXT, type LevelDef } from '../src/logic.ts';
import type { Cand } from './gen-core.ts';
import { PLAN, hardCurve, oddsCurve } from './plan.ts';

const HT = 2;
const OT = Number(process.env.OT ?? 1.2);
const all: Cand[] = [];
for (let g = 8; g < 20; g++) {
  const p = JSON.parse(readFileSync(new URL(`./pool-w${g + 1}.tmp.json`, import.meta.url), 'utf8')) as Cand[][];
  for (const x of p) all.push(...x);
}
const L0 = 41;
const hT = (i: number): number => hardCurve(L0 + i);
const oT = (i: number): number => oddsCurve(L0 + i);
const node = (i: number, c: Cand): number => HT * Math.abs(Math.log(c.hard / hT(i))) + OT * Math.abs(c.odds - oT(i));
// 全グループの 候補を 持ちより、面の 位置ごとに 合う ものを 取る（しきり・ひもの 数は その 位置の 上限 以下、あなの 数は 同じ）
const pools: Cand[][] = [];
const ban: Set<string>[] = Array.from({ length: 60 }, () => new Set<string>()); // 位置ごとに 使わない 正解の 配置（同じ 盤の 重複を 避ける）
const buildPools = (): void => {
for (let i = 0; i < 60; i++) {
  const g = 8 + Math.floor(i / 5);
  const j = i % 5;
  const pl = PLAN[g]!;
  const ok = all.filter((c) => c.def.wall.length <= pl.wall0![j]! && c.def.link.length <= pl.link0![j]! && c.hard >= hT(i) * 0.85 && c.hard <= hT(i) * 1.08);
  ok.sort((a, b) => node(i, a) - node(i, b) || (a.def.sol + a.def.giv < b.def.sol + b.def.giv ? -1 : 1));
  const top: Cand[] = [];
  for (const c of ok) {
    if (ban[i]!.has(c.def.sol)) continue;
    top.push({ ...c, def: { ...c.def, id: `${g + 1}-${j + 1}` } });
    if (top.length >= 150) break;
  }
  if (!top.length) throw new Error(`位置 ${i + 41} に 合う 候補が ない`);
  pools[i] = top;
}
};
const trans = (prev: Cand, c: Cand): number => {
  const d = Math.log(c.hard / prev.hard);
  return (prev.def.sol === c.def.sol ? 1000 : 0) + 8 * Math.max(0, -d - 0.02) + 3 * Math.max(0, d - 0.25) + 8 * Math.max(0, prev.odds - c.odds - 0.1) + 0.5 * Math.max(0, c.odds - prev.odds - 1.5);
};
const solve = (): Cand[] => {
const best: number[][] = [];
const from: number[][] = [];
pools.forEach((pool, i) => {
  best.push([]);
  from.push([]);
  pool.forEach((c) => {
    if (i === 0) {
      best[i]!.push(node(0, c) + trans({ hard: 26.4, odds: 15.05, def: { sol: '' } } as Cand, c));
      from[i]!.push(-1);
      return;
    }
    let bv = Infinity;
    let bi = -1;
    pools[i - 1]!.forEach((pc, k) => {
      const v = best[i - 1]![k]! + trans(pc, c);
      if (v < bv) {
        bv = v;
        bi = k;
      }
    });
    best[i]!.push(bv + node(i, c));
    from[i]!.push(bi);
  });
});
let idx = best[59]!.indexOf(Math.min(...best[59]!));
const picks: Cand[] = [];
for (let i = 59; i >= 0; i--) {
  picks.unshift(pools[i]![idx]!);
  idx = from[i]![idx]!;
}
return picks;
};
let picks: Cand[] = [];
for (let round = 0; round < 200; round++) {
  buildPools();
  picks = solve();
  const where = new Map<string, number>();
  let dup = 0;
  picks.forEach((c, i) => {
    const k = c.def.sol;
    if (where.has(k)) {
      ban[i]!.add(k);
      dup++;
    } else where.set(k, i);
  });
  if (!dup) break;
}
for (let g = 8; g < 20; g++) {
  const levels = picks.slice((g - 8) * 5, (g - 8) * 5 + 5).map((c) => c.def);
  writeFileSync(new URL(`./lv-w${g + 1}.tmp.json`, import.meta.url), JSON.stringify({ name: WORLD_TEXT[g]!.name, levels }));
}
console.log(picks.map((c, i) => `${L0 + i}:${c.hard.toFixed(1)}/${c.odds.toFixed(1)}`).join(' '));
void PLAN;
