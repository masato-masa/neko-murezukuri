import { maybeShowInterstitial } from '../../native/ads.ts';
import { createHintGate, hintBadgeValue } from '../shared/hint-quota.ts';
import { getLevel, nextLevelId, worldIndexOf, ALL_LEVELS } from '../../levels.ts';
import { WORLD_TEXT, boardComps, edgeCells, errorsOf, hintFor, isSolved, levelAllow, puzOf } from '../../logic.ts';
import { boardLayers, defsSvg } from '../draw.ts';
import { FACES, SCATTER, URL_ART, faceIdx } from '../images.ts';
import { themeOf } from '../theme.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconPaw, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, cellAt, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';


/** 画面の見出し用: 全ステージを通した番号（1 始まり） */
const stageNo = (id: string): number => ALL_LEVELS.findIndex((l) => l.id === id) + 1;
/** 難易度の肉球（1〜5）。難しさは 100 面で 単調に 上がるので、20 面ごとに 1 段 */
const bandOf = (no: number): number => Math.min(5, Math.ceil(no / 20));
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 62; // 1 マスの最大（px）
const MIN_T = 22;
const padFor = (avail: number, n: number): number => Math.max(6, Math.min(12, Math.round((avail / n) * 0.12))); // 盤（白い カード）の 内側の 余白（px）。にゃんどくは 16px、ここは 8×8 を 指で 押せる 大きさを 優先して 6〜12px
const SVGNS = 'http://www.w3.org/2000/svg';
/** ヒントは 1 ステージ 3 回まで無料。以降は広告（アプリ版のみ。Web 版は無制限）。 */
const hintGate = createHintGate('murezukuri');

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const n = level.n;
  const m = level.m;
  const no = stageNo(level.id);
  const band = bandOf(no);
  const wi = worldIndexOf(level.id);
  const li = Number(level.id.split('-')[1]) - 1;
  const next = nextLevelId(level.id);
  const noMotion = reduced();
  const P = puzOf(level);
  const allow = levelAllow(wi, li);
  const kinds = WORLD_TEXT[wi]!.kinds;
  const blankTotal = P.cells.filter((c) => !P.giv[c]).length;
  const base = (): Int8Array => Int8Array.from(P.giv);

  // ---- 状態 ----
  let st = base();
  let undoStack: Int8Array[] = [];
  let stash: { cur: Int8Array; undo: Int8Array[] } | null = null;
  let cleared = false;
  let disposed = false;
  let hintsUsed = 0;
  let noteTimer = 0;
  let overlayTimer = 0;
  let t = 36;
  let gl = 6;
  let gt = 6;
  const theme = themeOf(wi);
  const DP = 'g';
  let prevDone = new Set<number>();
  let brush = 1;
  let lastPut = -1;
  let errs = new Set<number>();
  const saved = deps.store.progress(level.id);
  if (saved && saved.s.length === P.N) {
    for (const i of P.cells) if (!P.giv[i]) st[i] = Math.min(m, Number(saved.s[i]));
    hintsUsed = saved.h;
  }
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  // ---- DOM ----
  const digits = Array.from({ length: m }, (_, k) => k + 1)
    .map((v) => `<button class="digit-btn" type="button" data-brush="${v}" aria-pressed="${v === 1}" aria-label="${v} ひきの群れの猫" style="--dc:${theme.colors[v]}"><img class="dig-face" src="${FACES[faceIdx(v)]}" alt="" draggable="false" /><span class="pips p${v}" aria-hidden="true">${'<i></i>'.repeat(v)}</span></button>`)
    .join('');
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="戻る">${iconBack()}</button></div>
          <h1 class="title">ステージ ${stageNo(level.id)}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat groups" aria-label="できた群れ"><span class="stat-label">群れ</span><span class="stat-num grp-now">0</span></span><span class="stat count" aria-label="残りのマス"><span class="stat-label">あと</span><span class="stat-num cnt-now">0</span><span class="stat-label">マス</span></span><span class="stat" aria-label="難易度 ${band} / 5"><span class="stat-label">難易度</span><span class="difficulty-paws">${[1, 2, 3, 4, 5].map((i) => iconPaw(i <= band)).join('')}</span></span></div>
      </header>
      <div class="board-wrap"><div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。数字を選んでマスをタップかなぞって入れる"></svg></div><p class="msg" aria-live="polite"></p></div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="dock">
        <div class="digits" role="group" aria-label="入れる数字">${digits}</div>
        <div class="footer tools">
          <button class="tool undo-btn" type="button" aria-label="一つ戻す" disabled>${iconUndo()}</button>
          <button class="tool retry-btn" type="button" aria-label="やり直し">${iconReset()}</button>
          <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
        </div>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <div class="clear-cats" aria-hidden="true"></div>
          <p class="message-title">クリア！</p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">次へ</button>
            <button class="sheet-link home-btn2" type="button">ホームへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(sel2: string): T => root.querySelector<T>(sel2)!;
  const wrap = q('.board-wrap');
  const stage = q('.stage');
  const board = root.querySelector<SVGSVGElement>('.board')!;
  const msgEl = q('.msg');
  const srEl = q('.sr-only');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const cntEl = q('.cnt-now');
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const mk = (tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
    parent?.appendChild(e);
    return e;
  };
  // レイヤー: 床（色）→ 線・しきり・ひも → 数字・みみ → まちがい → ヒント
  board.insertAdjacentHTML('afterbegin', defsSvg(theme, DP));
  const gCell = mk('g', { class: 'l-cell' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gNum = mk('g', { class: 'l-num', 'pointer-events': 'none' }, board);
  const gTouch = mk('g', { class: 'l-touch', 'pointer-events': 'none' }, board);
  const gErr = mk('g', { class: 'l-err', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => gl + (i % n) * t;
  const oy = (i: number): number => gt + Math.floor(i / n) * t;

  // ---- 描く ----（絵の 作り方は ui/draw.ts）
  const grpEl = q('.grp-now');
  const drawBoard = (): void => {
    const bc = boardComps(P, st);
    const doneNow = new Set<number>();
    for (const co of bc.list) if (co.cells.length === co.v) doneNow.add(Math.min(...co.cells));
    const fresh = new Set<number>();
    if (lastPut >= 0 && !noMotion) for (const a of doneNow) if (!prevDone.has(a)) fresh.add(a);
    prevDone = doneNow;
    grpEl.textContent = String(doneNow.size);
    const L = boardLayers({
      n,
      t,
      gl,
      gt,
      hole: P.hole,
      giv: P.giv,
      st,
      comps: bc,
      walls: P.walls,
      wallDraw: level.wall.map((e) => edgeCells(n, e)),
      links: level.link.map((e) => edgeCells(n, e)),
      theme,
      p: DP,
      lastPut,
      motion: !noMotion,
      fresh,
      errs,
    });
    gCell.innerHTML = L.cells;
    gLine.innerHTML = L.lines;
    gNum.innerHTML = L.nums;
  };
  const drawErrors = (): void => {
    gErr.replaceChildren();
    for (const i of errs) mk('rect', { x: ox(i) + 2, y: oy(i) + 2, width: t - 4, height: t - 4, rx: t * 0.22, fill: '#e5484d', 'fill-opacity': 0.16, stroke: '#d9453c', 'stroke-opacity': 0.85, 'stroke-width': Math.max(1.6, t * 0.06), 'stroke-dasharray': `${t * 0.16} ${t * 0.1}`, class: 'err-in', 'data-role': 'err', 'data-cell': i }, gErr);
  };
  const layout = (): void => {
    const w = wrap.clientWidth - 2;
    const h = wrap.clientHeight - msgEl.offsetHeight - 6;
    const avail = Math.min(w, h);
    const pad = padFor(avail, n);
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor((avail - pad * 2) / n)));
    gl = pad;
    gt = pad;
    const W = gl * 2 + n * t;
    const H = gt * 2 + n * t;
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    board.setAttribute('width', String(W));
    board.setAttribute('height', String(H));
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.dataset.t = String(t);
    board.dataset.n = String(n);
    board.dataset.gx = String(gl);
    board.dataset.gy = String(gt);
    redraw();
  };
  const redraw = (): void => {
    drawBoard();
    drawErrors();
    cntEl.textContent = String(P.cells.filter((c) => !st[c]).length);
  };

  // ---- 表示 ----
  // 盤面の下の一言（面の説明・手筋の案内）は出さない（2026-12-08 ユーザー指定）。ヒント・ルール違反の知らせだけ出す
  const baseMsg = (): string => '';
  const setMsg = (text: string, note = false, ms = 0): void => {
    window.clearTimeout(noteTimer);
    msgEl.textContent = text;
    msgEl.classList.toggle('note', note);
    if (ms) noteTimer = window.setTimeout(() => setMsg(baseMsg()), ms);
  };
  const refresh = (): void => {
    errs = errorsOf(P, st);
    undoBtn.disabled = (undoStack.length === 0 && !stash) || cleared;
    redraw();
  };
  const persist = (): void => {
    if (cleared) return;
    const b = base();
    if (st.every((v, i) => v === b[i]) && hintsUsed === 0) deps.store.dropSave(level.id);
    else deps.store.setProgress(level.id, { s: Array.from(st).join(''), h: hintsUsed });
  };
  const doneCount = (): number => boardComps(P, st).list.filter((c) => c.cells.length === c.v).length;

  // ---- クリア ----
  // ねむる 3 匹の 子猫（ChatGPT の 絵）が ぽんと はずむ
  const clearCats = (): string => `<img class="cc-herd" src="${URL_ART.herdSleep}" alt="" draggable="false" />`;

  const win = (): void => {
    cleared = true;
    window.clearTimeout(noteTimer);
    setMsg('');
    deps.store.record(level.id);
    hintGate.forget(level.id);
    refresh();
    board.classList.add('solved');
    stage.style.setProperty('--glow', theme.glow);
    root.classList.add('is-cleared');
    let c2 = 0;
    for (const grp of Array.from(gCell.querySelectorAll<SVGGElement>('.grp'))) {
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${c2++ * 90 + 120}ms`);
    }
    later(() => sfx.clear(), noMotion ? 0 : 320);
    if (!noMotion) {
      for (let i = 0; i < 16; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 70 + Math.random() * 100;
        sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
        sp.style.setProperty('--dy', `${Math.sin(ang) * dist - 20}px`);
        sp.style.setProperty('--sc', `${0.7 + Math.random() * 0.7}`);
        sp.style.setProperty('--rot', `${Math.round(Math.random() * 240 - 120)}deg`);
        sp.style.animationDelay = `${0.28 + Math.random() * 0.35}s`;
        sp.innerHTML = `<img src="${SCATTER[i % SCATTER.length]}" alt="" draggable="false" />`;
        stage.appendChild(sp);
      }
    }
    srEl.textContent = '群れが全部できたよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.clear-cats').innerHTML = clearCats();
      q('.message-sub').textContent = `ステージ ${stageNo(level.id)} 突破${hintsUsed ? ` · ヒント ${hintsUsed} 回` : ''}`;
      q('.game-message').hidden = false;
    }, noMotion ? 300 : 1400);
  };

  // ---- 書きこみ ----
  const snap = (): void => {
    undoStack.push(Int8Array.from(st));
    if (undoStack.length > 300) undoStack.shift();
    stash = null;
  };
  const afterEdit = (i: number, v: number): void => {
    const eb = errs.size;
    const before = lastDone;
    lastPut = v ? i : -1;
    refresh();
    persist();
    lastDone = doneCount();
    if (isSolved(P, st)) {
      win();
      return;
    }
    if (v) {
      if (lastDone > before) sfx.done();
      else sfx.place(v);
    } else sfx.erase();
    const now = errs.size;
    if (now) {
      if (now > eb || !msgEl.classList.contains('note')) {
        setMsg('ルールに合わないところがあるよ（赤いところ）', true);
        if (now > eb) sfx.wrong();
      }
    } else if (msgEl.classList.contains('note')) setMsg(baseMsg());
  };
  let lastDone = doneCount();

  // ---- ポインタ ----（判定は ui/touch.ts。測定は scripts/touch-sim.ts）
  let stroke: Stroke | null = null;
  let downId = -1;
  let snapped = false;
  const env: Env = {
    t: 36,
    n,
    brush: 1,
    editable: (i) => !P.hole[i] && !P.giv[i] && !cleared,
    get: (i) => st[i]!,
    set: (i, v) => {
      if (cleared) return;
      if (!snapped) {
        snap();
        snapped = true;
      }
      st[i] = v;
      afterEdit(i, v);
    },
  };
  const showTouch = (x: number, y: number): void => {
    const i = cellAt(x, y, t, n);
    gTouch.replaceChildren();
    if (i < 0 || P.hole[i] || P.giv[i] || cleared) return;
    mk('rect', { x: ox(i) + 2, y: oy(i) + 2, width: t - 4, height: t - 4, rx: t * 0.22, fill: '#fff', 'fill-opacity': 0.4, stroke: '#9179d1', 'stroke-width': Math.max(1.8, t * 0.06), class: 'touch-ring' }, gTouch);
  };
  const local = (ev: PointerEvent): [number, number] => {
    const r = board.getBoundingClientRect();
    return [ev.clientX - r.left - gl, ev.clientY - r.top - gt];
  };
  const onDown = (ev: PointerEvent): void => {
    if (cleared || stroke || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault();
    env.t = t;
    env.brush = brush;
    const [x, y] = local(ev);
    snapped = false;
    stroke = new Stroke(env, x, y);
    downId = ev.pointerId;
    showTouch(x, y);
    try {
      board.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
  };
  const onMove = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId || cleared) return;
    const evs = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
    for (const e2 of evs.length ? evs : [ev]) {
      const [x, y] = local(e2);
      d.move(x, y);
    }
    const [lx, ly] = local(ev);
    showTouch(lx, ly);
  };
  const onUp = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId) return;
    stroke = null;
    gTouch.replaceChildren();
    const [x, y] = local(ev);
    const i = cleared ? -1 : d.up(x, y);
    if (i < 0) return;
    const nv = st[i] === brush ? 0 : brush;
    if (nv === st[i]) return; // けしごむで 空の マス
    snap();
    st[i] = nv;
    afterEdit(i, nv);
  };
  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === downId) stroke = null;
    gTouch.replaceChildren();
  };

  const restore = (s2: Int8Array): void => {
    st = Int8Array.from(s2);
    lastPut = -1;
    lastDone = doneCount();
    refresh();
    persist();
    if (errs.size) setMsg('ルールに合わないところがあるよ（赤いところ）', true);
    else setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    if (undoStack.length) restore(undoStack.pop()!);
    else if (stash) {
      const sh = stash;
      undoStack = sh.undo;
      stash = null;
      restore(sh.cur);
    } else return;
    sfx.back();
  };
  const retry = (): void => {
    if (cleared) return;
    const b = base();
    if (st.every((v, i) => v === b[i])) return;
    stash = { cur: Int8Array.from(st), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore(b);
  };
  const updateHintBadge = (): void => {
    const v = hintBadgeValue(hintGate.left(level.id));
    const btn = q<HTMLButtonElement>('.hint-btn');
    if (v === undefined) delete btn.dataset.hintLeft;
    else btn.dataset.hintLeft = v;
  };
  updateHintBadge();
  /**
   * ヒント = 正しい 1 手を 自動で 進める（ことば・ハイライトは 出さない）。1 面 3 回まで 無料、その後は 広告（アプリ版）。
   * 解から 外れた 数字が 盤に あるときは、それを 消してから 次の 1 手を 進める。
   */
  const doHint = async (): Promise<void> => {
    if (cleared) return;
    const okHint = await hintGate.request(level.id);
    updateHintBadge();
    if (!okHint || cleared) return;
    let h = hintFor(P, st, level.sol, allow);
    if (h.kind === 'done') return;
    snap();
    if (h.kind === 'mistake') {
      for (const c of h.cells) st[c] = 0;
      h = hintFor(P, st, level.sol, allow);
    }
    let last = -1;
    let lv = 0;
    if (h.kind === 'move') for (const [c, v] of h.answer) { st[c] = v; last = c; lv = v; }
    hintsUsed++;
    afterEdit(last, lv);
    if (!cleared) sfx.hint();
  };

  // もどすを おしつづけると 連続で もどる
  let holdTimer = 0;
  let holdRepeat = false;
  const stopHold = (): void => {
    window.clearTimeout(holdTimer);
    window.clearInterval(holdTimer);
  };
  const onHoldDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest('.undo-btn') || undoBtn.disabled) return;
    holdRepeat = false;
    stopHold();
    holdTimer = window.setTimeout(() => {
      holdRepeat = true;
      undo();
      holdTimer = window.setInterval(() => {
        if (undoBtn.disabled) stopHold();
        else undo();
      }, 110);
    }, 420);
  };

  const setBrush = (b: number): void => {
    brush = Math.max(0, Math.min(m, b));
    env.brush = brush;
    root.querySelectorAll<HTMLElement>('.digit-btn').forEach((e) => e.setAttribute('aria-pressed', String(Number(e.dataset.brush) === brush)));
  };
  // 数字ボタン: 指が ぶれても 押しそこなわない ように、触って いる あいだの 重心に いちばん 近い ボタンを えらぶ（測定は scripts/touch-audit.mjs の digit）
  let dg: { id: number; sx: number; sy: number; cnt: number; x0: number; y0: number; far: number } | null = null;
  const onDigDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest('.digit-btn') || dg || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    dg = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, cnt: 1, x0: ev.clientX, y0: ev.clientY, far: 0 };
  };
  const onDigMove = (ev: PointerEvent): void => {
    if (!dg || ev.pointerId !== dg.id) return;
    dg.sx += ev.clientX;
    dg.sy += ev.clientY;
    dg.cnt++;
    dg.far = Math.max(dg.far, Math.hypot(ev.clientX - dg.x0, ev.clientY - dg.y0));
  };
  const onDigUp = (ev: PointerEvent): void => {
    const d = dg;
    if (!d || ev.pointerId !== d.id) return;
    dg = null;
    onDigMove2(d, ev);
    if (d.far > 40) return;
    const cx = d.sx / d.cnt;
    const cy = d.sy / d.cnt;
    let best: HTMLElement | null = null;
    let bd = 22;
    for (const b of Array.from(root.querySelectorAll<HTMLElement>('.digit-btn'))) {
      const r = b.getBoundingClientRect();
      const dx = Math.max(r.left - cx, 0, cx - r.right);
      const dy = Math.max(r.top - cy, 0, cy - r.bottom);
      const dist = Math.hypot(dx, dy) + Math.abs(cx - (r.left + r.right) / 2) * 0.001; // 同じ とき まんなかに 近い ほう
      if (dist < bd) {
        bd = dist;
        best = b;
      }
    }
    if (best) setBrush(Number(best.dataset.brush));
  };
  const onDigMove2 = (d: NonNullable<typeof dg>, ev: PointerEvent): void => {
    d.sx += ev.clientX;
    d.sy += ev.clientY;
    d.cnt++;
    d.far = Math.max(d.far, Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0));
  };
  const onClick = (ev: Event): void => {
    const el = ev.target as HTMLElement;
    if (el.closest('.undo-btn') && holdRepeat) {
      holdRepeat = false;
      return;
    }
    const mb = el.closest<HTMLElement>('.digit-btn');
    if (mb) {
      if ((ev as MouseEvent).detail === 0) setBrush(Number(mb.dataset.brush)); // キーボード・プログラムの 操作（ポインタは onDigUp）
    }
    else if (el.closest('.back-btn')) deps.go({ screen: 'home' }); // 戻る = タイトル（ステージ選択は経由しない）
    else if (el.closest('.help-btn')) openHelpSheet(kinds, m, theme);
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) void doHint();
    else if (el.closest('.next-btn') && next) {
      maybeShowInterstitial(stageNo(level.id));
      deps.go({ screen: 'play', levelId: next });
    }
    else if (el.closest('.home-btn2')) deps.go({ screen: 'home' });
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (document.querySelector('.overlay:not([hidden]):not(.game-message)') || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'z') undo();
    else if (/^[1-9]$/.test(ev.key) && Number(ev.key) <= m) setBrush(Number(ev.key));
    else if (ev.key === '0' || ev.key === 'Backspace' || ev.key === 'e') setBrush(0);
  };

  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onHoldDown);
  root.addEventListener('pointerdown', onDigDown);
  root.addEventListener('pointermove', onDigMove);
  root.addEventListener('pointerup', onDigUp);
  root.addEventListener('pointerup', stopHold);
  root.addEventListener('pointercancel', stopHold);
  document.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);
  layout();
  errs = errorsOf(P, st);
  refresh();
  setMsg(baseMsg());
  void blankTotal;

  document.documentElement.style.setProperty('--bg', theme.bg);
  return () => {
    disposed = true;
    document.documentElement.style.removeProperty('--bg');
    stopHold();
    window.clearTimeout(noteTimer);
    window.clearTimeout(overlayTimer);
    for (const id of timers) window.clearTimeout(id);
    ro.disconnect();
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onHoldDown);
    root.removeEventListener('pointerdown', onDigDown);
    root.removeEventListener('pointermove', onDigMove);
    root.removeEventListener('pointerup', onDigUp);
    root.removeEventListener('pointerup', stopHold);
    root.removeEventListener('pointercancel', stopHold);
  };
}
