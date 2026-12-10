// ねこのなかまあつめ（数字の 大きさの むれに 盤を わける パズル）の 論理。実装 A: 手筋ごとの 推論 + 深さ優先。
// 実装 B（むれごとに 形を えらぶ 全探索）は scripts/audit.ts にある。2 つが 解の数・解・でたらめ成功率で 一致することを 毎回 確かめる。
//
// 盤 n×n。マスには 1〜m の 数字が 入る。同じ 数字が つながった かたまり（= むれ）の 大きさは、その 数字と 同じに する。
//   つながる = となりあう 2 マスの あいだに しきり（wall）が なく、どちらも あな（hole）で ない。
//   ひも（link）で むすばれた 2 マスは 同じ むれ（同じ 数字）。
// 状態: cand[c] = マスに 入りうる 数字の 集まり（ビット v = 数字 v）。1 つに しぼれたら きまった マス。

export interface LevelDef {
  id: string; // '1-1'
  n: number;
  m: number; // いちばん 大きい 数字（数字ボタンの 数）
  sol: string; // n*n 文字。'1'〜'9'。あなは '#'
  giv: string; // n*n 文字。はじめから 入っている 数字 / '.' なし / '#' あな
  wall: number[]; // しきりの 辺（edgeId）
  link: number[]; // ひもの 辺（edgeId）
  use: number[]; // 解くのに つかった 手筋
}
/** 辺の 番号: マス i の みぎの 辺 = 2i、したの 辺 = 2i+1。 */
export const edgeId = (n: number, a: number, b: number): number => {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return hi === lo + 1 && Math.floor(lo / n) === Math.floor(hi / n) ? 2 * lo : 2 * lo + 1;
};
export const edgeCells = (n: number, e: number): [number, number] => {
  const i = e >> 1;
  return [i, e & 1 ? i + n : i + 1];
};

export const R = { LINK: 0, SEP: 1, EXIT: 2, ROOM: 3, REACH: 4, BRIDGE: 5, OVER: 6, TRY: 7, POCKET: 8, EXACT: 9 } as const;
export interface RuleMeta {
  id: number;
  name: string;
  text: string;
  world: number; // 登場する ワールド（0 始まり）
  w: number; // 難しさの 重み
}
export const RULES: RuleMeta[] = [
  { id: R.LINK, name: 'ひもは同じ群れ', text: 'ひもで結ばれた 2 マスは同じ猫（同じ群れ）', world: 7, w: 0.2 },
  { id: R.SEP, name: 'さかいめ', text: 'できあがった群れの隣は、同じ猫にならない', world: 0, w: 0.2 },
  { id: R.EXIT, name: 'のびるみちが一つ', text: 'まだ足りない群れがのびられるマスが 1 つだけ → そこも同じ猫', world: 0, w: 0.4 },
  { id: R.ROOM, name: '広さが足りない', text: 'その猫でつながれるマスを全部数えても猫に足りない → そのねこではない', world: 0, w: 0.6 },
  { id: R.REACH, name: '届かない', text: 'どの群れものびてこられず、新しい群れを作る広さもない → そのねこではない', world: 1, w: 1.0 },
  { id: R.BRIDGE, name: 'とおりみち', text: 'このマスをぬくと群れが猫のぶんまでのびられない → ここはその猫', world: 2, w: 1.6 },
  { id: R.OVER, name: 'くっつくとあふれる', text: 'ここをその猫にすると、つながる群れが大きくなりすぎる → そのねこではない', world: 3, w: 1.2 },
  { id: R.TRY, name: 'ためしてみる', text: 'ここをこの猫にすると進めて矛盾する → そのねこではない', world: 5, w: 3 },
  { id: R.EXACT, name: 'ぴったり割り振り', text: '部屋の空きマスの数と、周りの群れの足りない数の合計が同じ → 新しい群れはできない（届く群れのねこだけが入る）', world: 6, w: 1.4 },
  { id: R.POCKET, name: '部屋を全部並べる', text: '囲まれた部屋の群れの分け方を全部考えると、どの分け方でも決まるマスがある', world: 4, w: 3 },
];
export const RULE_BY_ID: Record<number, RuleMeta> = Object.fromEntries(RULES.map((r) => [r.id, r]));
export function allowOf(w: number, tryOk = false): number {
  let m = 0;
  for (const r of RULES) if (r.world <= w && (r.id !== R.TRY || tryOk)) m |= 1 << r.id;
  return m;
}
/** 面（ワールド wi・面 li、どちらも 0 始まり）で 使える 手筋。ためしてみるは W6 の 4・5 面目から。 */
export const levelAllow = (wi: number, li: number): number => allowOf(wi, wi > 5 || (wi === 5 && li >= 3));
const on = (allow: number, r: number): boolean => ((allow >> r) & 1) === 1;

