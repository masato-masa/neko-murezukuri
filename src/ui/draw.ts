// 盤の 絵。ゲーム・ホーム・遊びかた・アイコンが 同じ 描き方を 使う（文字列の SVG を 返す 純粋な 関数）。
// むれ = 同じ 数字の となりあう マスを 「すきま」を うめて ひとつの ふわっとした かたまりに する。
//   できた むれ → 先頭の マスに 猫の 顔（みみ・にっこり）。あふれた / ふさがって たりない むれ → こまり顔。
import { INK, deepen, lighten, type Theme } from './theme.ts';
import { FACES, PIECE, SZ, faceIdx } from './images.ts';

const f = (x: number): string => String(Math.round(x * 100) / 100);
const FONT = "var(--font),'Noto Sans JP','Yu Gothic',system-ui,sans-serif";

export const rrect = (x: number, y: number, w: number, h: number, r: number): string => `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
const box = (x: number, y: number, w: number, h: number): string => `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;

/** グラデーション類 + 絵（<svg> の 中に 1 回）。p は ページの 中で かぶらない 接頭辞。絵は <use> で 何度でも 置く */
export function defsSvg(theme: Theme, p: string): string {
  let o = '<defs>';
  for (let v = 1; v <= 9; v++) {
    const c = theme.colors[v]!;
    o += `<linearGradient id="${p}g${v}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighten(c, 0.42)}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${deepen(c, 0.07)}"/></linearGradient>`;
  }
  FACES.forEach((u, k) => (o += `<image id="${p}face${k}" href="${u}" width="${SZ[`face${k}`]![0]}" height="${SZ[`face${k}`]![1]}"/>`));
  for (const k of ['plank', 'hole', 'yarn', 'drop'] as const) o += `<image id="${p}${k}" href="${PIECE[k]}" width="${SZ[k]![0]}" height="${SZ[k]![1]}"/>`;
  return `${o}</defs>`;
}

/** 絵（defs の <image>）を 中心 (cx, cy)・長辺 len で 置く。rot は 度 */
function put(p: string, k: string, cx: number, cy: number, len: number, rot = 0): string {
  const [w, h] = SZ[k]!;
  const s = len / Math.max(w, h);
  return `<use href="#${p}${k}" transform="translate(${f(cx)} ${f(cy)})${rot ? ` rotate(${rot})` : ''} scale(${Math.round(s * 1e4) / 1e4}) translate(${-w / 2} ${-h / 2})"/>`;
}

export type Mood = 'happy' | 'worry';
/** 猫の 顔（マスの 中の 座標。t = マスの 大きさ）。ChatGPT の 毛色の 顔を 数字ごとに 変える。あふれは ちょっと かたむけて 汗を つける */
export function catFace(t: number, v: number, mood: Mood, p: string): string {
  const s = t * 0.64;
  const cx = t / 2;
  const cy = t * 0.33;
  const face = put(p, `face${faceIdx(v)}`, cx, cy, s, mood === 'worry' ? -9 : 0);
  if (mood === 'happy') return face;
  return `<g class="face-worry">${face}</g><g class="sweat">${put(p, 'drop', t * 0.84, t * 0.26, t * 0.2)}</g>`;
}

export interface BoardIn {
  n: number;
  t: number;
  gl: number;
  gt: number;
  hole: ArrayLike<number>;
  giv: ArrayLike<number>;
  st: ArrayLike<number>;
  comps: { id: ArrayLike<number>; list: { v: number; cells: number[]; closed?: boolean }[] };
  walls: ReadonlySet<number> | number[]; // しきりの 辺 ID（2*i = i と i+1 の あいだ、2*i+1 = i と i+n の あいだ）
  links: [number, number][];
  wallDraw: [number, number][]; // しきりの 辺（となりあう 2 マス）
  theme: Theme;
  p: string; // defs の 接頭辞
  lastPut?: number;
  motion?: boolean;
  fresh?: ReadonlySet<number>; // いま できたばかりの むれの 先頭マス
  errs?: ReadonlySet<number>;
  tray?: boolean;
  digits?: boolean;
  plate?: boolean; // はじめから ある 数字の 下に 白い 丸を しく
}

