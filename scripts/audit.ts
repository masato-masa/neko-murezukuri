// 監査（npm test）。実装 A（src/logic.ts: 手筋の推論 + 深さ優先）と、まったく別の 実装 B
// （この ファイル: 盤の いちばん 先の マスから「そこを ふくむ むれの 形」を えらぶ 全探索）が 一致することを 確かめる。
//   一致させるもの: 解の数（1）・解・でたらめ成功率
// そのうえで 面の 並び・各 ワールドの 手筋の 必須性・要素（しきり・あな・ひも）・ヒント完走（途中・まちがいの あと）・まちがい検出を 測る。
import { readFileSync } from 'node:fs';
import { R, RULE_BY_ID, RULES, WORLD_TEXT, errorsOf, hintFor, humanSolve, isSolved, levelAllow, puzOf, randomLog10, solveAll, tipFor, type LevelDef } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
const fails: string[] = [];
const ok = (cond: boolean, msg: string): void => {
  if (!cond) fails.push(msg);
};

// ====== 実装 B ======
/** 盤の 先頭の まだ 決まって いない マス f を ふくむ むれ（大きさ v・つながった 形）を えらんで ならべる。 */
function solveB(d: LevelDef, limit = 3): string[] {
  const n = d.n;
  const N = n * n;
  const hole = (i: number): boolean => d.giv[i] === '#';
  const giv = (i: number): number => (d.giv[i] === '.' || d.giv[i] === '#' ? 0 : Number(d.giv[i]));
  const wall = new Set(d.wall);
  const nbr: number[][] = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) {
    if (hole(i)) continue;
    if (i % n < n - 1 && !hole(i + 1) && !wall.has(2 * i)) {
      nbr[i]!.push(i + 1);
      nbr[i + 1]!.push(i);
    }
    if (i + n < N && !hole(i + n) && !wall.has(2 * i + 1)) {
      nbr[i]!.push(i + n);
      nbr[i + n]!.push(i);
    }
  }
  const links = d.link.map((e) => [e >> 1, (e & 1) === 0 ? (e >> 1) + 1 : (e >> 1) + n] as const);
  const val = new Int8Array(N);
  const sols: string[] = [];
  const enumConn = (f: number, size: number, allowed: (c: number) => boolean, cb: (S: number[]) => void): void => {
    const inS = new Uint8Array(N);
    const ban = new Uint8Array(N);
    const S = [f];
    inS[f] = 1;
    const rec = (): void => {
      if (S.length === size) {
        cb(S);
        return;
      }
      const fr: number[] = [];
      for (const c of S) for (const y of nbr[c]!) if (!inS[y] && !ban[y] && allowed(y) && !fr.includes(y)) fr.push(y);
      const added: number[] = [];
      for (const y of fr) {
        S.push(y);
        inS[y] = 1;
        rec();
        S.pop();
        inS[y] = 0;
        ban[y] = 1;
        added.push(y);
        if (sols.length >= limit) break;
      }
      for (const y of added) ban[y] = 0;
    };
    rec();
  };
  const rec = (): void => {
    if (sols.length >= limit) return;
    let f = -1;
    for (let i = 0; i < N; i++) if (!hole(i) && !val[i]) {
      f = i;
      break;
    }
    if (f < 0) {
      sols.push(Array.from({ length: N }, (_, i) => (hole(i) ? '#' : String(val[i]))).join(''));
      return;
    }
    const vs = giv(f) ? [giv(f)] : Array.from({ length: d.m }, (_, k) => k + 1);
    for (const v of vs) {
      enumConn(
        f,
        v,
        (c) => !val[c] && (giv(c) === 0 || giv(c) === v),
        (S) => {
          const inS = new Set(S);
          for (const c of S) for (const y of nbr[c]!) if (!inS.has(y) && (val[y] === v || (!val[y] && giv(y) === v))) return;
          for (const [a, b] of links) if (inS.has(a) !== inS.has(b)) return;
          for (const c of S) val[c] = v;
          rec();
          for (const c of S) val[c] = 0;
        },
      );
      if (sols.length >= limit) return;
    }
  };
  rec();
  return sols;
}
/** B の でたらめ成功率: あいている マスの 数 × log10(いちばん 大きい 数字) */
function oddsB(d: LevelDef): number {
  const blanks = [...d.giv].filter((c) => c === '.').length;
  const mx = Math.max(...[...d.sol].filter((c) => c !== '#').map(Number));
  return blanks * Math.log10(mx);
}
/** 正解の むれを 独立に 数えなおす（しきり・あな・ひもを 見る）。 */
function checkSol(d: LevelDef): string[] {
  const n = d.n;
  const N = n * n;
  const errs: string[] = [];
  const wall = new Set(d.wall);
  const seen = new Uint8Array(N);
  const comp = new Int16Array(N).fill(-1);
  let k = 0;
  for (let i = 0; i < N; i++) {
    if (d.sol[i] === '#') {
      if (d.giv[i] !== '#') errs.push(`あなの 位置が ずれ ${i}`);
      continue;
    }
    if (d.giv[i] === '#') errs.push(`解に あなの 数字 ${i}`);
    if (seen[i]) continue;
    const q = [i];
    seen[i] = 1;
    comp[i] = k;
    for (let h = 0; h < q.length; h++) {
      const c = q[h]!;
      const cand: [number, number][] = [];
      if (c % n < n - 1) cand.push([c + 1, 2 * c]);
      if (c % n > 0) cand.push([c - 1, 2 * (c - 1)]);
      if (c + n < N) cand.push([c + n, 2 * c + 1]);
      if (c >= n) cand.push([c - n, 2 * (c - n) + 1]);
      for (const [y, e] of cand) if (!seen[y] && d.sol[y] === d.sol[c] && !wall.has(e)) {
        seen[y] = 1;
        comp[y] = k;
        q.push(y);
      }
    }
    if (q.length !== Number(d.sol[i])) errs.push(`むれ ${i} の 大きさ ${q.length} != ${d.sol[i]}`);
    k++;
  }
  for (const e of d.wall) {
    const a = e >> 1;
    const b = e & 1 ? a + n : a + 1;
    if (b >= N || (!(e & 1) && a % n === n - 1)) errs.push(`しきり ${e} が 盤の 外`);
    else if (d.sol[a] === '#' || d.sol[b] === '#') errs.push(`しきり ${e} が あなの そば`);
    else if (comp[a] === comp[b]) errs.push(`しきり ${e} が むれの 中`);
  }
  for (const e of d.link) {
    const a = e >> 1;
    const b = e & 1 ? a + n : a + 1;
    if (b >= N || (!(e & 1) && a % n === n - 1)) errs.push(`ひも ${e} が 盤の 外`);
    else if (comp[a] !== comp[b] || comp[a]! < 0) errs.push(`ひも ${e} が むれの 外`);
    if (wall.has(e)) errs.push(`ひもと しきりが 重なる ${e}`);
  }
  for (let i = 0; i < N; i++) {
    if (d.giv[i] !== '.' && d.giv[i] !== '#' && d.giv[i] !== d.sol[i]) errs.push(`ヒント ${i} が 解と ちがう`);
  }
  return errs;
}

