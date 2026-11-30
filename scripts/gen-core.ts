// 面の 候補を 1 つ 作る（build-levels が つかう）。決定的: 乱数は 面の 番号から きまる。
//   1. あなを あけて、のこりを 数字の 大きさの むれに わける（となりあう むれは 大きさが ちがう）
//   2. しきり（むれの さかい）・ひも（むれの 中）の 候補を おく
//   3. ヒントの 数字・しきり・ひもを 1 つずつ 外してみて、手筋だけで 解ける あいだは 外す（外せないものだけが のこる）
//   4. ワールドで 使える 手筋だけで 解ける・必須の 手筋 / 要素を 確かめる
import { R, edgeId, hintFor, humanSolve, levelAllow, puzOf, randomLog10, solveAll, type LevelDef } from '../src/logic.ts';
import type { Plan } from './plan.ts';
import { hardOf } from './hard.ts';

export const why: Record<string, number> = {};
const no = (key: string): null => {
  why[key] = (why[key] ?? 0) + 1;
  return null;
};

const pickW = (w: number[], max: number, rnd: () => number): number => {
  let tot = 0;
  for (let i = 0; i < Math.min(max, w.length); i++) tot += w[i]!;
  let r = rnd() * tot;
  for (let i = 0; i < Math.min(max, w.length); i++) {
    r -= w[i]!;
    if (r <= 0) return i + 1;
  }
  return 1;
};

/** あな以外を つながった むれに わける。region[c] = むれの 番号（あなは -1）。となりあう むれは 大きさが ちがう ものだけ。 */
export function randomPartition(n: number, holes: Set<number>, maxV: number, sizeW: number[], rnd: () => number): { region: Int16Array; size: number[] } | null {
  const N = n * n;
  const region = new Int16Array(N).fill(-2);
  for (const h of holes) region[h] = -1;
  const nb = (c: number): number[] => {
    const o: number[] = [];
    if (c >= n) o.push(c - n);
    if (c + n < N) o.push(c + n);
    if (c % n) o.push(c - 1);
    if (c % n < n - 1) o.push(c + 1);
    return o;
  };
  const size: number[] = [];
  for (let guard = 0; guard < N; guard++) {
    // あいている マスの うち、あいた となりが いちばん 少ない ところから はじめる（すみっこを 先に）
    let best: number[] = [];
    let bf = 9;
    for (let c = 0; c < N; c++) {
      if (region[c] !== -2) continue;
      const f = nb(c).filter((y) => region[y] === -2).length;
      if (f < bf) {
        bf = f;
        best = [c];
      } else if (f === bf) best.push(c);
    }
    if (!best.length) break;
    const s = best[Math.floor(rnd() * best.length)]!;
    const target = pickW(sizeW, maxV, rnd);
    const id = size.length;
    const cs = [s];
    region[s] = id;
    while (cs.length < target) {
      const fr: number[] = [];
      for (const c of cs) for (const y of nb(c)) if (region[y] === -2) fr.push(y);
      if (!fr.length) break;
      // あいた となりが 少ない マスを このんで 広げる（すきまを のこさない）
      const ws = fr.map((y) => 1 / (1 + nb(y).filter((z) => region[z] === -2).length));
      let tot = 0;
      for (const x of ws) tot += x;
      let r = rnd() * tot;
      let k = 0;
      for (; k < ws.length - 1; k++) {
        r -= ws[k]!;
        if (r <= 0) break;
      }
      region[fr[k]!] = id;
      cs.push(fr[k]!);
    }
    size.push(cs.length);
  }
  if (region.some((x) => x === -2)) return null;
  // となりあう むれが 同じ 大きさに ならないよう、境目の マスを 動かして なおす（山のぼり）
  const sizes = (): Map<number, number> => {
    const m = new Map<number, number>();
    for (let c = 0; c < N; c++) if (region[c]! >= 0) m.set(region[c]!, (m.get(region[c]!) ?? 0) + 1);
    return m;
  };
  const conflicts = (): number => {
    const sz = sizes();
    let k = 0;
    for (let c = 0; c < N; c++) {
      if (region[c]! < 0) continue;
      for (const y of [c % n < n - 1 ? c + 1 : -1, c + n < N ? c + n : -1]) if (y >= 0 && region[y]! >= 0 && region[y] !== region[c] && sz.get(region[y]!) === sz.get(region[c]!)) k++;
    }
    return k;
  };
  const connectedWithout = (id: number, skip: number): boolean => {
    const cs: number[] = [];
    for (let c = 0; c < N; c++) if (region[c] === id && c !== skip) cs.push(c);
    if (!cs.length) return false;
    const seen = new Set<number>([cs[0]!]);
    const q = [cs[0]!];
    for (let i = 0; i < q.length; i++) for (const y of nb(q[i]!)) if (y !== skip && region[y] === id && !seen.has(y)) {
      seen.add(y);
      q.push(y);
    }
    return seen.size === cs.length;
  };
  let cur = conflicts();
  let nextId = Math.max(...Array.from(region)) + 1;
  for (let it = 0; it < 1500 && cur > 0; it++) {
    const c = Math.floor(rnd() * N);
    if (region[c]! < 0) continue;
    const sz = sizes();
    const A = region[c]!;
    if (sz.get(A)! < 2 || !connectedWithout(A, c)) continue;
    const opts = nb(c).filter((y) => region[y]! >= 0 && region[y] !== A && sz.get(region[y]!)! < maxV);
    const toNew = rnd() < 0.15;
    if (!opts.length && !toNew) continue;
    const to = toNew ? nextId : region[opts[Math.floor(rnd() * opts.length)]!]!;
    region[c] = to;
    const k = conflicts();
    if (k <= cur) {
      cur = k;
      if (toNew) nextId++;
    } else region[c] = A;
  }
  if (cur > 0) return null;
  // 番号を つめる
  const ids = [...new Set(Array.from(region).filter((x) => x >= 0))];
  const remap = new Map(ids.map((x, i) => [x, i]));
  for (let c = 0; c < N; c++) if (region[c]! >= 0) region[c] = remap.get(region[c]!)!;
  const sz2 = sizes();
  const size2 = ids.map((_, i) => sz2.get(i)!);
  if (size2.some((s) => s > maxV)) return null;
  return { region, size: size2 };
}