export interface WorldText {
  name: string;
  teach: string;
  kinds: string; // 出てくる しるし（w しきり / h あな / l ひも）
}
export const WORLD_TEXT: WorldText[] = [
  { name: 'はじめての群れ', teach: '猫の種類ごとに、つながる数が決まっている（ボタンの点の数）。盤を全部猫でうめよう', kinds: '' },
  { name: '届かない', teach: 'どの群れも届かないマスには、その猫は入らない', kinds: '' },
  { name: 'とおりみち', teach: '群れがのびる道がここしかないなら、ここはその猫', kinds: '' },
  { name: 'あふれる', teach: 'くっつくと大きすぎるなら、そのねこにはできない', kinds: '' },
  { name: '囲まれた部屋', teach: '周りができあがった部屋は、群れの分け方を全部考えてみよう', kinds: '' },
  { name: 'しきり', teach: 'ふとい線は群れのさかい。難しいときは「ためしてみる」', kinds: 'w' },
  { name: 'あなぼこ', teach: '黒いあなは盤の外。部屋がぴったりうまるときは、新しい群れはできない', kinds: 'wh' },
  { name: 'ひも', teach: 'ひもで結ばれた 2 マスは同じ群れ', kinds: 'whl' },
  ...Array.from({ length: 12 }, (_, i) => ({ name: `しあげ ${i + 1}`, teach: 'しきり・あな・ひもも、手筋も、ぜんぶ使ってみよう', kinds: 'whl' })),
];

// ---------------------------------------------------------------- 盤の 下ごしらえ
export interface Puz {
  n: number;
  N: number;
  m: number;
  hole: Uint8Array;
  giv: Int8Array; // はじめから ある 数字（なければ 0）
  cells: number[]; // あな 以外の マス
  adj: number[][]; // しきり・あなを のぞいた となり
  adjAll: number[][]; // しきりは のぞかない となり（あな以外）
  links: [number, number][];
  walls: Set<number>;
}
export function puzOf(def: LevelDef, strip: { walls?: boolean; links?: boolean } = {}): Puz {
  const { n, m } = def;
  const N = n * n;
  const hole = new Uint8Array(N);
  const giv = new Int8Array(N);
  const cells: number[] = [];
  for (let i = 0; i < N; i++) {
    const ch = def.giv[i]!;
    if (ch === '#') hole[i] = 1;
    else {
      cells.push(i);
      if (ch !== '.') giv[i] = Number(ch);
    }
  }
  const walls = new Set<number>(strip.walls ? [] : def.wall);
  const adj: number[][] = Array.from({ length: N }, () => []);
  const adjAll: number[][] = Array.from({ length: N }, () => []);
  const link = (a: number, b: number, e: number): void => {
    adjAll[a]!.push(b);
    adjAll[b]!.push(a);
    if (!walls.has(e)) {
      adj[a]!.push(b);
      adj[b]!.push(a);
    }
  };
  for (const i of cells) {
    if (i % n < n - 1 && !hole[i + 1]) link(i, i + 1, 2 * i);
    if (i + n < N && !hole[i + n]) link(i, i + n, 2 * i + 1);
  }
  const links: [number, number][] = strip.links ? [] : def.link.map((e) => edgeCells(n, e));
  return { n, N, m, hole, giv, cells, adj, adjAll, links, walls };
}

const bit = (v: number): number => 1 << v;
const single = (x: number): boolean => x !== 0 && (x & (x - 1)) === 0;
const valOf = (x: number): number => 31 - Math.clz32(x);
const pcount = (x: number): number => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};
const ALLBITS = (m: number): number => ((1 << (m + 1)) - 2) >>> 0;

export function initCand(p: Puz, board?: ArrayLike<number>): Uint16Array {
  const c = new Uint16Array(p.N);
  const all = ALLBITS(p.m);
  for (const i of p.cells) {
    const v = board ? board[i]! : p.giv[i]!;
    c[i] = p.giv[i] ? bit(p.giv[i]!) : v ? bit(v) : all;
  }
  return c;
}

