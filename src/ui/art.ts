// 絵はすべてコード製の SVG（画像ファイルは持たない）。
// むれ = 色ぬりの かたまり。できあがった むれには 猫の みみが つく。

import { VALUE_COLORS } from '../logic.ts';

export const INK = '#3b2a3c';
const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;

/** できあがった むれの 猫の みみ（マス 0,0 〜 t,t の 上の ふち）。 */
/** 色を すこし こくする（みみの 色）。 */
export function shade(hex: string): string {
  const k = (i: number): number => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.82);
  return `rgb(${k(1)},${k(3)},${k(5)})`;
}
export function earsCell(t: number, color: string): string {
  const fill = shade(color);
  const w = t * 0.3;
  const h = t * 0.26;
  const x1 = t * 0.1;
  const x2 = t * 0.9 - w;
  const sw = Math.max(1, t * 0.035);
  const ear = (x: number, tilt: number): string => `<path d="M${x} ${h + t * 0.02} L${x + w / 2 + tilt} ${t * 0.015} L${x + w} ${h + t * 0.02} Z" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" />`;
  return ear(x1, -w * 0.12) + ear(x2, w * 0.12);
}

/** ヘルプ・凡例用の 絵（100×100） */
export function pieceSvg(kind: string, cls = 'lg-svg'): string {
  const bg = (fill: string, x = 4, w = 92): string => `<rect x="${x}" y="14" width="${w}" height="72" rx="14" fill="${fill}" stroke="#b9a9d6" stroke-width="3" />`;
  let body = '';
  if (kind === 'wall') {
    body = `<rect x="4" y="14" width="92" height="72" rx="14" fill="#f5ecb3" stroke="#b9a9d6" stroke-width="3" /><rect x="50" y="14" width="46" height="72" rx="14" fill="#bfcff6" stroke="none" /><rect x="50" y="14" width="10" height="72" fill="#bfcff6" /><path d="M50 10 V90" stroke="${INK}" stroke-width="9" stroke-linecap="round" />`;
  } else if (kind === 'hole') {
    body = `<rect x="4" y="14" width="92" height="72" rx="14" fill="#6d6385" stroke="#4a4160" stroke-width="3" /><circle cx="50" cy="50" r="13" fill="#4a4160" /><path d="M32 42 L38 30 L45 40 M55 40 L62 30 L68 42" fill="#4a4160" />`;
  } else if (kind === 'link') {
    body = `<rect x="4" y="14" width="92" height="72" rx="14" fill="#b6e3c6" stroke="#b9a9d6" stroke-width="3" /><rect x="28" y="38" width="44" height="24" rx="12" fill="#e8788a" stroke="#a8465a" stroke-width="3" /><path d="M40 42 L46 58 M50 42 L56 58 M60 42 L66 58" stroke="#fff" stroke-width="2.4" stroke-linecap="round" />`;
  } else if (kind === 'ears') {
    body = bg('#f8c9d6') + `<g transform="translate(14 -2) scale(0.72)">${earsCell(100, '#f8c9d6')}</g><text x="50" y="62" text-anchor="middle" font-size="40" font-weight="800" fill="${INK}" font-family="'Noto Sans JP','Yu Gothic',Arial,sans-serif">2</text>`;
  }
  return wrap(100, 100, body, cls);
}

// あそびかた用の 4×4 の 例（できあがり）
const DEMO = ['1333', '4422', '4413', '2233'];
const DEMO_GIV = new Set([0, 2, 4, 11, 10, 15, 12]);
function demoBoard(s: number, o0: number, opts: { ears: boolean; numbers: boolean; givOnly: boolean }): string {
  let o = '';
  const val = (i: number): number => Number(DEMO[Math.floor(i / 4)]![i % 4]);
  // むれ
  const id: number[] = new Array(16).fill(-1);
  let k = 0;
  const first: number[] = [];
  for (let i = 0; i < 16; i++) {
    if (id[i]! >= 0) continue;
    const q = [i];
    id[i] = k;
    for (let h = 0; h < q.length; h++) {
      const c = q[h]!;
      for (const y of [c % 4 < 3 ? c + 1 : -1, c % 4 > 0 ? c - 1 : -1, c + 4 < 16 ? c + 4 : -1, c >= 4 ? c - 4 : -1]) if (y >= 0 && id[y]! < 0 && val(y) === val(c)) {
        id[y] = k;
        q.push(y);
      }
    }
    first.push(i);
    k++;
  }
  for (let i = 0; i < 16; i++) o += `<rect x="${o0 + (i % 4) * s}" y="${o0 + Math.floor(i / 4) * s}" width="${s}" height="${s}" fill="${opts.givOnly && !DEMO_GIV.has(i) ? '#fffdf8' : VALUE_COLORS[val(i)]}" stroke="rgba(60,40,70,.14)" stroke-width="1" />`;
  const edge = (x1: number, y1: number, x2: number, y2: number): string => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" />`;
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c;
      if (opts.givOnly) continue;
      if (c < 3 && id[i] !== id[i + 1]) o += edge(o0 + (c + 1) * s, o0 + r * s, o0 + (c + 1) * s, o0 + (r + 1) * s);
      if (r < 3 && id[i] !== id[i + 4]) o += edge(o0 + c * s, o0 + (r + 1) * s, o0 + (c + 1) * s, o0 + (r + 1) * s);
    }
  o += `<rect x="${o0}" y="${o0}" width="${4 * s}" height="${4 * s}" fill="none" stroke="${INK}" stroke-width="2.4" />`;
  if (opts.ears) for (const i of first) o += `<g transform="translate(${o0 + (i % 4) * s} ${o0 + Math.floor(i / 4) * s})">${earsCell(s, VALUE_COLORS[val(i)]!)}</g>`;
  if (opts.numbers)
    for (let i = 0; i < 16; i++) {
      if (opts.givOnly && !DEMO_GIV.has(i)) continue;
      o += `<text x="${o0 + (i % 4) * s + s / 2}" y="${o0 + Math.floor(i / 4) * s + s * 0.7}" text-anchor="middle" font-size="${s * 0.58}" font-weight="800" fill="${INK}" font-family="'Noto Sans JP','Yu Gothic',Arial,sans-serif">${val(i)}</text>`;
    }
  return o;
}
/** あそびかた用: 4×4 の 小さな 例（ヒントの 数字だけ と、できあがり） */
export function demoSvg(): string {
  const s = 22;
  const left = demoBoard(s, 6, { ears: false, numbers: true, givOnly: true });
  const right = demoBoard(s, 6, { ears: true, numbers: true, givOnly: false });
  return `<svg viewBox="0 0 220 100" class="demo" aria-hidden="true"><g>${left}</g><path d="M104 50 h14 m-5 -6 l6 6 l-6 6" fill="none" stroke="#8a78b8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /><g transform="translate(120 0)">${right}</g></svg>`;
}

