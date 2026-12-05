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
  // 盤は 6×6 固定・むれの大きさは 最大 4（2026-12-05 ユーザー指定）。難しさは 手筋・ヒントの少なさ・しきり・あな・ひもで 上げる。
  { sizes: [6, 6, 6, 6, 6], maxV: [3, 3, 4, 4, 4], need: { 0: R.EXIT }, rm: 0.7, sizeW: [2, 3, 3, 2] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: { 0: R.REACH }, rm: 0.78, sizeW: [2, 3, 3, 2] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: { 0: R.BRIDGE }, rm: 0.84, sizeW: [2, 3, 3, 3] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: { 0: R.OVER }, rm: 0.88, sizeW: [1, 3, 3, 3] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: { 0: R.POCKET }, rm: 0.92, sizeW: [1, 3, 3, 3] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: { 3: R.TRY, 4: R.TRY }, rm: 0.95, hardT: [13, 15, 17, 19, 20.5], oddsT: [12.0, 12.2, 12.4, 12.6, 12.8], wall0: [4, 4, 4, 4, 4], wallMin: 1, tryRm: 8, teach: 'walls', ramp: [1, 1.2, 1.6, 1.4, 1.15], sizeW: [1, 3, 3, 3] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: {}, rm: 0.95, hardT: [21.6, 22.0, 22.5, 22.9, 23.4], oddsT: [13.0, 13.2, 13.4, 13.6, 13.8], holes: [2, 2, 2, 2, 2], wall0: [3, 3, 3, 3, 3], wallMin: 0, tryRm: 8, sizeW: [1, 3, 3, 3] },
  { sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: {}, rm: 0.95, hardT: [23.7, 24.0, 24.4, 24.7, 25.0], oddsT: [14.0, 14.2, 14.4, 14.6, 14.8], holes: [2, 2, 2, 2, 2], wall0: [2, 2, 2, 2, 2], link0: [4, 4, 4, 4, 4], linkMin: 1, tryRm: 8, teach: 'links', sizeW: [1, 3, 3, 3] },
];

// 9〜20 ワールド（41〜100 面目）: 手筋・しきり・あな・ひもが 出そろった あと。難しさは 面ごとに じわじわ 上げる
// （ヒントの 少なさ rm・ためしてみるの 回数・しきり/ひもの 候補の 数）。100 面目が いちばん 難しい。
export const hardCurve = (L: number): number => 25.0 * Math.pow(1.8, (L - 40) / 60); // L = 通し番号（1 始まり）。41 面目 25.4 → 100 面目 45（候補の 上限が 47 ほど）
export const oddsCurve = (L: number): number => 14.8 + 2.2 * ((L - 40) / 60);
for (let g = 8; g < 20; g++) {
  const Ls = [0, 1, 2, 3, 4].map((j) => g * 5 + j + 1);
  const hardT = Ls.map((L) => Math.round(hardCurve(L) * 10) / 10);
  PLAN.push({
    sizes: [6, 6, 6, 6, 6], maxV: [4, 4, 4, 4, 4], need: {}, rm: 0.96 + 0.03 * ((g - 8) / 11), rmSpread: 0.05,
    hardT, oddsT: Ls.map((L) => Math.round(oddsCurve(L) * 10) / 10),
    ramp: hardT.map((h, j) => (j ? h / hardT[j - 1]! : 1)),
    holes: [2, 2, 2, 2, 2], wall0: [0, 1, 2, 3, 4].map((j) => 3 + ((g + j) % 3)), link0: [0, 1, 2, 3, 4].map((j) => 4 + ((g * 2 + j) % 4)),
    wallMin: 0, tryRm: 8 + Math.floor((g - 8) / 3), sizeW: [1, 3, 3, 3],
  });
}

// 1〜5 ワールド（1〜25 面目）: 100 面を 通して 難しさが 戻らないよう、通し番号で 一直線に 上げる めやすを 置く（重み。条件ではない）
for (let g = 0; g < 5; g++) {
  const hardT = [0, 1, 2, 3, 4].map((j) => Math.round((1.8 + (g * 5 + j) * (10.6 / 24)) * 10) / 10);
  PLAN[g]!.hardT = hardT;
  PLAN[g]!.ramp = hardT.map((h, j) => (j ? h / hardT[j - 1]! : 1));
}