// ---------------------------------------------------------------- むれ（決まった マスの つながり）
interface Comp {
  v: number;
  cells: number[];
}
interface Comps {
  id: Int16Array;
  list: Comp[];
}
function compsOf(p: Puz, cand: ArrayLike<number>): Comps {
  const id = new Int16Array(p.N).fill(-1);
  const list: Comp[] = [];
  for (const c of p.cells) {
    if (id[c]! >= 0 || !single(cand[c]!)) continue;
    const v = valOf(cand[c]!);
    const k = list.length;
    const cs = [c];
    id[c] = k;
    for (let q = 0; q < cs.length; q++) {
      for (const y of p.adj[cs[q]!]!) {
        if (id[y]! < 0 && cand[y] === cand[c]) {
          id[y] = k;
          cs.push(y);
        }
      }
    }
    list.push({ v, cells: cs });
  }
  return { id, list };
}
/** v が 入りうる マスだけを たどった 広がり（start から）。skip は のぞく マス。 */
function flood(p: Puz, cand: ArrayLike<number>, starts: number[], v: number, skip = -1): number[] {
  const seen = new Uint8Array(p.N);
  const out: number[] = [];
  for (const s of starts) {
    if (s === skip || seen[s]) continue;
    seen[s] = 1;
    out.push(s);
  }
  for (let q = 0; q < out.length; q++) {
    for (const y of p.adj[out[q]!]!) {
      if (y !== skip && !seen[y] && (cand[y]! & bit(v))) {
        seen[y] = 1;
        out.push(y);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- 推論
export interface Step {
  rule: number;
  put: [number, number][]; // [マス, 数字] きまる
  elim: [number, number][]; // [マス, 数字] その 数字では ない
  why: number[]; // 根拠の マス
}
export const CONTRA = 'contra' as const;
export type Found = Step | null | typeof CONTRA;

export function contradiction(p: Puz, cand: ArrayLike<number>, cs?: Comps): boolean {
  for (const c of p.cells) if (!cand[c]) return true;
  for (const [a, b] of p.links) if (!(cand[a]! & cand[b]!)) return true;
  const k = cs ?? compsOf(p, cand);
  for (const co of k.list) {
    if (co.cells.length > co.v) return true;
    if (co.cells.length < co.v && flood(p, cand, co.cells, co.v).length < co.v) return true;
  }
  return false;
}

function ruleLink(p: Puz, cand: Uint16Array): Step | null {
  const put: [number, number][] = [];
  const elim: [number, number][] = [];
  const why: number[] = [];
  for (const [a, b] of p.links) {
    const com = cand[a]! & cand[b]!;
    for (const x of [a, b]) {
      const extra = cand[x]! & ~com;
      if (!extra) continue;
      why.push(a, b);
      for (let v = 1; v <= p.m; v++) if (extra & bit(v)) elim.push([x, v]);
    }
  }
  return elim.length ? { rule: R.LINK, put, elim, why: [...new Set(why)] } : null;
}
function ruleSep(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const elim: [number, number][] = [];
  const why = new Set<number>();
  for (const co of cs.list) {
    if (co.cells.length !== co.v) continue;
    for (const c of co.cells)
      for (const y of p.adj[c]!) if (cs.id[y]! !== cs.id[c]! && cand[y]! & bit(co.v)) {
        elim.push([y, co.v]);
        for (const z of co.cells) why.add(z);
      }
  }
  return elim.length ? { rule: R.SEP, put: [], elim: uniq(elim), why: [...why] } : null;
}
function uniq(a: [number, number][]): [number, number][] {
  const s = new Set<number>();
  return a.filter(([c, v]) => {
    const k = c * 16 + v;
    if (s.has(k)) return false;
    s.add(k);
    return true;
  });
}
function ruleExit(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const put: [number, number][] = [];
  const why = new Set<number>();
  for (const co of cs.list) {
    if (co.cells.length >= co.v) continue;
    const ex = new Set<number>();
    for (const c of co.cells) for (const y of p.adj[c]!) if (cs.id[y]! < 0 && cand[y]! & bit(co.v)) ex.add(y);
    if (ex.size === 1) {
      const x = [...ex][0]!;
      put.push([x, co.v]);
      for (const z of co.cells) why.add(z);
    }
  }
  return put.length ? { rule: R.EXIT, put, elim: [], why: [...why] } : null;
}
function ruleRoom(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const elim: [number, number][] = [];
  const why: number[] = [];
  for (const x of p.cells) {
    if (cs.id[x]! >= 0) continue;
    for (let v = 2; v <= p.m; v++) {
      if (!(cand[x]! & bit(v))) continue;
      if (flood(p, cand, [x], v).length < v) {
        elim.push([x, v]);
        why.push(x);
      }
    }
  }
  return elim.length ? { rule: R.ROOM, put: [], elim, why: [...new Set(why)] } : null;
}
function ruleReach(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const elim: [number, number][] = [];
  const why = new Set<number>();
  for (let v = 2; v <= p.m; v++) {
    // (b) まだ たりない v の むれから とどく マス（のばせる 数の なか）
    const reach = new Uint8Array(p.N);
    for (const co of cs.list) {
      if (co.v !== v || co.cells.length >= v) continue;
      const dist = new Int16Array(p.N).fill(-1);
      const q = co.cells.slice();
      for (const c of q) dist[c] = 0;
      for (let i = 0; i < q.length; i++) {
        const c = q[i]!;
        if (co.cells.length + dist[c]! >= v) continue;
        for (const y of p.adj[c]!) if (dist[y]! < 0 && cs.id[y]! < 0 && cand[y]! & bit(v)) {
          dist[y] = dist[c]! + 1;
          reach[y] = 1;
          q.push(y);
        }
      }
    }
    // (a) あたらしい v の むれを つくれる ひろさ（v の むれに となりあわない 未定の マスだけ）
    const near = new Uint8Array(p.N);
    for (const co of cs.list) if (co.v === v) for (const c of co.cells) for (const y of p.adj[c]!) near[y] = 1;
    const fresh = new Int16Array(p.N).fill(-1);
    const fsize: number[] = [];
    for (const x of p.cells) {
      if (fresh[x]! >= 0 || cs.id[x]! >= 0 || near[x] || !(cand[x]! & bit(v))) continue;
      const k = fsize.length;
      const q = [x];
      fresh[x] = k;
      for (let i = 0; i < q.length; i++)
        for (const y of p.adj[q[i]!]!) if (fresh[y]! < 0 && cs.id[y]! < 0 && !near[y] && cand[y]! & bit(v)) {
          fresh[y] = k;
          q.push(y);
        }
      fsize.push(q.length);
    }
    for (const x of p.cells) {
      if (cs.id[x]! >= 0 || !(cand[x]! & bit(v))) continue;
      if (reach[x]) continue;
      if (fresh[x]! >= 0 && fsize[fresh[x]!]! >= v) continue;
      elim.push([x, v]);
      why.add(x);
    }
  }
  return elim.length ? { rule: R.REACH, put: [], elim, why: [...why] } : null;
}
function ruleBridge(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const put: [number, number][] = [];
  const why = new Set<number>();
  for (const co of cs.list) {
    if (co.cells.length >= co.v) continue;
    const area = flood(p, cand, co.cells, co.v);
    for (const x of area) {
      if (cs.id[x]! >= 0) continue;
      if (flood(p, cand, co.cells, co.v, x).length < co.v) {
        put.push([x, co.v]);
        for (const z of co.cells) why.add(z);
      }
    }
  }
  return put.length ? { rule: R.BRIDGE, put, elim: [], why: [...why] } : null;
}
function ruleOver(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const elim: [number, number][] = [];
  const why = new Set<number>();
  for (const x of p.cells) {
    if (cs.id[x]! >= 0) continue;
    const near = new Set<number>();
    for (const y of p.adj[x]!) if (cs.id[y]! >= 0) near.add(cs.id[y]!);
    if (near.size === 0) continue;
    for (let v = 1; v <= p.m; v++) {
      if (!(cand[x]! & bit(v))) continue;
      let tot = 1;
      const ws: number[] = [];
      for (const k of near) {
        const co = cs.list[k]!;
        if (co.v === v) {
          tot += co.cells.length;
          ws.push(...co.cells);
        }
      }
      if (tot > v) {
        elim.push([x, v]);
        for (const z of ws) why.add(z);
        why.add(x);
      }
    }
  }
  return elim.length ? { rule: R.OVER, put: [], elim, why: [...why] } : null;
}
/** 部屋（まだの マスの つながり）の あきマスの 数 = そこへ しか のびられない むれの たりない 数の 合計 → 部屋は その むれだけで うまる。あたらしい むれも、ほかの むれも はいれない。 */
function ruleExact(p: Puz, cand: Uint16Array, cs: Comps): Step | null {
  const zone = new Int16Array(p.N).fill(-1);
  const zsize: number[] = [];
  for (const s of p.cells) {
    if (zone[s]! >= 0 || cs.id[s]! >= 0) continue;
    const k = zsize.length;
    const q = [s];
    zone[s] = k;
    for (let i = 0; i < q.length; i++) for (const y of p.adj[q[i]!]!) if (zone[y]! < 0 && cs.id[y]! < 0) {
      zone[y] = k;
      q.push(y);
    }
    zsize.push(q.length);
  }
  const wholly: number[][] = zsize.map(() => []);
  for (let k = 0; k < cs.list.length; k++) {
    const co = cs.list[k]!;
    if (co.cells.length >= co.v) continue;
    let z = -1;
    let one = true;
    for (const c of co.cells) for (const y of p.adj[c]!) if (cs.id[y]! < 0 && cand[y]! & bit(co.v)) {
      if (z < 0) z = zone[y]!;
      else if (z !== zone[y]) one = false;
    }
    if (z >= 0 && one) wholly[z]!.push(k);
  }
  const elim: [number, number][] = [];
  const why = new Set<number>();
  for (let z = 0; z < zsize.length; z++) {
    const ws = wholly[z]!;
    if (!ws.length) continue;
    let demand = 0;
    const vs = new Set<number>();
    let dup = false;
    for (const k of ws) {
      const co = cs.list[k]!;
      demand += co.v - co.cells.length;
      if (vs.has(co.v)) dup = true;
      vs.add(co.v);
    }
    if (dup || demand !== zsize[z]) continue;
    // ぜんぶの マスは、どれかの むれの たりない 分の 距離の なかに ある マスだけが その 数字に なれる
    const okv = new Map<number, number>();
    for (const k of ws) {
      const co = cs.list[k]!;
      const dist = new Int16Array(p.N).fill(-1);
      const q = co.cells.slice();
      for (const c of q) dist[c] = 0;
      for (let i = 0; i < q.length; i++) {
        const c = q[i]!;
        if (co.cells.length + dist[c]! >= co.v) continue;
        for (const y of p.adj[c]!) if (dist[y]! < 0 && cs.id[y]! < 0 && cand[y]! & bit(co.v)) {
          dist[y] = dist[c]! + 1;
          q.push(y);
          okv.set(y * 16 + co.v, 1);
        }
      }
      for (const c of co.cells) why.add(c);
    }
    for (const x of p.cells) {
      if (zone[x] !== z) continue;
      why.add(x);
      for (let v = 1; v <= p.m; v++) if (cand[x]! & bit(v) && !okv.has(x * 16 + v)) elim.push([x, v]);
    }
  }
  return elim.length ? { rule: R.EXACT, put: [], elim: uniq(elim), why: [...why] } : null;
}
/** 重なりを 数えない 小さな かたまり（連結）の 列挙（Redelmeier）。f を ふくみ、大きさ size。 */
function polys(p: Puz, f: number, size: number, ok: (c: number) => boolean, out: number[][]): void {
  const seen = new Set<number>([f]);
  const cur: number[] = [];
  const rec = (untried: number[]): void => {
    if (cur.length === size) {
      out.push(cur.slice());
      return;
    }
    const u = untried.slice();
    while (u.length) {
      const c = u.pop()!;
      const add: number[] = [];
      for (const y of p.adj[c]!) if (!seen.has(y) && ok(y)) add.push(y);
      for (const y of add) seen.add(y);
      cur.push(c);
      rec([...u, ...add]);
      cur.pop();
      for (const y of add) seen.delete(y);
    }
  };
  rec([f]);
}
/** かこまれた 部屋（まだの マスの つながり）を、のびて くる むれが ない ときに かぎり、ぜんぶの 分け方で しらべる。 */
function rulePocket(p: Puz, cand: Uint16Array, cs: Comps): Step | typeof CONTRA | null {
  const seen = new Uint8Array(p.N);
  for (const s of p.cells) {
    if (seen[s] || cs.id[s]! >= 0) continue;
    const P = [s];
    seen[s] = 1;
    for (let i = 0; i < P.length; i++) for (const y of p.adj[P[i]!]!) if (!seen[y] && cs.id[y]! < 0) {
      seen[y] = 1;
      P.push(y);
    }
    if (P.length < 2 || P.length > 12) continue;
    let closed = true;
    for (const c of P) for (const y of p.adj[c]!) if (cs.id[y]! >= 0) {
      const co = cs.list[cs.id[y]!]!;
      if (co.cells.length < co.v) closed = false;
    }
    if (!closed) continue;
    P.sort((a, b) => a - b);
    const inP = new Set(P);
    const val = new Int8Array(p.N);
    const seenV = new Map<number, number>();
    let found = 0;
    let nodes = 0;
    let aborted = false;
    const rec = (): void => {
      if (aborted) return;
      if (++nodes > 40000) {
        aborted = true;
        return;
      }
      const f = P.find((c) => !val[c]);
      if (f === undefined) {
        found++;
        for (const c of P) seenV.set(c, (seenV.get(c) ?? 0) | bit(val[c]!));
        return;
      }
      for (let v = 1; v <= p.m; v++) {
        if (!(cand[f]! & bit(v))) continue;
        const cl: number[][] = [];
        polys(p, f, v, (c) => inP.has(c) && !val[c] && !!(cand[c]! & bit(v)), cl);
        for (const S of cl) {
          const inS = new Set(S);
          let bad = false;
          for (const c of S) {
            for (const y of p.adj[c]!) {
              if (inS.has(y)) continue;
              if (val[y] === v) bad = true;
              else if (cs.id[y]! >= 0 && cs.list[cs.id[y]!]!.v === v) bad = true;
            }
            for (const [a, b] of p.links) if ((a === c && !inS.has(b)) || (b === c && !inS.has(a))) bad = true;
          }
          if (bad) continue;
          for (const c of S) val[c] = v;
          rec();
          for (const c of S) val[c] = 0;
        }
      }
    };
    rec();
    if (aborted) continue;
    if (!found) return CONTRA;
    const put: [number, number][] = [];
    const elim: [number, number][] = [];
    for (const c of P) {
      const ms = seenV.get(c)!;
      if (single(ms) && !single(cand[c]!)) put.push([c, valOf(ms)]);
      else for (let v = 1; v <= p.m; v++) if (cand[c]! & bit(v) && !(ms & bit(v))) elim.push([c, v]);
    }
    if (put.length || elim.length) return { rule: R.POCKET, put, elim, why: P };
  }
  return null;
}

const CHEAP = (1 << R.EXACT) | (1 << R.LINK) | (1 << R.SEP) | (1 << R.EXIT) | (1 << R.ROOM) | (1 << R.REACH) | (1 << R.BRIDGE) | (1 << R.OVER);

export function findStep(p: Puz, cand: Uint16Array, allow: number, disabled?: ReadonlySet<number>): Found {
  const ok = (r: number): boolean => on(allow, r) && !(disabled && disabled.has(r));
  const cs = compsOf(p, cand);
  if (contradiction(p, cand, cs)) return CONTRA;
  if (ok(R.LINK)) {
    const s = ruleLink(p, cand);
    if (s) return s;
  }
  const tryRule = (r: number, f: () => Step | null): Step | null => (ok(r) ? f() : null);
  const s1 =
    tryRule(R.SEP, () => ruleSep(p, cand, cs)) ??
    tryRule(R.EXIT, () => ruleExit(p, cand, cs)) ??
    tryRule(R.ROOM, () => ruleRoom(p, cand, cs)) ??
    tryRule(R.REACH, () => ruleReach(p, cand, cs)) ??
    tryRule(R.BRIDGE, () => ruleBridge(p, cand, cs)) ??
    tryRule(R.OVER, () => ruleOver(p, cand, cs)) ??
    tryRule(R.EXACT, () => ruleExact(p, cand, cs));
  if (s1) return s1;
  if (ok(R.POCKET)) {
    const s = rulePocket(p, cand, cs);
    if (s === CONTRA) return CONTRA;
    if (s) return s;
  }
  if (ok(R.TRY)) {
    for (const x of p.cells) {
      if (single(cand[x]!) || pcount(cand[x]!) > 3) continue;
      const bad: [number, number][] = [];
      for (let v = 1; v <= p.m; v++) {
        if (!(cand[x]! & bit(v))) continue;
        const t = Uint16Array.from(cand);
        t[x] = bit(v);
        if (propagate(p, t, allow & CHEAP, disabled).contra) bad.push([x, v]);
      }
      if (bad.length) return { rule: R.TRY, put: [], elim: bad, why: [x] };
    }
  }
  return null;
}

export function applyStep(cand: Uint16Array, s: Step): void {
  for (const [c, v] of s.put) cand[c] = bit(v);
  for (const [c, v] of s.elim) cand[c] = cand[c]! & ~bit(v);
}

export function propagate(p: Puz, cand: Uint16Array, allow: number, disabled?: ReadonlySet<number>, trace?: Step[]): { contra: boolean; used: Record<number, number> } {
  const used: Record<number, number> = {};
  for (let guard = 0; guard < 3000; guard++) {
    const s = findStep(p, cand, allow, disabled);
    if (s === CONTRA) return { contra: true, used };
    if (!s) break;
    used[s.rule] = (used[s.rule] ?? 0) + 1;
    trace?.push(s);
    applyStep(cand, s);
  }
  return { contra: contradiction(p, cand), used };
}

/** きまった 盤の 数字（0 = まだ）。 */
export const valsOf = (p: Puz, cand: ArrayLike<number>): Int8Array => {
  const v = new Int8Array(p.N);
  for (const c of p.cells) v[c] = single(cand[c]!) ? valOf(cand[c]!) : 0;
  return v;
};

export function humanSolve(p: Puz, allow: number, disabled?: ReadonlySet<number>): { solved: boolean; used: Record<number, number>; val: Int8Array } {
  const cand = initCand(p);
  const r = propagate(p, cand, allow, disabled);
  const val = valsOf(p, cand);
  return { solved: !r.contra && validate(p, val), used: r.used, val };
}

/** 数字が ぜんぶ 入って、ルールを ぜんぶ みたして いるか。 */
export function validate(p: Puz, val: ArrayLike<number>): boolean {
  for (const c of p.cells) if (!val[c] || val[c]! > p.m) return false;
  for (const c of p.cells) if (p.giv[c] && val[c] !== p.giv[c]) return false;
  for (const [a, b] of p.links) if (val[a] !== val[b]) return false;
  const seen = new Uint8Array(p.N);
  for (const c of p.cells) {
    if (seen[c]) continue;
    const q = [c];
    seen[c] = 1;
    for (let i = 0; i < q.length; i++) for (const y of p.adj[q[i]!]!) if (!seen[y] && val[y] === val[c]) {
      seen[y] = 1;
      q.push(y);
    }
    if (q.length !== val[c]) return false;
  }
  return true;
}
export const isSolved = (p: Puz, val: ArrayLike<number>): boolean => validate(p, val);

/** 解を ぜんぶ（limit 個まで）。安い 手筋で 絞りながら 深さ優先。 */
export function solveAll(p: Puz, limit = 2): string[] {
  const out: string[] = [];
  const rec = (c0: Uint16Array): void => {
    if (out.length >= limit) return;
    const cand = Uint16Array.from(c0);
    const r = propagate(p, cand, CHEAP);
    if (r.contra) return;
    let best = -1;
    let bn = 99;
    for (const c of p.cells) {
      const k = pcount(cand[c]!);
      if (k > 1 && k < bn) {
        bn = k;
        best = c;
      }
    }
    if (best < 0) {
      const val = valsOf(p, cand);
      if (validate(p, val)) out.push(solString(p, val));
      return;
    }
    for (let v = 1; v <= p.m; v++) {
      if (!(cand[best]! & bit(v))) continue;
      const t = Uint16Array.from(cand);
      t[best] = bit(v);
      rec(t);
    }
  };
  rec(initCand(p));
  return out;
}
export const solString = (p: Puz, val: ArrayLike<number>): string => Array.from({ length: p.N }, (_, i) => (p.hole[i] ? '#' : String(val[i]))).join('');

// ---------------------------------------------------------------- まちがい（赤）
export interface Comp2 {
  v: number;
  cells: number[];
  closed: boolean; // となりに まだの マスが ない
}
/** プレイヤーの 盤（0 = まだ）の むれ。 */
export function boardComps(p: Puz, val: ArrayLike<number>): { id: Int16Array; list: Comp2[] } {
  const id = new Int16Array(p.N).fill(-1);
  const list: Comp2[] = [];
  for (const c of p.cells) {
    if (id[c]! >= 0 || !val[c]) continue;
    const k = list.length;
    const cs = [c];
    id[c] = k;
    for (let q = 0; q < cs.length; q++) for (const y of p.adj[cs[q]!]!) if (id[y]! < 0 && val[y] === val[c]) {
      id[y] = k;
      cs.push(y);
    }
    let closed = true;
    for (const z of cs) for (const y of p.adj[z]!) if (!val[y]) closed = false;
    list.push({ v: val[c]!, cells: cs, closed });
  }
  return { id, list };
}
/** 赤 = ルール違反が 確実な ところ（むれが 数字より 大きい / とじたのに 数字に たりない / ひもの 両端が ちがう）。正解に 向かう 途中では 出ない。 */
export function errorsOf(p: Puz, val: ArrayLike<number>): Set<number> {
  const out = new Set<number>();
  const { list } = boardComps(p, val);
  for (const co of list) if (co.cells.length > co.v || (co.closed && co.cells.length < co.v)) for (const c of co.cells) out.add(c);
  for (const [a, b] of p.links) if (val[a] && val[b] && val[a] !== val[b]) out.add(a).add(b);
  return out;
}

// ---------------------------------------------------------------- ヒント
export type Hint =
  | { kind: 'done' }
  | { kind: 'mistake'; cells: number[]; text: string }
  | { kind: 'move'; rule: number; name: string; text: string; cells: number[]; answer: [number, number][] };

/** val = 今の 盤（0 = まだ）。sol = 正解の 文字列。 */
export function hintFor(p: Puz, val: ArrayLike<number>, sol: string, allow: number): Hint {
  if (isSolved(p, val)) return { kind: 'done' };
  const wrong: number[] = [];
  for (const c of p.cells) if (!p.giv[c] && val[c] && String(val[c]) !== sol[c]) wrong.push(c);
  if (wrong.length) return { kind: 'mistake', cells: wrong, text: 'ここの猫は違うみたい（オレンジのところ）。消すか、戻して見て' };
  // まず プレイヤーが 入れた 数字も つかって、だめなら ヒントの 数字だけから 解いた 道すじで 次の 1 手を さがす
  for (const start of [val, null]) {
    const cand = initCand(p, start ?? undefined);
    for (let guard = 0; guard < 400; guard++) {
      const s = findStep(p, cand, allow);
      if (s === CONTRA || !s) break;
      applyStep(cand, s);
      const ans: [number, number][] = [];
      for (const c of p.cells) if (!val[c] && single(cand[c]!)) ans.push([c, valOf(cand[c]!)]);
      if (ans.length) {
        // この 手筋で きまった マスだけ（もっと 前に きまった マスは 手筋が ちがう）
        const only = ans.filter(([c]) => s.put.some(([x]) => x === c) || s.elim.some(([x]) => x === c));
        const m = RULE_BY_ID[s.rule]!;
        // ヒント 1 回 = 1 箇所。同時に きまる マスが 複数でも、盤の 上から 左の 順で 先頭の 1 マスだけ 進める（のこりは 次の ヒント）
        const pick = (only.length ? only : ans).reduce((a, b) => (b[0] < a[0] ? b : a));
        return { kind: 'move', rule: s.rule, name: m.name, text: m.text, cells: s.why.length ? s.why : only.map(([c]) => c), answer: [pick] };
      }
    }
  }
  // 手筋で 進めない とき（ふつうは 起きない）: 正解の 数字を 1 つ 教える
  for (const c of p.cells) if (!val[c]) return { kind: 'move', rule: -1, name: 'ここはこの猫', text: 'ここはこの猫が入る', cells: [], answer: [[c, Number(sol[c])]] };
  return { kind: 'done' };
}

// ---------------------------------------------------------------- でたらめ成功率
/** あいている マスに 1〜m を でたらめに 入れて 正解に なる 確率（唯一解）の 常用対数の 符号を かえた もの。 */
export function randomLog10(p: Puz): number {
  let blanks = 0;
  for (const c of p.cells) if (!p.giv[c]) blanks++;
  return blanks * Math.log10(p.m);
}

// ---------------------------------------------------------------- 画面用の 小道具
/** 面の 説明（1 面目は ワールドの 説明、2〜5 面目は その 面で 使う いちばん あたらしい 手筋）。 */
export function tipFor(wi: number, li: number, use: number[]): string {
  if (li === 0) return WORLD_TEXT[wi]!.teach;
  const cand = use.filter((r) => r !== R.SEP && r !== R.LINK);
  if (!cand.length) return '';
  cand.sort((a, b) => RULE_BY_ID[b]!.world - RULE_BY_ID[a]!.world || b - a);
  return `手筋「${RULE_BY_ID[cand[0]!]!.name}」`;
}
export const WORLD_NAMES = WORLD_TEXT.map((w) => w.name);

/** 数字ごとの 色（むれの 色）。 */
export const VALUE_COLORS = ['#ffffff', '#f4798f', '#f7a548', '#f2d23c', '#7cc95a', '#3fbf9b', '#4fb4e8', '#6a85e6', '#a974e0', '#b8845a'];
