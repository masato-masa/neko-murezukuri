// 広告（AdMob）。アプリ版（Capacitor）でだけ動く。ブラウザ版（Pages）は全部 no-op。
//
// 方針:
//  - 画面下のバナーだけ。インタースティシャルは出さない。
//  - 同意（UMP）→ ATT → SDK 初期化 → バナー表示 の順。失敗してもゲームは止まらない。
//  - バナーは WebView の上に重なるので、アプリ版では画面全体の下に「バナーの高さ + セーフエリア」の
//    余白を最初から確保する（CSS: html.has-ad / --ad-h）。読み込み前・失敗時も枠は残し、レイアウトが跳ねない。
//  - 開発中は Google のテスト用 ID。本番 ID は環境変数（VITE_ADMOB_BANNER_IOS）か .env.app.local。

import { isNativeApp, nativePlatform } from './platform';

/** Google 公式のテスト用 ID（誰でも使ってよい。本番 ID と混ぜない）。 */
const TEST_BANNER = {
  ios: 'ca-app-pub-3940256099942544/2934735716',
  android: 'ca-app-pub-3940256099942544/6300978111',
};

const env = import.meta.env as Record<string, string | undefined>;
const BANNER_ID: string =
  (nativePlatform === 'ios' ? env.VITE_ADMOB_BANNER_IOS : env.VITE_ADMOB_BANNER_ANDROID) ||
  (nativePlatform === 'ios' ? TEST_BANNER.ios : TEST_BANNER.android);
const IS_TEST_ID = BANNER_ID.startsWith('ca-app-pub-3940256099942544/');

/** 標準バナー（320×50）の高さ。CSS の --ad-h と同じ */
const BANNER_H = 50;

type AdMobModule = typeof import('@capacitor-community/admob');

let admob: AdMobModule | null = null;
let starting: Promise<void> | null = null;

// UMP が「プライバシー設定（同意の取り消し）への入口を出せ」と言っているか。
// 取れない・日本など不要の地域では false のまま（= 設定にボタンを出さない）。
let privacyRequired = false;
const privacyListeners = new Set<() => void>();
function setPrivacyRequired(v: boolean): void {
  if (privacyRequired === v) return;
  privacyRequired = v;
  privacyListeners.forEach((f) => f());
}
export const privacyOptions = {
  get required(): boolean {
    return privacyRequired;
  },
  subscribe(f: () => void): () => void {
    privacyListeners.add(f);
    return () => void privacyListeners.delete(f);
  },
};

/** 起動時に 1 度呼ぶ。余白を同期で確保し、同意 → ATT → 初期化 → バナー表示。例外は外に出さない。 */
export function initAds(): Promise<void> {
  if (!isNativeApp) return Promise.resolve();
  document.documentElement.style.setProperty('--ad-h', `${BANNER_H}px`);
  document.documentElement.classList.add('has-ad');
  starting ??= (async () => {
    try {
      admob = await import('@capacitor-community/admob');
      const { AdMob, AdmobConsentStatus, BannerAdSize, BannerAdPosition } = admob;

      // 1. UMP（同意）。EEA・英国などでだけフォームが出る。
      let info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        info = await AdMob.showConsentForm();
      }

      setPrivacyRequired(String(info.privacyOptionsRequirementStatus) === 'REQUIRED');

      // 2. ATT（iOS）。まだ聞いていないときだけ。拒否されても広告は出せる（非パーソナライズ）。
      if (nativePlatform === 'ios') {
        const { status } = await AdMob.trackingAuthorizationStatus();
        if (status === 'notDetermined') await AdMob.requestTrackingAuthorization();
      }

      if (!info.canRequestAds) return;
      await AdMob.initialize();

      // 3. バナー（画面下・セーフエリアの上）
      await AdMob.showBanner({
        adId: BANNER_ID,
        adSize: BannerAdSize.BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: IS_TEST_ID,
      });
    } catch {
      /* 広告まわりの失敗でゲームを止めない（余白はそのまま） */
    }
  })();
  return starting;
}

/** 設定の「プライバシー設定」から呼ぶ（UMP で必要な場合のみ有効）。 */
export async function openPrivacyOptions(): Promise<void> {
  if (!isNativeApp || !admob) return;
  try {
    await admob.AdMob.showPrivacyOptionsForm();
    const info = await admob.AdMob.requestConsentInfo();
    setPrivacyRequired(String(info.privacyOptionsRequirementStatus) === 'REQUIRED');
  } catch {
    /* 無視 */
  }
}
