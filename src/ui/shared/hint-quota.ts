// ヒントの回数制限と、リワード広告による追加（パズル共通。shared-ui が唯一の出どころ。生成物なので直接編集しない）。
//
// 仕様（2026-12-09 ユーザー指定 + 推奨で補った部分）:
//  - 1 ステージにつき、新しいヒントは 3 回まで無料。4 回目からは「広告を見るとヒント 1 回分」。
//    見終えたら（報酬が付いたら）そのヒントをそのまま出す。ステージ内の残り回数は変わらない。
//  - 広告はアプリ版（Capacitor + AdMob）だけ。Web 版は広告が無いので制限もかけない（無制限）。
//    動作確認用に Web でも `?hintads` を付けると制限と案内を有効にできる（広告は即報酬の疑似）。
//  - Apple の審査・ユーザー保護のため、**広告が読み込めないとき（オフライン・在庫なし・同意なし）は
//    無料でヒントを出す**（広告を見ないとゲームを進められない状態にしない）。広告は押し付けず、
//    ダイアログで「やめる」を選べる。ヒントが無くてもステージは解ける・進める。
//  - 2 段階ヒントの 2 段目（答えを見る）は回数に数えない。数えるのは「新しいヒントを出す」ときだけ。
//  - 残り回数は、ヒントボタンの右下の丸いバッジ（data-hint-left。chrome.css）で見せる。0 のときは「AD」。
//
// 使い方（ゲーム側）:
//   const gate = createHintGate('nekomizutamari');
//   // ヒントを新しく出す直前
//   if (!(await gate.request(level.id))) return;
//   // バッジ: gate.left(level.id)（null なら無制限＝表示なし）。変わったら gate.subscribe で通知。
//   // クリアしたら gate.forget(level.id)

import { isNativeApp, nativePlatform } from '../../native/platform';

export const FREE_HINTS = 3;

/** Google 公式のテスト用ユニット ID（リワード）。本番はビルド時の環境変数 VITE_ADMOB_REWARDED_IOS / _ANDROID。 */
const TEST_REWARDED = {
  ios: 'ca-app-pub-3940256099942544/1712485313',
  android: 'ca-app-pub-3940256099942544/5224354917',
};
const env = import.meta.env as Record<string, string | undefined>;
const REWARDED_ID: string =
  (nativePlatform === 'ios' ? env.VITE_ADMOB_REWARDED_IOS : env.VITE_ADMOB_REWARDED_ANDROID) ||
  (nativePlatform === 'ios' ? TEST_REWARDED.ios : TEST_REWARDED.android);
const IS_TEST_REWARDED = REWARDED_ID.startsWith('ca-app-pub-3940256099942544/');

/** 制限と広告を有効にするか。アプリ版、または確認用の ?hintads。 */
const limited: boolean =
  isNativeApp || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('hintads'));

export type RewardedResult = 'rewarded' | 'dismissed' | 'unavailable';

/** リワード広告を 1 本見せる。unavailable は「出せなかった」（読み込み失敗・タイムアウトなど）。 */
export async function showRewardedAd(): Promise<RewardedResult> {
  if (!isNativeApp) return 'rewarded'; // ?hintads の確認用（広告なしの疑似）
  try {
    const { AdMob, RewardAdPluginEvents } = await import('@capacitor-community/admob');
    await Promise.race([
      AdMob.prepareRewardVideoAd({ adId: REWARDED_ID, isTesting: IS_TEST_REWARDED }),
      new Promise((_, rej) => window.setTimeout(() => rej(new Error('timeout')), 8000)),
    ]);
    let rewarded = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const closed = new Promise<void>((resolve) => {
      void AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
        rewarded = true;
      }).then((h) => handles.push(h));
      void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => resolve()).then((h) => handles.push(h));
      void AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => resolve()).then((h) => handles.push(h));
    });
    await AdMob.showRewardVideoAd();
    await closed;
    for (const h of handles) void h.remove().catch(() => undefined);
    return rewarded ? 'rewarded' : 'dismissed';
  } catch {
    return 'unavailable';
  }
}

export interface HintGate {
  /** 残りの無料回数。null = 制限なし（Web 版）。 */
  left(levelId: string | number): number | null;
  /** 新しいヒントを出してよいか。無料枠があれば 1 つ使って true、無ければ広告の案内を出す。 */
  request(levelId: string | number): Promise<boolean>;
  /** クリア時など、そのステージの記録を捨てる。 */
  forget(levelId: string | number): void;
  /** 残り回数の変化を知らせる（useSyncExternalStore 用）。戻り値は解除関数。 */
  subscribe(fn: () => void): () => void;
}

function ask(): Promise<boolean> {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'hint-ad-dialog';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="hint-ad-card">' +
      '<p class="hint-ad-title">ヒントを使い切りました</p>' +
      '<p class="hint-ad-text">短い広告を見ると、ヒントをもう 1 回使えます。</p>' +
      '<div class="hint-ad-row"><button type="button" class="hint-ad-no" data-sfx="off">やめる</button>' +
      '<button type="button" class="hint-ad-yes" data-sfx="off">広告を見る</button></div></div>';
    const done = (v: boolean): void => {
      wrap.remove();
      resolve(v);
    };
    wrap.querySelector('.hint-ad-no')!.addEventListener('click', () => done(false));
    wrap.querySelector('.hint-ad-yes')!.addEventListener('click', () => done(true));
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) done(false);
    });
    document.body.appendChild(wrap);
  });
}

export function createHintGate(game: string): HintGate {
  const KEY = `${game}.hintsUsed`;
  const listeners = new Set<() => void>();
  let used: Record<string, number> = {};
  try {
    used = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
  } catch {
    used = {};
  }
  const save = (): void => {
    try {
      localStorage.setItem(KEY, JSON.stringify(used));
    } catch {
      /* 保存できなくても、その場の回数は効いている */
    }
    listeners.forEach((f) => f());
  };
  let asking = false;

  return {
    left(levelId) {
      if (!limited) return null;
      return Math.max(0, FREE_HINTS - (used[String(levelId)] ?? 0));
    },
    async request(levelId) {
      if (!limited) return true;
      const id = String(levelId);
      if ((used[id] ?? 0) < FREE_HINTS) {
        used[id] = (used[id] ?? 0) + 1;
        save();
        return true;
      }
      if (asking) return false;
      asking = true;
      try {
        if (!(await ask())) return false;
        const r = await showRewardedAd();
        // 広告を出せなかったときは無料で出す（広告を見られない人をゲーム内で詰ませない）。
        return r === 'rewarded' || r === 'unavailable';
      } finally {
        asking = false;
      }
    },
    forget(levelId) {
      const id = String(levelId);
      if (!(id in used)) return;
      delete used[id];
      save();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

/** バッジ用の値（data-hint-left に入れる）。0 は広告マーク、null は属性なし。 */
export function hintBadgeValue(left: number | null): string | undefined {
  if (left === null) return undefined;
  return left > 0 ? String(left) : 'AD';
}
