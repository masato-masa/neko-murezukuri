// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { demoSvg, pieceImg } from './art.ts';
import { isBgmOn, isOn, setBgmOn, setOn, sfx } from './sfx.ts';
import { THEMES, type Theme } from './theme.ts';
import type { Progress } from './storage.ts';
import { isNativeApp } from '../native/platform.ts';
import { openPrivacyOptions, privacyOptions } from '../native/ads.ts';

function openSheet(body: string, wire?: (root: HTMLElement, close: () => void) => void): void {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="sheet">${body}</div>`;
  document.body.appendChild(overlay);
  let closing = false;
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKey);
    sfx.back();
    overlay.classList.add('closing'); // とじる あいだは クリックを 吸わない（CSS: pointer-events: none）
    window.setTimeout(() => overlay.remove(), 170);
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === overlay || t.closest('.sheet-close')) close();
  });
  wire?.(overlay, close);
}

export function openHelpSheet(kinds = '', m = 4, theme: Theme = THEMES[0]!): void {
  const cell = (svg: string, name: string, how: string): string => `<div class="lg-cell"><span class="lg-pic">${svg}</span><span class="lg-name">${name}</span><span class="lg-how">${how}</span></div>`;
  const items = [cell(pieceImg('ears'), 'できた', 'かおがつく'), cell(pieceImg('worry'), 'あふれ', 'こまり顔')];
  if (kinds.includes('w')) items.push(cell(pieceImg('wall'), 'しきり', '群れのさかい'));
  if (kinds.includes('h')) items.push(cell(pieceImg('hole'), '穴', '盤の外'));
  if (kinds.includes('l')) items.push(cell(pieceImg('link'), 'ひも', '同じ群れ'));
  openSheet(
    `<h2 class="sheet-title">遊び方</h2>
     <ul class="help-list">
       <li>猫のボタンの点の数が、その猫のつながる数です。同じ種類の猫が隣り合ってできる群れは、点の数と同じ大きさになります。</li>
       <li>すべてのマスを猫で埋めるとクリアです。</li>
     </ul>
     <div class="lg-grid">${items.join('')}</div>
     <h3 class="sheet-subtitle">操作</h3>
     <ul class="help-list">
       <li>猫のボタンを選んで、マスをタップ。なぞると続けて置けます。</li>
       <li>けしごむで消します。困ったらヒントを使えます。</li>
     </ul>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
  );
}

export function openSettingsSheet(): void {
  openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <div class="sheet-row static">
       <span>BGM</span>
       <button class="switch bgm-toggle" type="button" role="switch" aria-checked="${isBgmOn()}" aria-label="BGM の入切"></button>
     </div>
     ${isNativeApp ? `<button class="sheet-row privacy-btn" type="button"${privacyOptions.required ? '' : ' hidden'}>広告とプライバシーの設定</button>` : ''}
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
    (root) => {
      // アプリ版で、UMP が必要と言った地域（EEA・英国など）にだけ出す。Web 版・日本では出ない。
      const pb = root.querySelector<HTMLButtonElement>('.privacy-btn');
      pb?.addEventListener('click', () => void openPrivacyOptions());
      if (pb) {
        const off = privacyOptions.subscribe(() => {
          pb.hidden = !privacyOptions.required;
        });
        new MutationObserver(() => {
          if (!root.isConnected) {
            off();
          }
        }).observe(document.body, { childList: true });
      }
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        t.setAttribute('aria-checked', String(next));
      });
      const b = root.querySelector<HTMLButtonElement>('.bgm-toggle')!;
      b.addEventListener('click', () => {
        const next = !isBgmOn();
        setBgmOn(next);
        b.setAttribute('aria-checked', String(next));
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): void {
  openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">記録を全部消す</button>
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">閉じる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        if (!window.confirm('記録を全部消しますか？')) return;
        store.clear();
        status.textContent = '記録を消しました。';
        refresh();
      });
    },
  );
}
