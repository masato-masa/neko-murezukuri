import { ALL_LEVELS, WORLDS } from '../../levels.ts';
import { iconBack } from '../icons.ts';
import { THEMES, deepen } from '../theme.ts';
import type { Deps } from '../types.ts';

export function renderSelect(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const LOCK = `<svg class="lockic" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="2.5" fill="#cbbcb4"/><path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" fill="none" stroke="#b3a39a" stroke-width="2" stroke-linecap="round"/></svg>`;
  const worlds = WORLDS.map((w, wi) => {
    const th = THEMES[wi]!;
    let got = 0;
    const cards = w.levels
      .map((l, li) => {
        const open = store.isUnlocked(l.id);
        const stars = store.stars(l.id);
        const cleared = store.isCleared(l.id);
        got += stars;
        const num = l.id.split('-')[1];
        const c = th.colors[li + 1]!;
        return `<button class="level-card${open ? '' : ' locked'}${stars === 3 ? ' perfect' : ''}${cleared ? ' cleared' : ''}" type="button" data-level="${l.id}" style="--c:${c};--ce:${deepen(c, 0.4)}"${open ? '' : ' aria-disabled="true"'}>
            ${cleared ? '<i class="ears" aria-hidden="true"></i>' : ''}
            ${open ? '' : LOCK}
            <span class="level-num">${num}</span>
            <span class="level-stars"${open && stars > 0 ? '' : ' style="visibility:hidden"'}>${[0, 1, 2].map((i) => `<span class="star${open && i < stars ? ' on' : ''}">★</span>`).join('')}</span>
          </button>`;
      })
      .join('');
    const sw = [1, 3, 5, 7].map((k) => `<i style="background:${th.colors[k]}"></i>`).join('');
    return `<section class="world" style="--wbg:${th.tray}">
      <h2 class="world-head"><span class="world-name"><span class="swatch">${sw}</span>${w.id} ${w.name}</span><span class="world-stars"><span class="star on">★</span> ${got}/${w.levels.length * 3}</span></h2>
      <div class="level-grid">${cards}</div>
    </section>`;
  }).join('');
  root.innerHTML = `
    <div class="app select-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ</h1>
          <div class="header-actions"></div>
        </div>
        <div class="status-bar"><span class="stat"><span class="stat-label">クリア</span><span class="stat-num">${store.total()}</span><span class="stat-label">/ ${ALL_LEVELS.length}</span></span></div>
      </header>
      <div class="worlds">${worlds}</div>
    </div>`;
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'home' });
    const card = t.closest<HTMLElement>('.level-card');
    if (card && !card.classList.contains('locked')) deps.go({ screen: 'play', levelId: card.dataset.level! });
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