export interface Cand {
  def: LevelDef;
  hard: number;
  odds: number;
  nGiv: number;
}
export const givCount = (d: LevelDef): number => [...d.giv].filter((c) => c !== '.' && c !== '#').length;

export function attempt(w: number, j: number, pl: Plan, rnd: () => number): Cand | null {
  const n = pl.sizes[j]!;
  const N = n * n;
  const maxV = pl.maxV[j]!;
  // あな
  const holes = new Set<number>();
  const nh = pl.holes?.[j] ?? 0;
  while (holes.size < nh) holes.add(Math.floor(rnd() * N));
  const part = randomPartition(n, holes, maxV, pl.sizeW ?? [2, 3, 3, 2, 1], rnd);
  if (!part) return no('partition');
  const { region, size } = part;
  const m = Math.max(...size);
  if (m < (pl.minV?.[j] ?? Math.min(maxV, 3))) return no('small-max');
  if (m < maxV - 1 && maxV > 3) return no('max-too-small');
  const solArr = Array.from({ length: N }, (_, i) => (region[i]! < 0 ? '#' : String(size[region[i]!]!)));
  const sol = solArr.join('');
  // しきり・ひもの 候補
  const wallC: number[] = [];
  const linkC: number[] = [];
  for (let i = 0; i < N; i++) {
    if (region[i]! < 0) continue;
    for (const j2 of [i % n < n - 1 ? i + 1 : -1, i + n < N ? i + n : -1]) {
      if (j2 < 0 || region[j2]! < 0) continue;
      (region[j2] !== region[i] ? wallC : linkC).push(edgeId(n, i, j2));
    }
  }
  const shuffle = <T>(a: T[]): T[] => {
    for (let i = a.length - 1; i > 0; i--) {
      const k = Math.floor(rnd() * (i + 1));
      [a[i], a[k]] = [a[k]!, a[i]!];
    }
    return a;
  };
  const wall0 = shuffle(wallC).slice(0, pl.wall0?.[j] ?? 0);
  const link0 = shuffle(linkC).slice(0, pl.link0?.[j] ?? 0);
  let def: LevelDef = { id: `${w + 1}-${j + 1}`, n, m, sol, giv: solArr.map((ch) => ch).join(''), wall: wall0, link: link0, use: [] };
  const allow = levelAllow(w, j);
  const base = allow & ~(1 << R.TRY);
  const solved = (d: LevelDef, a: number): boolean => humanSolve(puzOf(d), a).solved;
  if (!solved(def, base)) return no('full-unsolved');
  // 外してみる（ヒントの 数字・しきり・ひも を まぜて ランダムな 順）
  type Item = { k: 'g' | 'w' | 'l'; i: number };
  const items: Item[] = [
    ...Array.from({ length: N }, (_, i) => i).filter((i) => region[i]! >= 0).map((i): Item => ({ k: 'g', i })),
    ...wall0.map((e): Item => ({ k: 'w', i: e })),
    ...link0.map((e): Item => ({ k: 'l', i: e })),
  ];
  shuffle(items);
  const without = (d: LevelDef, it: Item): LevelDef => {
    if (it.k === 'g') {
      const g = d.giv.split('');
      g[it.i] = '.';
      return { ...d, giv: g.join('') };
    }
    if (it.k === 'w') return { ...d, wall: d.wall.filter((e) => e !== it.i) };
    return { ...d, link: d.link.filter((e) => e !== it.i) };
  };
  const rmW = pl.rmW ?? 0.5;
  const rmG = (pl.rmJ?.[j] ?? pl.rm) - (pl.rmSpread ?? 0.12) * rnd(); // ヒントの 数字を 外す 確率（面ごとに ばらつかせて、でたらめ成功率の 候補の はばを ひろげる）
  for (const it of items) {
    if (rnd() > (it.k === 'g' ? rmG : rmW)) continue;
    const t = without(def, it);
    if (solved(t, base)) def = t;
  }
  // ためしてみるが 使える 面: すこしだけ さらに 外してみる
  if (on(allow, R.TRY) && pl.tryRm) {
    const gs = shuffle(Array.from({ length: N }, (_, i) => i).filter((i) => def.giv[i] !== '.' && def.giv[i] !== '#'));
    let tries = 0;
    for (const i of gs) {
      if (tries++ >= pl.tryRm) break;
      const t = without(def, { k: 'g', i });
      if (solved(t, allow)) def = t;
    }
  }
  if (def.wall.length < (pl.wallMin ?? 0)) return no('few-walls');
  if (def.link.length < (pl.linkMin ?? 0)) return no('few-links');
  if (pl.sizes[j] && j === 0 && pl.teach === 'walls' && humanSolve(puzOf(def, { walls: true }), allow).solved) return no('walls-useless');
  if (j === 0 && pl.teach === 'links' && humanSolve(puzOf(def, { links: true }), allow).solved) return no('links-useless');
  const p = puzOf(def);
  const hs = humanSolve(p, allow);
  if (!hs.solved) return no('human-unsolved');
  const need = pl.need[j];
  if (need !== undefined) {
    if ((hs.used[need] ?? 0) < 1 || humanSolve(p, allow, new Set([need])).solved) return no('need'); // 安い 検査を 先に（解の 一意性は あとで）
  }
  const sols = solveAll(p, 2);
  if (sols.length !== 1 || sols[0] !== sol) return no('not-unique');
  def = { ...def, use: Object.keys(hs.used).map(Number).sort((a, b) => a - b) };
  void hintFor;
  return { def, hard: hardOf(def), odds: randomLog10(puzOf(def)), nGiv: givCount(def) };
}
const on = (allow: number, r: number): boolean => ((allow >> r) & 1) === 1;