/** アプリアイコン: 色ぬりの むれと 猫の みみ */
export function iconSvg(): string {
  const s = 17;
  const o0 = 16;
  let o = `<rect width="100" height="100" fill="#f6f5ef" />`;
  o += `<rect x="8" y="8" width="84" height="84" rx="18" fill="#fff" stroke="${INK}" stroke-width="4" />`;
  o += `<g transform="translate(${o0 - 6} ${o0 - 6})">${demoBoard(s, 4, { ears: true, numbers: true, givOnly: false })}</g>`;
  return o;
}

/** ホームの 絵: むれが ゆらゆら（CSS） */
export function heroHtml(): string {
  const s = 66;
  const o0 = 18;
  const val = (i: number): number => Number(DEMO[Math.floor(i / 4)]![i % 4]);
  // むれごとに 動かす
  const id: number[] = new Array(16).fill(-1);
  const groups: number[][] = [];
  for (let i = 0; i < 16; i++) {
    if (id[i]! >= 0) continue;
    const q = [i];
    id[i] = groups.length;
    for (let h = 0; h < q.length; h++) {
      const c = q[h]!;
      for (const y of [c % 4 < 3 ? c + 1 : -1, c % 4 > 0 ? c - 1 : -1, c + 4 < 16 ? c + 4 : -1, c >= 4 ? c - 4 : -1]) if (y >= 0 && id[y]! < 0 && val(y) === val(c)) {
        id[y] = groups.length;
        q.push(y);
      }
    }
    groups.push(q);
  }
  let o = `<rect x="6" y="6" width="288" height="288" rx="26" fill="#fff" stroke="${INK}" stroke-width="5" />`;
  groups.forEach((g, gi) => {
    const first = g.slice().sort((a, b) => a - b)[0]!;
    let body = '';
    for (const i of g) body += `<rect x="${o0 + (i % 4) * s}" y="${o0 + Math.floor(i / 4) * s}" width="${s}" height="${s}" fill="${VALUE_COLORS[val(i)]}" />`;
    let ed = '';
    for (const i of g) {
      const r = Math.floor(i / 4);
      const c = i % 4;
      if (c === 3 || id[i + 1] !== id[i]) ed += `M${o0 + (c + 1) * s} ${o0 + r * s}v${s}`;
      if (c === 0 || id[i - 1] !== id[i]) ed += `M${o0 + c * s} ${o0 + r * s}v${s}`;
      if (r === 3 || id[i + 4] !== id[i]) ed += `M${o0 + c * s} ${o0 + (r + 1) * s}h${s}`;
      if (r === 0 || id[i - 4] !== id[i]) ed += `M${o0 + c * s} ${o0 + r * s}h${s}`;
    }
    body += `<path d="${ed}" stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none" />`;
    body += `<g transform="translate(${o0 + (first % 4) * s} ${o0 + Math.floor(first / 4) * s})">${earsCell(s, VALUE_COLORS[val(first)]!)}</g>`;
    body += `<text x="${o0 + (first % 4) * s + s / 2}" y="${o0 + Math.floor(first / 4) * s + s * 0.7}" text-anchor="middle" font-size="${s * 0.55}" font-weight="800" fill="${INK}" font-family="'Noto Sans JP','Yu Gothic',Arial,sans-serif">${val(first)}</text>`;
    o += `<g class="hero-tw" style="animation-delay:${(gi * 0.35).toFixed(2)}s">${body}</g>`;
  });
  return `<div class="hero" role="img" aria-label="数字の ぶんだけ あつまって、猫の みみが つく むれの 絵"><svg class="hero-svg" viewBox="0 0 300 300">${o}</svg></div>`;
}