// ====== 面の 検査 ======
const tbl: string[][] = [];
ok(worlds.length === 8, `ワールド数 ${worlds.length}`);
let total = 0;
const worldOdds: number[][] = [];
const hardRows: string[] = [];
let hintMax = 0;
let fallback = 0;
let mistakeRuns = 0;
let partialRuns = 0;
let falseAlarm = 0;
let falseTrials = 0;
let overDetected = 0;
let overTrials = 0;
let closedDetected = 0;
let closedTrials = 0;
let longText = 0;
const rnd = mulberry32(777);

worlds.forEach((w, wi) => {
  const pl = PLAN[wi]!;
  ok(w.levels.length === 5, `W${wi + 1} の 面数 ${w.levels.length}`);
  ok(w.name === WORLD_TEXT[wi]!.name, `W${wi + 1} の 名前`);
  let prev: LevelDef | null = null;
  const odds: number[] = [];
  w.levels.forEach((l, li) => {
    total++;
    const id = `${wi + 1}-${li + 1}`;
    ok(l.id === id, `id ${l.id} != ${id}`);
    const { n } = l;
    const N = n * n;
    ok(n === pl.sizes[li], `${id} n=${n}`);
    ok(l.sol.length === N && l.giv.length === N, `${id} 長さ`);
    const mx = Math.max(...[...l.sol].filter((c) => c !== '#').map(Number));
    ok(l.m === mx && l.m <= pl.maxV[li]!, `${id} m=${l.m} 解の 最大=${mx} 上限=${pl.maxV[li]}`);
    ok(l.m <= 9, `${id} 数字が 9 を こえる`);
    for (const e of checkSol(l)) fails.push(`${id} ${e}`);
    const p = puzOf(l);
    // 要素
    const holes = [...l.giv].filter((c) => c === '#').length;
    ok(holes === (pl.holes?.[li] ?? 0), `${id} あなの 数 ${holes}`);
    ok(l.wall.length <= (pl.wall0?.[li] ?? 0), `${id} しきりの 数 ${l.wall.length}`);
    ok(l.link.length <= (pl.link0?.[li] ?? 0), `${id} ひもの 数 ${l.link.length}`);
    if (wi >= 5) ok(l.wall.length >= (pl.wallMin ?? 0), `${id} しきりが 少ない`);
    if (wi === 5) ok(l.wall.length >= 1, `${id} しきりが ない`);
    if (wi >= 6) ok(holes >= 1, `${id} あなが ない`);
    if (wi === 7) ok(l.link.length >= 1, `${id} ひもが ない`);
    if (wi < 5) ok(l.wall.length === 0, `${id} W6 前に しきり`);
    if (wi < 6) ok(holes === 0, `${id} W7 前に あな`);
    if (wi < 7) ok(l.link.length === 0, `${id} W8 前に ひも`);
    // A / B の 解
    const a = solveAll(p, 2);
    const b = solveB(l);
    ok(a.length === 1, `${id} A の 解の数 ${a.length}`);
    ok(b.length === 1, `${id} B の 解の数 ${b.length}`);
    ok(a[0] === l.sol && b[0] === l.sol, `${id} 解が 一致しない`);
    // でたらめ成功率
    const oa = randomLog10(p);
    const ob = oddsB(l);
    ok(Math.abs(oa - ob) < 1e-9, `${id} でたらめ成功率 A=${oa} B=${ob}`);
    odds.push(oa);
    // 手筋: そのワールドで 使える 手筋だけで 解ける・必須性
    const allow = levelAllow(wi, li);
    const hs = humanSolve(p, allow);
    ok(hs.solved, `${id} 手筋だけで 解けない`);
    ok(JSON.stringify(Object.keys(hs.used).map(Number).sort((x, y) => x - y)) === JSON.stringify(l.use), `${id} use が 保存と ちがう`);
    const need = pl.need[li];
    if (need !== undefined) {
      ok((hs.used[need] ?? 0) >= 1, `${id} で ${RULE_BY_ID[need]!.name} を 使わない`);
      ok(!humanSolve(p, allow, new Set([need])).solved, `${id} は ${RULE_BY_ID[need]!.name} なしでも 解ける`);
    }
    if (li === 0 && pl.teach === 'walls') ok(!humanSolve(puzOf(l, { walls: true }), allow).solved, `${id} しきりが なくても 解ける`);
    if (li === 0 && pl.teach === 'links') ok(!humanSolve(puzOf(l, { links: true }), allow).solved, `${id} ひもが なくても 解ける`);
    for (const r of l.use) ok(((allow >> r) & 1) === 1, `${id} まだ 出ない 手筋 ${RULE_BY_ID[r]!.name} を 使う`);
    if (li > 0) ok(tipFor(wi, li, l.use) !== '', `${id} 手筋の 名前が 出ない`);
    // ワールドの 新しい 手筋は 1 面目に ほかの 新手筋と まぜない（1 つだけ 教える）
    if (li === 0) {
      const fresh = RULES.filter((r) => r.world === wi && r.id !== R.SEP && l.use.includes(r.id));
      ok(fresh.length <= (wi === 0 ? 3 : 1) + (wi === 7 ? 1 : 0), `${id} 新しい 手筋が 多い ${fresh.map((r) => r.name).join(',')}`);
    }
    // ワールド内: 盤は 小さく ならない
    if (prev) ok(l.n >= prev.n, `${id} ワールド内で 盤が 小さくなった`);
    prev = l;
    // ヒント: 最初から 手筋だけで 最後まで
    {
      const val = new Int8Array(N);
      let hints = 0;
      for (; hints < 400 && !isSolved(p, val); hints++) {
        for (const c of p.cells) if (p.giv[c]) val[c] = p.giv[c]!;
        if (isSolved(p, val)) break;
        const h = hintFor(p, val, l.sol, allow);
        if (h.kind !== 'move') {
          fails.push(`${id} ヒント ${h.kind}`);
          break;
        }
        if (h.rule < 0) fallback++;
        if (h.text.length + h.name.length > 90) longText++;
        ok(h.answer.length > 0 && h.answer.every(([c, v]) => l.sol[c] === String(v) && !val[c]), `${id} ヒントが 正解と ちがう`);
        for (const [c, v] of h.answer) val[c] = v;
      }
      ok(isSolved(p, val), `${id} ヒントで 完走できない`);
      hintMax = Math.max(hintMax, hints);
    }
    // ヒント: 途中の 正しい 状態 / まちがいの あと から
    for (let r = 0; r < 8; r++) {
      const val = new Int8Array(N);
      for (const c of p.cells) if (p.giv[c]) val[c] = p.giv[c]!;
      const partial = r % 2 === 0;
      for (const c of p.cells) if (!val[c] && rnd() < 0.3) val[c] = Number(l.sol[c]);
      if (!partial) {
        for (let m = 0; m < 1 + Math.floor(rnd() * 3); m++) {
          const c = p.cells[Math.floor(rnd() * p.cells.length)]!;
          if (p.giv[c]) continue;
          val[c] = (Number(l.sol[c]) % l.m) + 1;
        }
        mistakeRuns++;
      } else partialRuns++;
      let guard = 0;
      for (; guard < 400 && !isSolved(p, val); guard++) {
        const h = hintFor(p, val, l.sol, allow);
        if (h.kind === 'done') break;
        if (h.kind === 'mistake') {
          for (const c of h.cells) val[c] = 0;
          continue;
        }
        if (h.rule < 0) {
          fallback++;
          fails.push(`${id} 手筋で 進めず（途中 ${partial ? '正しい' : 'まちがい後'}）`);
        }
        for (const [c, v] of h.answer) val[c] = v;
      }
      ok(isSolved(p, val), `${id} 途中 / まちがいの あとから 完走できない`);
    }
    // まちがい検出: 正解に 向かう 途中の 状態では 赤が 出ない
    for (let r = 0; r < 25; r++) {
      const val = new Int8Array(N);
      for (const c of p.cells) if (p.giv[c]) val[c] = p.giv[c]!;
      for (const c of p.cells) if (!val[c] && rnd() < 0.6) val[c] = Number(l.sol[c]);
      falseTrials++;
      if (errorsOf(p, val).size) falseAlarm++;
    }
    // 大きすぎる むれは 赤に なる（数字 v の 上に v+1 マス つなげる）
    for (let r = 0; r < 4; r++) {
      const val = new Int8Array(N);
      const c0 = p.cells[Math.floor(rnd() * p.cells.length)]!;
      const q = [c0];
      val[c0] = 1;
      for (let h = 0; h < q.length && q.length < 2; h++) for (const y of p.adj[q[h]!]!) if (!val[y] && q.length < 2) {
        val[y] = 1;
        q.push(y);
      }
      if (q.length < 2) continue;
      overTrials++;
      const e = errorsOf(p, val);
      if (q.every((c) => e.has(c))) overDetected++;
    }
    // とじたのに たりない むれは 赤に なる（2 を 1 マスで かこむ）
    for (let r = 0; r < 4; r++) {
      const c0 = p.cells[Math.floor(rnd() * p.cells.length)]!;
      const val = new Int8Array(N);
      val[c0] = 2;
      for (const y of p.adj[c0]!) val[y] = 1;
      for (const y of p.adj[c0]!) for (const z of p.adj[y]!) if (z !== c0 && !val[z]) val[z] = 3;
      closedTrials++;
      // 1 マスの 2 は とじているので 赤
      const closed = p.adj[c0]!.every((y) => val[y]);
      if (!closed || errorsOf(p, val).has(c0)) closedDetected++;
    }
  });
  for (let q = 1; q < odds.length; q++) ok(odds[q]! - odds[q - 1]! <= 5, `W${wi + 1}-${q + 1} でたらめ成功率の 急な 山（${odds[q - 1]!.toFixed(2)} → ${odds[q]!.toFixed(2)}、上がり幅 5 まで）`);
  for (let q = 1; q < odds.length; q++) ok(odds[q]! >= odds[q - 1]! - 0.5, `W${wi + 1}-${q + 1} でたらめ成功率が 前の 面より 下がった（${odds[q - 1]!.toFixed(2)} → ${odds[q]!.toFixed(2)}）`);
  worldOdds.push(odds);
  // 難しさの 山: どの 面も そのワールドの 最終面の 1.25 倍を こえない
  const hs = w.levels.map((l) => hardOf(l));
  hs.forEach((h, q) => {
    const l = w.levels[q]!;
    const pl2 = w.levels[q - 1];
    if (pl2) ok(h >= hs[q - 1]! * 0.95, `${l.id} 難しさが 前の 面より 下がった（${hs[q - 1]!.toFixed(1)} → ${h.toFixed(1)}）`);
    if (pl2) ok(h <= hs[q - 1]! * 1.5, `${l.id} 難しさが 前の 面の 1.5 倍を こえる 山（${hs[q - 1]!.toFixed(1)} → ${h.toFixed(1)}）`);
    if (pl2 && pl2.n === l.n) ok(h >= hs[q - 1]! * 0.9, `${l.id} 難しさが 前の 面より 大きく 下がった（${hs[q - 1]!.toFixed(1)} → ${h.toFixed(1)}）`);
    if (pl2 && pl2.n === l.n) ok(h <= hs[q - 1]! * 2.0, `${l.id} 難しさが 前の 面より 急に 上がった（${hs[q - 1]!.toFixed(1)} → ${h.toFixed(1)}）`);
    ok(h <= hs[hs.length - 1]! * 1.25, `${l.id} 難しさが 最終面を こえる 山（${h.toFixed(1)} > 最終面 ${hs[hs.length - 1]!.toFixed(1)} × 1.25）`);
  });
  hardRows.push(`W${wi + 1}: ${hs.map((h) => h.toFixed(1)).join(' ')}`);
  tbl.push([`W${wi + 1} ${WORLD_TEXT[wi]!.name}`, w.levels.map((l) => `${l.n}`).join(','), `m=${w.levels.map((l) => l.m).join(',')}`, w.levels.map((l) => l.use.length).join(','), w.levels.map((l) => [...l.giv].filter((c) => c !== '.' && c !== '#').length).join(','), `壁${w.levels.map((l) => l.wall.length).join(',')} 穴${w.levels.map((l) => [...l.giv].filter((c) => c === '#').length).join(',')} 紐${w.levels.map((l) => l.link.length).join(',')}`]);
});

