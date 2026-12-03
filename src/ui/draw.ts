// 盤の 絵。ゲーム・ホーム・遊びかた・アイコンが 同じ 描き方を 使う（文字列の SVG を 返す 純粋な 関数）。
// むれ = 同じ 数字の となりあう マスを 「すきま」を うめて ひとつの ふわっとした かたまりに する。
//   できた むれ → 先頭の マスに 猫の 顔（みみ・にっこり）。あふれた / ふさがって たりない むれ → こまり顔。
import { INK, deepen, lighten, type Theme } from './theme.ts';

const f = (x: number): string => String(Math.round(x * 100) / 100);
const FONT = "var(--font),'Noto Sans JP','Yu Gothic',system-ui,sans-serif";

export const rrect = (x: number, y: number, w: number, h: number, r: number): string => `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
const box = (x: number, y: number, w: number, h: number): string => `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;

/** グラデーション類（<svg> の 中に 1 回）。p は ページの 中で かぶらない 接頭辞 */
export function defsSvg(theme: Theme, p: string): string {
  let o = '<defs>';
  for (let v = 1; v <= 9; v++) {
    const c = theme.colors[v]!;
    o += `<linearGradient id="${p}g${v}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighten(c, 0.42)}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${deepen(c, 0.07)}"/></linearGradient>`;
  }
  o += `<radialGradient id="${p}hole" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#8b81a6"/><stop offset="1" stop-color="#5d5478"/></radialGradient>`;
  o += `<linearGradient id="${p}wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6870"/><stop offset="1" stop-color="#5c424a"/></linearGradient>`;
  o += `<linearGradient id="${p}yarn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9fb0"/><stop offset="1" stop-color="#e5667c"/></linearGradient>`;
  return `${o}</defs>`;
}

