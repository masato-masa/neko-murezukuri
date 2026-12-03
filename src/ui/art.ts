// 盤の 外の 絵は ChatGPT が 描いた 画像（images.ts）。盤の むれ・数字は draw.ts（色で 数字を 見分ける 盤の 一部）。
import { staticBoard } from './draw.ts';
import { INK, THEMES, type Theme } from './theme.ts';
import { PIECE, URL_ART } from './images.ts';

export { INK };

/** ヘルプ・凡例用の 絵。kind: ears（できた むれ）/ worry（あふれ）/ wall / hole / link */
export function pieceImg(kind: string): string {
  const src = kind === 'ears' ? URL_ART.herdSleep : kind === 'worry' ? URL_ART.herdWorry : kind === 'wall' ? PIECE.plank : kind === 'hole' ? PIECE.hole : PIECE.yarn;
  return `<img class="lg-img lg-${kind}" src="${src}" alt="" draggable="false" decoding="async" />`;
}

// あそびかた用の 4×4 の 例（できあがり）
const DEMO = [1, 3, 3, 3, 4, 4, 2, 2, 4, 4, 1, 3, 2, 2, 3, 3];
const DEMO_GIV = new Set([0, 2, 4, 11, 10, 15, 12]);
/** あそびかた用: 4×4 の 小さな 例（ヒントの 数字だけ → できあがり） */
export function demoSvg(theme: Theme = THEMES[0]!): string {
  const t = 22;
  const show = DEMO.map((_, i) => (DEMO_GIV.has(i) ? 1 : 0));
  const left = staticBoard(DEMO, 4, t, { theme, p: 'dl', gl: 8, gt: 8, giv: show, show });
  const right = staticBoard(DEMO, 4, t, { theme, p: 'dr', gl: 8, gt: 8 });
  return `<svg viewBox="0 0 224 108" class="demo" aria-hidden="true"><g>${left}</g><path d="M105 54 h14 m-5 -6 l6 6 l-6 6" fill="none" stroke="#8a78b8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /><g transform="translate(120 0)">${right}</g></svg>`;
}

/** ホームの 絵: クッションで ねむる 3 匹（ゆらゆら） */
export function heroHtml(): string {
  return `<div class="hero" role="img" aria-label="クッションで 寄りそって ねむる 3 匹の 子猫"><img class="hero-img" src="${URL_ART.herdSleep}" alt="" draggable="false" fetchpriority="high" /></div>`;
}