export function boardLayers(b: BoardIn): { cells: string; lines: string; nums: string } {
  const { n, t, gl, gt, theme, p } = b;
  const N = n * n;
  const g = Math.max(1.2, t * 0.06);
  const i0 = g / 2;
  const r = t * 0.25;
  const ox = (i: number): number => gl + (i % n) * t;
  const oy = (i: number): number => gt + Math.floor(i / n) * t;
  const wallSet = b.walls instanceof Set ? b.walls : new Set<number>(b.walls as number[]);
  let cells = '';
  if (b.tray !== false) cells += `<rect x="${f(gl - 4)}" y="${f(gt - 4)}" width="${f(n * t + 8)}" height="${f(n * t + 8)}" rx="11" fill="${theme.tray}" stroke="${theme.trayEdge}" stroke-width="1.2"/>`;
  // 空の マス（ぜんぶの 下地。うすい むれの 下にも 見える）
  let base = '';
  let holes = '';
  for (let i = 0; i < N; i++) {
    if (b.hole[i]) {
      const x = ox(i) + i0;
      const y = oy(i) + i0;
      const s = t - g;
      holes += `<g data-role="hole" data-cell="${i}"><path d="${rrect(x, y, s, s, r)}" fill="${theme.trayEdge}" opacity=".7"/>${put(p, 'hole', ox(i) + t / 2, oy(i) + t * 0.54, t * 0.86)}</g>`;
    } else base += rrect(ox(i) + i0, oy(i) + i0, t - g, t - g, r);
  }
  cells += `<path d="${base}" fill="${theme.tile}"/>${holes}`;
  // むれ
  for (const co of b.comps.list) {
    const color = theme.colors[co.v]!;
    const first = Math.min(...co.cells);
    const done = co.cells.length === co.v;
    const bad = co.cells.length > co.v || (!!co.closed && co.cells.length < co.v);
    const cid = b.comps.id[first]!;
    let d = '';
    for (const i of co.cells) {
      d += rrect(ox(i) + i0, oy(i) + i0, t - g, t - g, r);
      const c = i % n;
      const rr = Math.floor(i / n);
      const same = (j: number): boolean => b.comps.id[j] === cid && !b.hole[j];
      const right = c < n - 1 && same(i + 1) && !wallSet.has(2 * i);
      const down = rr < n - 1 && same(i + n) && !wallSet.has(2 * i + 1);
      if (right) d += box(ox(i) + t - i0 - r, oy(i) + i0, 2 * i0 + 2 * r, t - g);
      if (down) d += box(ox(i) + i0, oy(i) + t - i0 - r, t - g, 2 * i0 + 2 * r);
      if (right && down && same(i + n + 1) && !wallSet.has(2 * (i + n)) && !wallSet.has(2 * (i + 1) + 1)) d += box(ox(i) + t - r, oy(i) + t - r, 2 * r, 2 * r);
    }
    const ow = Math.max(1.1, t * 0.042);
    const line = bad ? '#c9433f' : deepen(color, 0.34);
    const op = done || bad ? 1 : 0.62;
    const cls = `grp${done ? ' done' : ''}${bad ? ' bad' : ''}${b.fresh?.has(first) ? ' fresh' : ''}`;
    cells += `<g class="${cls}" opacity="${op}" data-comp="${co.v}"><path d="${d}" fill="${line}" stroke="${line}" stroke-width="${f(ow * 2)}" stroke-linejoin="round"/><path d="${d}" fill="url(#${p}g${co.v})"/></g>`;
  }
  // しきり・ひも
  let lines = '';
  if (b.wallDraw.length) {
    let w = '';
    for (const [a, c] of b.wallDraw) {
      const vert = c === a + 1; // となりあう 2 マスの さかいの 辺
      w += vert ? put(p, 'plank', ox(a) + t, oy(a) + t / 2, t * 0.96) : put(p, 'plank', ox(a) + t / 2, oy(a) + t, t * 0.96, 90);
    }
    lines += `<g data-role="wall" class="art-wall">${w}</g>`;
  }
  for (const [a, c] of b.links) {
    const cx = (ox(a) + ox(c)) / 2 + t / 2;
    const cy = (oy(a) + oy(c)) / 2 + t / 2;
    lines += `<g data-role="link" data-cell="${a}" class="art-link">${put(p, 'yarn', cx, cy, t * 0.6)}</g>`;
  }
  // 猫の顔（マスごと。数字は 出さない。猫の 種類 = むれの 大きさ）。あふれ・ふさがりは こまり顔
  let nums = '';
  const motion = b.motion !== false;
  const moodAt = new Map<number, Mood>();
  for (const co of b.comps.list) {
    const done = co.cells.length === co.v;
    const bad = co.cells.length > co.v || (!!co.closed && co.cells.length < co.v);
    if (bad) for (const i of co.cells) moodAt.set(i, 'worry');
    else if (done) for (const i of co.cells) moodAt.set(i, 'happy');
  }
  for (let i = 0; i < N; i++) {
    const v = b.st[i]!;
    if (!v || b.hole[i]) continue;
    const given = !!b.giv[i];
    const mood = moodAt.get(i);
    const s = t * 0.7;
    const face = put(p, `face${faceIdx(v)}`, t / 2, t * 0.52, s, mood === 'worry' ? -9 : 0);
    let inner = mood === 'worry' ? `<g class="face-worry">${face}</g><g class="sweat">${put(p, 'drop', t * 0.8, t * 0.24, t * 0.2)}</g>` : `<g class="face${mood === 'happy' && b.fresh?.has(Math.min(...(b.comps.list.find((c) => c.cells.includes(i))?.cells ?? [i]))) ? ' face-in' : ''}">${face}</g>`;
    // はじめから いる 猫は 内がわに ふちを つける（白い 丸は しかない）
    if (given) inner = `<path d="${rrect(i0 + t * 0.06, i0 + t * 0.06, t - g - t * 0.12, t - g - t * 0.12, r * 0.8)}" fill="none" stroke="${INK}" stroke-opacity=".38" stroke-width="${f(Math.max(1.4, t * 0.045))}"/>` + inner;
    const putNow = i === b.lastPut && motion;
    nums += `<g transform="translate(${f(ox(i))} ${f(oy(i))})" class="pc" data-role="${given ? 'giv' : 'num'}" data-cell="${i}" data-v="${v}">${putNow ? `<circle class="rip" cx="${f(t / 2)}" cy="${f(t / 2)}" r="${f(t * 0.34)}" fill="none" stroke="${deepen(theme.colors[v]!, 0.35)}" stroke-width="${f(Math.max(1.2, t * 0.06))}"/>` : ''}<g class="pc-in${putNow ? ' pop' : ''}">${inner}</g></g>`;
  }
  return { cells, lines, nums };
}