// でたらめ成功率: ワールド順に 下がる（5 面の 平均 = 常用対数の 平均 が 上がる）
const meanLog = worldOdds.map((o) => o.reduce((x, y) => x + y, 0) / o.length);
for (let i = 1; i < meanLog.length; i++) ok(meanLog[i]! > meanLog[i - 1]!, `でたらめ成功率が W${i} → W${i + 1} で 下がらない（${meanLog[i - 1]!.toFixed(2)} → ${meanLog[i]!.toFixed(2)}）`);
ok(falseAlarm === 0, `正しい 途中の 状態で 赤が 出た ${falseAlarm} 回`);
ok(overDetected === overTrials, `大きすぎる むれを 赤に できない ${overTrials - overDetected}`);
ok(closedDetected === closedTrials, `とじて たりない むれを 赤に できない ${closedTrials - closedDetected}`);
ok(fallback === 0, `手筋で 進めず 正解から 教えた ヒント ${fallback} 回`);
ok(longText === 0, `ヒントの 文が 長すぎる ${longText} 回`);
ok(total === 40, `面の 数 ${total}`);

console.log('ワールド | 盤 | 数字の 上限 | 使った 手筋の 数 | ヒントの 数字の 数 | 要素');
for (const r of tbl) console.log(r.join(' | '));
console.log('難しさ（重みつきの 手筋の 回数）:');
for (const r of hardRows) console.log('  ' + r);
console.log('でたらめ成功率（1 / 10^x の x, 5 面の 平均）:', meanLog.map((x) => x.toFixed(2)).join(' → '));
console.log('でたらめ成功率（面ごと）:');
worldOdds.forEach((o, i) => console.log(`  W${i + 1}: ${o.map((x) => x.toFixed(2)).join(' ')}`));
console.log(`ヒント完走 最大 ${hintMax} 回 / 途中 ${partialRuns} 回・まちがいの あと ${mistakeRuns} 回 / 手筋で 進めず ${fallback} / 偽の 赤 ${falseAlarm}/${falseTrials} / 大きすぎ検出 ${overDetected}/${overTrials} / とじて たりない検出 ${closedDetected}/${closedTrials}`);
if (fails.length) {
  console.log(`\n失敗 ${fails.length} 件`);
  for (const f of fails.slice(0, 40)) console.log(' ×', f);
  process.exit(1);
}
console.log('\nすべて OK');
