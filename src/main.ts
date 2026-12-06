import './styles/base.css';
import './styles/game.css';
import './styles/menu.css';
import { Router } from './ui/router.ts';
import { springCss } from './ui/theme.ts';
import { Progress } from './ui/storage.ts';
import { renderGame } from './ui/screens/game.ts';
import { renderHome } from './ui/screens/home.ts';
import { renderSelect } from './ui/screens/select.ts';
import { sfx } from './ui/sfx.ts';
import { initAds } from './native/ads.ts';

// バネ（Motion の spring と 同じ 減衰ばね）を CSS の linear() に 焼いて 変数に 入れる。古い ブラウザは CSS 側の 既定（cubic-bezier）に もどる。
const sp = springCss(430, 16);
if (typeof CSS !== 'undefined' && CSS.supports('animation-timing-function', 'linear(0, 1)')) {
  document.documentElement.style.setProperty('--spring', sp.easing);
  document.documentElement.style.setProperty('--spring-ms', `${sp.ms}ms`);
}
const app = document.querySelector<HTMLElement>('#app')!;
const store = new Progress();
const router = new Router();
let cleanup: (() => void) | null = null;
const go = (r: Parameters<Router['go']>[0]): void => router.go(r);

router.onChange((route) => {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const deps = { store, go };
  if (route.screen === 'home') cleanup = renderHome(app, deps);
  else if (route.screen === 'select') cleanup = renderSelect(app, deps);
  else cleanup = renderGame(app, route.levelId, deps);
});
router.start();

// 押せるものすべてに音を付ける。専用の音がある操作（もどす・やり直し・ヒント・閉じる・ステージ選び）は重ねない。
const OWN_SOUND = '.undo-btn,.retry-btn,.hint-btn,.sheet-close,.stage-row';
document.addEventListener(
  'click',
  (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (b && !b.disabled && !b.matches(OWN_SOUND)) sfx.tap();
  },
  true,
);

// アプリ版だけ：画面下のバナー広告（余白は同期で確保、同意 → ATT → 初期化はあとから）
void initAds();
