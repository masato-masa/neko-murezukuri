import { ALL_LEVELS, WORLDS } from '../../levels.ts';
import { heroHtml } from '../art.ts';
import { THEMES } from '../theme.ts';
import { iconGear } from '../icons.ts';
import { openDevSheet, openSettingsSheet } from '../sheets.ts';
import type { Deps } from '../types.ts';

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const draw = (): void => {
    const total = store.total();
    const starSum = ALL_LEVELS.reduce((a, l) => a + store.stars(l.id), 0);
    const chips = WORLDS.map((w, wi) => {
      const done = w.levels.filter((l) => store.isCleared(l.id)).length;
      return `<span class="wchip${done === w.levels.length ? ' full' : ''}" style="--c:${THEMES[wi]!.colors[2]};--c2:${THEMES[wi]!.colors[5]};--p:${Math.round((done / w.levels.length) * 100)}" title="${w.id} ${w.name} ${done}/${w.levels.length}"><b>${wi + 1}</b></span>`;
    }).join('');
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <div class="home-hero">${heroHtml()}</div>
          <h1 class="home-title">ねこのむれづくり</h1>
          <p class="home-sub">数字の ぶんだけ あつまって むれを つくろう</p>
          <div class="home-worlds" aria-label="ワールドの 進み具合">${chips}</div>
          <p class="home-progress">クリア ${total} / ${ALL_LEVELS.length}　<span class="star on">★</span> ${starSum} / ${ALL_LEVELS.length * 3}</p>
          <div class="home-buttons">
            <button class="home-btn primary resume-btn" type="button">${total > 0 ? 'つづきから' : 'はじめる'}</button>
            <button class="home-btn select-btn" type="button">ステージをえらぶ</button>
          </div>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
  };
  draw();
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.resume-btn')) deps.go({ screen: 'play', levelId: store.firstUncleared() });
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.dev-pill')) openDevSheet(store, draw);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
