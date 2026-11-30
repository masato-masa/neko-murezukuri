import { R } from '../src/logic.ts';

// 面の 設計図（build-levels と audit が 共有）。 1 ワールド = 5 面。
export interface Plan {
  sizes: number[]; // 盤の 大きさ（面ごと）
  maxV: number[]; // むれの 大きさの 上限 = 数字の 上限（面ごと）
  minV?: number[]; // いちばん 大きい むれの 下限（面ごと。小さすぎると 数字が 少なくて つまらない）
  need: Record<number, number>; // 面（0 始まり）→ その 面で なければ 解けない 手筋
  hardT?: number[]; // 難しさの めやす（面ごと。重み。条件では ない）。ワールドの 山を 前の ワールドと つなぐ
  oddsT?: number[]; // でたらめ成功率（-log10）の めやす（面ごと。重み）
  rmJ?: number[]; // 面ごとの rm（なければ rm）。盤が 大きくなる 面で ヒントを 多めに して でたらめ成功率の 急な 山を ならす
  rmSpread?: number; // 候補ごとの rm の ばらつき（既定 0.12）
  rm: number; // ヒントの 数字を 外してみる 確率（高いほど ヒントが 少ない = 難しい）
  rmW?: number; // しきり・ひもを 外してみる 確率（既定 0.5）
  holes?: number[]; // あなの 数（面ごと）
  wall0?: number[]; // しきりの 候補の 数（面ごと）。外せない ものだけが のこる
  link0?: number[]; // ひもの 候補の 数（面ごと）
  wallMin?: number; // しきりの 最低数
  linkMin?: number; // ひもの 最低数
  ramp?: number[]; // 前の 面より どれだけ 難しく したいか（面ごと、重み。条件では ない）
  sizeW?: number[]; // むれの 大きさの 出やすさ（重み。1 から）
  tryRm?: number; // ためしてみるで 外してみる 回数（TRY が 使える 面だけ）
  teach?: 'walls' | 'links'; // 1 面目で その 要素が なければ 解けない ことを 確かめる
}
export const PLAN: Plan[] = [
  { sizes: [5, 5, 5, 6, 6], maxV: [3, 4, 4, 4, 5], need: { 0: R.EXIT }, rm: 0.75, sizeW: [2, 3, 3, 2, 1] },
  { sizes: [5, 6, 6, 6, 6], maxV: [4, 4, 5, 5, 5], need: { 0: R.REACH }, rm: 0.8, sizeW: [2, 3, 3, 2, 1] },
  { sizes: [6, 6, 6, 7, 7], maxV: [4, 5, 5, 5, 6], need: { 0: R.BRIDGE }, rm: 0.85, sizeW: [2, 3, 3, 2, 1] },
  { sizes: [6, 7, 7, 7, 7], maxV: [5, 5, 6, 6, 6], need: { 0: R.OVER }, rm: 0.9, sizeW: [2, 3, 3, 2, 2, 1] },
  { sizes: [7, 7, 7, 7, 7], maxV: [5, 6, 6, 6, 7], need: { 0: R.POCKET }, rm: 0.95, sizeW: [2, 3, 3, 2, 2, 1] },
  { sizes: [7, 7, 7, 7, 8], maxV: [5, 6, 6, 7, 7], need: { 3: R.TRY, 4: R.TRY }, rm: 0.95, wall0: [4, 4, 4, 4, 4], wallMin: 1, tryRm: 8, teach: 'walls', ramp: [1, 1.2, 1.6, 1.4, 1.15], sizeW: [2, 3, 3, 2, 2, 1] },
  { sizes: [8, 8, 8, 8, 8], maxV: [6, 7, 7, 8, 8], need: { 0: R.EXACT }, rm: 0.95, hardT: [17, 19.5, 22, 25, 28], oddsT: [25, 27, 29, 31, 33], holes: [3, 3, 4, 4, 4], wall0: [3, 3, 3, 3, 3], wallMin: 0, tryRm: 8, sizeW: [2, 3, 3, 2, 2, 1] },
  { sizes: [8, 8, 8, 8, 8], maxV: [8, 8, 8, 9, 9], need: {}, rm: 0.95, hardT: [22, 25, 28, 31, 34], oddsT: [30, 32, 34, 36, 38], holes: [2, 2, 2, 2, 2], wall0: [2, 2, 2, 2, 2], link0: [4, 4, 4, 4, 4], linkMin: 1, tryRm: 8, teach: 'links', sizeW: [2, 3, 3, 2, 2, 1, 1] },
];