/** 数字の 配列（n×n）から、つながった 同じ 数字の むれを 作る（ホーム・遊びかた・アイコン用） */
export function compsOfGrid(vals: number[], n: number, open = false): { id: Int16Array; list: { v: number; cells: number[]; closed: boolean }[] } {
  const id = new Int16Array(n * n).fill(-1);
  const list: { v: number; cells: number[]; closed: boolean }[] = [];
  for (let c = 0; c < n * n; c++) {
    if (id[c]! >= 0 || !vals[c]) continue;
    const cs = [c];
    id[c] = list.length;
    for (let q = 0; q < cs.length; q++) {
      const k = cs[q]!;
      const nb = [k % n < n - 1 ? k + 1 : -1, k % n > 0 ? k - 1 : -1, k + n < n * n ? k + n : -1, k >= n ? k - n : -1];
      for (const y of nb) if (y >= 0 && id[y]! < 0 && vals[y] === vals[c]) {
        id[y] = list.length;
        cs.push(y);
      }
    }
    list.push({ v: vals[c]!, cells: cs, closed: !open });
  }
  return { id, list };
}

/** 数字の 配列から 盤を まるごと 描く（SVG の 中身）。ホーム・遊びかた・アイコン用 */
export function staticBoard(vals: number[], n: number, t: number, o: { theme: Theme; p: string; gl: number; gt: number; giv?: ArrayLike<number>; digits?: boolean; tray?: boolean; show?: ArrayLike<number>; open?: boolean; hole?: ArrayLike<number>; wallDraw?: [number, number][]; walls?: number[]; links?: [number, number][] }): string {
  const st = o.show ? Array.from(vals, (v, i) => (o.show![i] ? v : 0)) : vals;
  const comps = compsOfGrid(st, n, !!o.show || !!o.open);
  const layers = boardLayers({ n, t, gl: o.gl, gt: o.gt, hole: o.hole ?? new Array(n * n).fill(0), giv: o.giv ?? new Array(n * n).fill(1), plate: !!o.giv, st, comps, walls: o.walls ?? [], wallDraw: o.wallDraw ?? [], links: o.links ?? [], theme: o.theme, p: o.p, motion: false, tray: o.tray });
  return defsSvg(o.theme, o.p) + layers.cells + layers.lines + layers.nums;
}