export type Mood = 'happy' | 'worry';
/** 猫の 顔（マスの 中の 座標。t = マスの 大きさ）。みみ + め + くち + ほっぺ */
export function catFace(t: number, color: string, mood: Mood): string {
  const ear = deepen(color, 0.14);
  const edge = deepen(color, 0.55);
  const sw = Math.max(1, t * 0.045);
  const earPath = (m: 1 | -1): string => {
    const X = (x: number): number => (m === 1 ? x * t : t - x * t);
    const rot = mood === 'worry' ? ` transform="rotate(${m === 1 ? -28 : 28} ${f(X(0.24))} ${f(t * 0.27)})"` : '';
    return (
      `<g${rot}><path d="M${f(X(0.1))} ${f(t * 0.28)}L${f(X(0.19))} ${f(t * 0.035)}L${f(X(0.4))} ${f(t * 0.23)}Z" fill="${ear}" stroke="${edge}" stroke-width="${f(sw)}" stroke-linejoin="round"/>` +
      `<path d="M${f(X(0.17))} ${f(t * 0.24)}L${f(X(0.2))} ${f(t * 0.11)}L${f(X(0.31))} ${f(t * 0.22)}Z" fill="#f7b7c6" stroke="#f7b7c6" stroke-width="${f(sw * 0.5)}" stroke-linejoin="round"/></g>`
    );
  };
  let o = earPath(1) + earPath(-1);
  const ey = t * 0.37;
  const w = t * 0.07;
  const pen = `fill="none" stroke="${INK}" stroke-width="${f(Math.max(1, t * 0.055))}" stroke-linecap="round" stroke-linejoin="round"`;
  if (mood === 'happy') {
    for (const x of [0.3, 0.7]) o += `<path d="M${f(x * t - w)} ${f(ey + t * 0.03)}Q${f(x * t)} ${f(ey - t * 0.07)} ${f(x * t + w)} ${f(ey + t * 0.03)}" ${pen}/>`;
    o += `<path d="M${f(t * 0.45)} ${f(t * 0.435)}Q${f(t * 0.475)} ${f(t * 0.485)} ${f(t * 0.5)} ${f(t * 0.435)}Q${f(t * 0.525)} ${f(t * 0.485)} ${f(t * 0.55)} ${f(t * 0.435)}" fill="none" stroke="${INK}" stroke-width="${f(Math.max(0.8, t * 0.03))}" stroke-linecap="round"/>`;
    o += `<ellipse cx="${f(t * 0.16)}" cy="${f(t * 0.45)}" rx="${f(t * 0.06)}" ry="${f(t * 0.035)}" fill="#ff7f9a" opacity=".38"/><ellipse cx="${f(t * 0.84)}" cy="${f(t * 0.45)}" rx="${f(t * 0.06)}" ry="${f(t * 0.035)}" fill="#ff7f9a" opacity=".38"/>`;
  } else {
    o += `<path d="M${f(0.24 * t)} ${f(ey - t * 0.05)}L${f(0.34 * t)} ${f(ey)}L${f(0.24 * t)} ${f(ey + t * 0.05)}" ${pen}/><path d="M${f(0.76 * t)} ${f(ey - t * 0.05)}L${f(0.66 * t)} ${f(ey)}L${f(0.76 * t)} ${f(ey + t * 0.05)}" ${pen}/>`;
    o += `<path d="M${f(t * 0.44)} ${f(t * 0.465)}Q${f(t * 0.5)} ${f(t * 0.41)} ${f(t * 0.56)} ${f(t * 0.465)}" fill="none" stroke="${INK}" stroke-width="${f(Math.max(0.8, t * 0.035))}" stroke-linecap="round"/>`;
    const dx = t * 0.86;
    const dy = t * 0.33;
    const s = t * 0.075;
    o += `<path d="M${f(dx)} ${f(dy - s * 1.3)}Q${f(dx + s)} ${f(dy + s * 0.2)} ${f(dx)} ${f(dy + s * 0.9)}Q${f(dx - s)} ${f(dy + s * 0.2)} ${f(dx)} ${f(dy - s * 1.3)}Z" fill="#cdeefc" stroke="#6fb4d6" stroke-width="${f(Math.max(0.8, t * 0.025))}" class="sweat"/>`;
  }
  return o;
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
      holes += `<g data-role="hole" data-cell="${i}"><path d="${rrect(x, y, s, s, r)}" fill="url(#${p}hole)"/><ellipse cx="${f(ox(i) + t / 2)}" cy="${f(oy(i) + t * 0.58)}" rx="${f(t * 0.3)}" ry="${f(t * 0.24)}" fill="#34304a" opacity=".85"/>` +
        `<g class="hole-eyes"><ellipse cx="${f(ox(i) + t * 0.4)}" cy="${f(oy(i) + t * 0.56)}" rx="${f(t * 0.05)}" ry="${f(t * 0.075)}" fill="#ffd45a"/><ellipse cx="${f(ox(i) + t * 0.6)}" cy="${f(oy(i) + t * 0.56)}" rx="${f(t * 0.05)}" ry="${f(t * 0.075)}" fill="#ffd45a"/></g></g>`;
    } else base += rrect(ox(i) + i0, oy(i) + i0, t - g, t - g, r);
  }
  cells += `<path d="${base}" fill="${theme.tile}"/>${holes}`;
  // むれ
  const faces: { i: number; mood: Mood; color: string; fresh: boolean }[] = [];
  const faceOf = new Map<number, Mood>();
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
    if (done || bad) {
      faceOf.set(first, done ? 'happy' : 'worry');
      faces.push({ i: first, mood: done && !bad ? 'happy' : 'worry', color, fresh: !!b.fresh?.has(first) });
    }
  }
  // しきり・ひも
  let lines = '';
  if (b.wallDraw.length) {
    const wd = Math.max(3.6, t * 0.15);
    let d = '';
    for (const [a, c] of b.wallDraw) {
      const x = ox(a);
      const y = oy(a);
      d += c === a + 1 ? `M${f(x + t)} ${f(y + i0 * 0.4)}V${f(y + t - i0 * 0.4)}` : `M${f(x + i0 * 0.4)} ${f(y + t)}H${f(x + t - i0 * 0.4)}`;
    }
    lines += `<g data-role="wall"><path d="${d}" stroke="rgba(60,30,40,.22)" stroke-width="${f(wd + 1.6)}" stroke-linecap="round" fill="none" transform="translate(0 1.2)"/><path d="${d}" stroke="url(#${p}wall)" stroke-width="${f(wd)}" stroke-linecap="round" fill="none"/><path d="${d}" stroke="#fff" stroke-opacity=".55" stroke-width="${f(Math.max(0.8, wd * 0.16))}" stroke-dasharray="${f(wd * 0.45)} ${f(wd * 0.62)}" stroke-linecap="round" fill="none"/></g>`;
  }
  for (const [a, c] of b.links) {
    const cx = (ox(a) + ox(c)) / 2 + t / 2;
    const cy = (oy(a) + oy(c)) / 2 + t / 2;
    const horiz = c === a + 1;
    const L = t * 0.44;
    const W = t * 0.22;
    const w2 = horiz ? L : W;
    const h2 = horiz ? W : L;
    let st = '';
    for (const k of [-0.28, 0, 0.28]) st += horiz ? `M${f(cx + k * L - W * 0.18)} ${f(cy + W * 0.38)}L${f(cx + k * L + W * 0.18)} ${f(cy - W * 0.38)}` : `M${f(cx - W * 0.38)} ${f(cy + k * L + W * 0.18)}L${f(cx + W * 0.38)} ${f(cy + k * L - W * 0.18)}`;
    lines += `<g data-role="link" data-cell="${a}"><rect x="${f(cx - w2 / 2)}" y="${f(cy - h2 / 2 + 1)}" width="${f(w2)}" height="${f(h2)}" rx="${f(W / 2)}" fill="rgba(60,30,40,.22)"/><rect x="${f(cx - w2 / 2)}" y="${f(cy - h2 / 2)}" width="${f(w2)}" height="${f(h2)}" rx="${f(W / 2)}" fill="url(#${p}yarn)" stroke="#a8465a" stroke-width="${f(Math.max(1, t * 0.035))}"/><path d="${st}" stroke="#fff" stroke-opacity=".75" stroke-width="${f(Math.max(0.8, t * 0.03))}" stroke-linecap="round"/></g>`;
  }
  // 数字・顔
  let nums = '';
  const motion = b.motion !== false;
  for (let i = 0; i < N; i++) {
    const v = b.st[i]!;
    if (!v || b.hole[i]) continue;
    const given = !!b.giv[i];
    const mood = faceOf.size ? faces.find((x) => x.i === i) : undefined;
    const fs = mood ? t * 0.46 : t * 0.56;
    const base = mood ? t * 0.86 : t * 0.7;
    let inner = '';
    if (mood) inner += `<g class="face${mood.fresh ? ' face-in' : ''}">${catFace(t, mood.color, mood.mood)}</g>`;
    if (given && b.plate !== false) inner += `<circle cx="${f(t / 2)}" cy="${f(base - fs * 0.34)}" r="${f(t * 0.3)}" fill="#fff" opacity=".42"/>`;
    inner += `<text x="${f(t / 2)}" y="${f(base)}" text-anchor="middle" font-size="${f(fs)}" font-weight="${given ? 800 : 700}" fill="${given ? INK : '#6a4fb0'}" stroke="rgba(255,255,255,.7)" stroke-width="${f(t * 0.07)}" paint-order="stroke" stroke-linejoin="round" font-family="${FONT}" class="num" data-role="digit">${v}</text>`;
    const put = i === b.lastPut && motion;
    nums += `<g transform="translate(${f(ox(i))} ${f(oy(i))})" class="pc" data-role="${given ? 'giv' : 'num'}" data-cell="${i}" data-v="${v}">${put ? `<circle class="rip" cx="${f(t / 2)}" cy="${f(t / 2)}" r="${f(t * 0.34)}" fill="none" stroke="${deepen(theme.colors[v]!, 0.35)}" stroke-width="${f(Math.max(1.2, t * 0.06))}"/>` : ''}<g class="pc-in${put ? ' pop' : ''}">${inner}</g></g>`;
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
