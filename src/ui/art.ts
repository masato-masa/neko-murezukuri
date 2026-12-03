// 絵はすべてコード製の SVG（画像ファイルは持たない）。描き方は draw.ts（ゲームの 盤と 同じ）。
import { staticBoard } from './draw.ts';
import { INK, THEMES, type Theme } from './theme.ts';

export { INK };
const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;

/** ヘルプ・凡例用の 絵（100×100）。kind: ears（できた むれ）/ worry（あふれ）/ wall / hole / link */
export function pieceSvg(kind: string, theme: Theme = THEMES[0]!, cls = 'lg-svg'): string {
  const base = { theme, p: `lg${kind}`, gl: 6, gt: 14, tray: true, open: true };
  let body = '';
  if (kind === 'ears') body = staticBoard([2, 2, 0, 0], 2, 44, { ...base, open: false });
  else if (kind === 'worry') body = staticBoard([2, 2, 2, 0], 2, 44, { ...base, open: false });
  else if (kind === 'wall') body = staticBoard([4, 0, 0, 5], 2, 44, { ...base, wallDraw: [[0, 1], [2, 3]], walls: [0, 4] });
  else if (kind === 'hole') body = staticBoard([3, 0, 3, 0], 2, 44, { ...base, hole: [0, 1, 0, 0] });
  else if (kind === 'link') body = staticBoard([3, 3, 0, 0], 2, 44, { ...base, links: [[0, 1]] });
  return wrap(100, 100, body, cls);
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

/** アプリアイコン: むれと 猫の 顔 */
export function iconSvg(): string {
  const theme = THEMES[0]!;
  return `<defs><linearGradient id="icbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff9ef"/><stop offset="1" stop-color="#f1e6d6"/></linearGradient></defs><rect width="100" height="100" fill="#f6f5ef"/><rect x="5" y="5" width="90" height="90" rx="22" fill="url(#icbg)" stroke="#d9c9b4" stroke-width="2"/>` + staticBoard(DEMO, 4, 20, { theme, p: 'ic', gl: 10, gt: 10, tray: false });
}

/** ホームの 絵: むれが ゆらゆら（CSS） */
export function heroHtml(theme: Theme = THEMES[0]!): string {
  const body = staticBoard(DEMO, 4, 62, { theme, p: 'hero', gl: 26, gt: 26 });
  return `<div class="hero" role="img" aria-label="数字の ぶんだけ あつまって、猫の かおが つく むれの 絵"><svg class="hero-svg" viewBox="0 0 300 300"><rect x="6" y="6" width="288" height="288" rx="30" fill="#fff" stroke="#efe6d8" stroke-width="2"/>${body}</svg></div>`;
}

void wrap;
