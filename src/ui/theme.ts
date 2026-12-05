// ワールドごとの パレット。むれの 色は 数字（1〜9）を あらわす ので、同じ ワールドの 中では ちがう 色相に ばらす。
// 盤の 外わく・ページの 地の 色・数字ボタンの 色も ここから 引く。（論理は logic.ts。ここは 見た目だけ）
import { VALUE_COLORS } from '../logic.ts';

export const INK = '#3b2a3c';

export interface Theme {
  id: number;
  name: string;
  colors: string[]; // 0..9（0 は 使わない）
  bg: string; // ページの 地
  tray: string; // 盤の おぼん（マスの すきまに 見える 色）
  trayEdge: string;
  tile: string; // 空の マス
  glow: string; // クリアの 光
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const hex2 = (v: number): string => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
function hsl(h: number, s: number, l: number): string {
  const S = s / 100;
  const L = l / 100;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return `#${hex2(f(0) * 255)}${hex2(f(8) * 255)}${hex2(f(4) * 255)}`;
}
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
/** 白と まぜる（k = 0..1 で 白に 近づく） */
export function lighten(hex: string, k: number): string {
  const [r, g, b] = rgb(hex);
  return `#${hex2(r + (255 - r) * k)}${hex2(g + (255 - g) * k)}${hex2(b + (255 - b) * k)}`;
}
/** こくする（k = 0..1 で くらく） */
export function deepen(hex: string, k: number): string {
  const [r, g, b] = rgb(hex);
  return `#${hex2(r * (1 - k))}${hex2(g * (1 - k))}${hex2(b * (1 - k))}`;
}

const mk = (h0: number, s: number, l: number): string[] => ['#ffffff', ...Array.from({ length: 9 }, (_, k) => hsl((h0 + k * 40) % 360, Math.max(s, 72), 68 + (k % 2 ? -6 : 4)))];

const RAW: { name: string; colors: string[]; bg: string; tray: string; trayEdge: string; tile: string; glow: string }[] = [
  { name: 'はじめての群れ', colors: VALUE_COLORS.slice(), bg: '#f6f5ef', tray: '#ece5d8', trayEdge: '#ddd3c2', tile: '#fffdf8', glow: '#f3c55a' },
  { name: '届かない', colors: mk(172, 58, 84), bg: '#f1f6f4', tray: '#dfeae8', trayEdge: '#cadad7', tile: '#fbfefd', glow: '#7fd6c8' },
  { name: 'とおりみち', colors: mk(14, 74, 85), bg: '#f8f3ec', tray: '#efe2d2', trayEdge: '#e0cfba', tile: '#fffcf6', glow: '#f3a45a' },
  { name: 'あふれる', colors: mk(338, 66, 89), bg: '#f8f2f4', tray: '#f0e1e6', trayEdge: '#e2cdd5', tile: '#fffbfc', glow: '#f08fb0' },
  { name: '囲まれた部屋', colors: mk(252, 52, 87), bg: '#f3f1f7', tray: '#e4dfef', trayEdge: '#d2cbe3', tile: '#fdfcff', glow: '#a99be8' },
  { name: 'しきり', colors: mk(96, 54, 84), bg: '#f3f6ee', tray: '#e3ead6', trayEdge: '#d0dbbd', tile: '#fdfef9', glow: '#9ed36a' },
  { name: 'あなぼこ', colors: mk(204, 46, 84), bg: '#eff1f5', tray: '#dde2ec', trayEdge: '#c9d0de', tile: '#fafbfe', glow: '#7aa8e0' },
  { name: 'ひも', colors: mk(352, 76, 87), bg: '#f8f1ef', tray: '#f0dfda', trayEdge: '#e2cbc4', tile: '#fffbfa', glow: '#f2828e' },
];

export const THEMES: Theme[] = RAW.map((r, i) => ({ id: i, ...r }));
export const themeOf = (wi: number): Theme => THEMES[Math.max(0, wi) % THEMES.length]! // 20 グループ → 8 色を くりかえす;

// ---- バネ（Motion の spring と 同じ 二次の 減衰ばね）。CSS の linear() に 焼いて 変数に 入れる ----
/** stiffness / damping / mass から 0→1 の 応答曲線を 標本化して CSS linear() に する */
export function springCss(stiffness = 420, damping = 17, mass = 1, steps = 36): { easing: string; ms: number } {
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const x = (t: number): number => {
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  };
  let T = 0.1;
  while (T < 3 && Math.abs(1 - x(T)) + Math.abs(x(T) - x(T - 0.02)) > 0.004) T += 0.02;
  const pts = Array.from({ length: steps + 1 }, (_, i) => x((i / steps) * T).toFixed(4));
  pts[steps] = '1';
  return { easing: `linear(${pts.join(',')})`, ms: Math.round(T * 1000) };
}
