import { getLevel, nextLevelId, worldIndexOf } from '../../levels.ts';
import { R, VALUE_COLORS, WORLD_TEXT, boardComps, edgeCells, errorsOf, hintFor, isSolved, levelAllow, puzOf, tipFor, type Hint } from '../../logic.ts';
import { earsCell } from '../art.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';

const stars = (n: number): string => [0, 1, 2].map((i) => `<span class="star${i < n ? ' on' : ''}">★</span>`).join('');
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 62; // 1 マスの最大（px）
const MIN_T = 22;
const PAD = 4; // 盤の まわりの 余白（px）
const SVGNS = 'http://www.w3.org/2000/svg';
const HINT = '#ff7a00';
const INK = '#3b2a3c';
export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const n = level.n;
  const m = level.m;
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
  let curHint: Hint | null = null;
  let hintStage = 1; // 1 = どの あたりか だけ、2 = 答えの マスまで
  let hintTimer = 0;
  let noteTimer = 0;
  let overlayTimer = 0;
  let t = 36;
  let gl = PAD;
  let gt = PAD;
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
    .map((v) => `<button class="digit-btn" type="button" data-brush="${v}" aria-pressed="${v === 1}" aria-label="数字 ${v}" style="--dc:${VALUE_COLORS[v]}">${v}</button>`)
    .join('');
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ ${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat count" aria-label="のこりの マス"><span class="stat-label">あと</span><span class="stat-num cnt-now">0</span><span class="stat-label">マス</span></span></div>
      </header>
      <div class="board-wrap"><div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。数字を えらんで マスを タップか なぞって 入れる"></svg></div><p class="msg" aria-live="polite"></p></div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="dock">
        <div class="digits" role="group" aria-label="入れる 数字">${digits}<button class="digit-btn eraser" type="button" data-brush="0" aria-pressed="false" aria-label="けしごむ">${eraserSvg()}</button></div>
        <div class="footer tools">
          <button class="tool undo-btn" type="button" aria-label="ひとつもどす" disabled>${iconUndo()}</button>
          <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
          <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
        </div>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">むれが できた！</p>
          <p class="message-stars"></p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージへ</button>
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
  const gCell = mk('g', { class: 'l-cell' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gNum = mk('g', { class: 'l-num', 'pointer-events': 'none' }, board);
  const gErr = mk('g', { class: 'l-err', 'pointer-events': 'none' }, board);
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => gl + (i % n) * t;
  const oy = (i: number): number => gt + Math.floor(i / n) * t;

  // ---- 描く ----
  const drawBoard = (): void => {
    const bc = boardComps(P, st);
    gCell.replaceChildren();
    gLine.replaceChildren();
    gNum.replaceChildren();
    mk('rect', { x: gl - 1, y: gt - 1, width: n * t + 2, height: n * t + 2, rx: 6, fill: '#fff' }, gCell);
    for (let i = 0; i < P.N; i++) {
      if (P.hole[i]) {
        mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: '#6d6385', 'data-role': 'hole', 'data-cell': i }, gCell);
        continue;
      }
      const v = st[i]!;
      const co = v ? bc.list[bc.id[i]!]! : null;
      const done = !!co && co.cells.length === co.v;
      // 空 = 紙の 色、できていない むれ = うすい 色、できた むれ = こい 色
      mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: v ? VALUE_COLORS[v]! : '#fffdf8', 'fill-opacity': v ? (done ? 1 : 0.5) : 1, 'data-role': 'cell', 'data-cell': i, 'data-v': v, 'data-done': done ? 1 : 0 }, gCell);
    }
    // 細い 線
    let thin = '';
    for (let a = 1; a < n; a++) thin += `M${gl + a * t} ${gt}V${gt + n * t}M${gl} ${gt + a * t}H${gl + n * t}`;
    mk('path', { d: thin, stroke: 'rgba(59,42,60,0.16)', 'stroke-width': 1, fill: 'none' }, gLine);
    // 数字の むれの さかい（ちがう むれが となりあう ところ）
    let edge = '';
    for (let i = 0; i < P.N; i++) {
      if (P.hole[i]) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      const vi = st[i]!;
      if (c < n - 1 && !P.hole[i + 1]) {
        const j = i + 1;
        if (vi && st[j] && bc.id[i] !== bc.id[j]) edge += `M${gl + (c + 1) * t} ${gt + r * t}v${t}`;
      }
      if (r < n - 1 && !P.hole[i + n]) {
        const j = i + n;
        if (vi && st[j] && bc.id[i] !== bc.id[j]) edge += `M${gl + c * t} ${gt + (r + 1) * t}h${t}`;
      }
    }
    if (edge) mk('path', { d: edge, stroke: INK, 'stroke-opacity': 0.55, 'stroke-width': Math.max(1.6, t * 0.05), 'stroke-linecap': 'round', fill: 'none' }, gLine);
    // しきり（ふとい 線）
    let wall = '';
    for (const e of level.wall) {
      const [a, b] = edgeCells(n, e);
      const r = Math.floor(a / n);
      const c = a % n;
      wall += b === a + 1 ? `M${gl + (c + 1) * t} ${gt + r * t}v${t}` : `M${gl + c * t} ${gt + (r + 1) * t}h${t}`;
    }
    if (wall) mk('path', { d: wall, stroke: INK, 'stroke-width': Math.max(3.4, t * 0.13), 'stroke-linecap': 'round', fill: 'none', 'data-role': 'wall' }, gLine);
    // 盤の ふち（あなの ところは あなの 外周）
    mk('rect', { x: gl, y: gt, width: n * t, height: n * t, rx: 3, fill: 'none', stroke: INK, 'stroke-width': Math.max(2.4, t * 0.085) }, gLine);
    // ひも
    for (const e of level.link) {
      const [a, b] = edgeCells(n, e);
      const cx = (ox(a) + ox(b)) / 2 + t / 2;
      const cy = (oy(a) + oy(b)) / 2 + t / 2;
      const horiz = b === a + 1;
      const L = t * 0.34;
      const Wd = t * 0.17;
      const g = mk('g', { transform: `translate(${cx} ${cy})`, 'data-role': 'link', 'data-cell': a }, gLine);
      const rr = Wd / 2;
      mk('rect', { x: horiz ? -L / 2 : -Wd / 2, y: horiz ? -Wd / 2 : -L / 2, width: horiz ? L : Wd, height: horiz ? Wd : L, rx: rr, fill: '#e8788a', stroke: '#a8465a', 'stroke-width': Math.max(1, t * 0.035) }, g);
    }
    // 数字・みみ
    const earDone = new Set<number>();
    for (const co of bc.list) {
      if (co.cells.length !== co.v) continue;
      const first = Math.min(...co.cells.filter((c) => Math.floor(c / n) === Math.min(...co.cells.map((x) => Math.floor(x / n)))));
      earDone.add(first);
    }
    for (let i = 0; i < P.N; i++) {
      const v = st[i]!;
      if (!v) continue;
      const given = !!P.giv[i];
      const grp = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, class: 'pc', 'data-role': given ? 'giv' : 'num', 'data-cell': i, 'data-v': v }, gNum);
      const inner = mk('g', { class: `pc-in${i === lastPut && !noMotion ? ' pop' : ''}` }, grp);
      if (earDone.has(i)) inner.innerHTML = earsCell(t, VALUE_COLORS[v]!);
      const tx = mk('text', { x: t / 2, y: t * 0.5 + t * 0.2, 'text-anchor': 'middle', 'font-size': t * 0.56, 'font-weight': given ? 800 : 700, fill: given ? INK : '#6a4fb0', class: 'num', 'data-role': 'digit' }, inner);
      tx.textContent = String(v);
    }
  };
  const drawErrors = (): void => {
    gErr.replaceChildren();
    for (const i of errs) mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: Math.max(3, t * 0.14), fill: '#e5484d', 'fill-opacity': 0.2, stroke: '#d12f3a', 'stroke-width': 2.4, class: 'err-in', 'data-role': 'err', 'data-cell': i }, gErr);
  };
  const clearHint = (): void => {
    window.clearTimeout(hintTimer);
    curHint = null;
    delete q<HTMLButtonElement>('.hint-btn').dataset.stage;
    gHint.replaceChildren();
  };
  const ring = (i: number, role: string, dash: boolean, fill: boolean): void => {
    mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: Math.max(3, t * 0.14), fill: fill ? HINT : 'none', 'fill-opacity': fill ? 0.3 : 0, stroke: HINT, 'stroke-width': 2.8, 'stroke-dasharray': dash ? '6 4' : '0', class: 'hint-ring', 'data-role': role, 'data-cell': i }, gHint);
  };
  const drawHint = (): void => {
    gHint.replaceChildren();
    const h = curHint;
    if (!h || h.kind === 'done') return;
    if (h.kind === 'mistake') {
      for (const i of h.cells) ring(i, 'hint-mistake', false, true);
      return;
    }
    for (const i of h.cells) ring(i, 'hint-why', true, false);
    if (hintStage < 2) return;
    for (const [i, v] of h.answer) {
      ring(i, 'hint-ans', false, true);
      const tx = mk('text', { x: ox(i) + t / 2, y: oy(i) + t * 0.7, 'text-anchor': 'middle', 'font-size': t * 0.56, 'font-weight': 800, fill: HINT, class: 'num hint-ring', 'data-role': 'hint-digit', 'data-cell': i }, gHint);
      tx.textContent = String(v);
    }
  };
  const layout = (): void => {
    const w = wrap.clientWidth - 2;
    const h = wrap.clientHeight - msgEl.offsetHeight - 6;
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor((Math.min(w, h) - PAD * 2) / n)));
    gl = PAD;
    gt = PAD;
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
    drawHint();
    cntEl.textContent = String(P.cells.filter((c) => !st[c]).length);
  };

  // ---- 表示 ----
  const baseMsg = (): string => tipFor(wi, li, level.use);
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
  const win = (): void => {
    cleared = true;
    clearHint();
    window.clearTimeout(noteTimer);
    setMsg('');
    const stn = deps.store.record(level.id, hintsUsed);
    refresh();
    board.classList.add('solved');
    root.classList.add('is-cleared');
    let c2 = 0;
    for (const grp of Array.from(gNum.querySelectorAll<SVGGElement>('.pc-in'))) {
      grp.classList.remove('pop');
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${(c2++ % 8) * 60 + 300}ms`);
    }
    later(() => sfx.clear(), noMotion ? 0 : 400);
    if (!noMotion) {
      for (let i = 0; i < 14; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        sp.style.left = `${6 + Math.random() * 88}%`;
        sp.style.top = `${6 + Math.random() * 88}%`;
        sp.style.animationDelay = `${0.4 + Math.random() * 0.5}s`;
        sp.textContent = '✦';
        stage.appendChild(sp);
      }
    }
    srEl.textContent = 'むれが ぜんぶ できたよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.message-stars').innerHTML = stars(stn);
      q('.message-sub').textContent = hintsUsed ? `ヒント ${hintsUsed} 回` : 'ヒントなし';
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
        setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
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
        if (curHint) clearHint();
        snap();
        snapped = true;
      }
      st[i] = v;
      afterEdit(i, v);
    },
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
  };
  const onUp = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId) return;
    stroke = null;
    const [x, y] = local(ev);
    const i = cleared ? -1 : d.up(x, y);
    if (i < 0) return;
    const nv = st[i] === brush ? 0 : brush;
    if (nv === st[i]) return; // けしごむで 空の マス
    if (curHint) clearHint();
    snap();
    st[i] = nv;
    afterEdit(i, nv);
  };
  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === downId) stroke = null;
  };

  const restore = (s2: Int8Array): void => {
    st = Int8Array.from(s2);
    lastPut = -1;
    lastDone = doneCount();
    refresh();
    persist();
    if (errs.size) setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
    else setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    clearHint();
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
    clearHint();
    const b = base();
    if (st.every((v, i) => v === b[i])) return;
    stash = { cur: Int8Array.from(st), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore(b);
  };
  const armHint = (): void => {
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      clearHint();
      setMsg(baseMsg());
    }, 12000);
  };
  // 1 段目の ことば（手筋ごと）= 見る ところ。答えの マスは 言わない
  const lookText = (h: Extract<Hint, { kind: 'move' }>): string => {
    switch (h.rule) {
      case R.SEP:
        return 'できあがった むれの となりを 見よう';
      case R.EXIT:
        return 'のびられる 場所が 1 か所の むれ';
      case R.ROOM:
        return 'ここから つながれる ひろさを 数えよう';
      case R.REACH:
        return 'どの むれが とどくか 考えよう';
      case R.BRIDGE:
        return 'この むれの のびる 道を 見よう';
      case R.OVER:
        return 'くっつく むれを 足し算してみよう';
      case R.EXACT:
        return 'へやの あきマスと たりない 数を くらべよう';
      case R.POCKET:
        return 'この へやの 分け方を ぜんぶ 考えよう';
      case R.TRY:
        return 'この マスに 入れて 進めてみよう';
      case R.LINK:
        return 'ひもで むすばれた 2 マスを 見よう';
      default:
        return 'だいだいの ところを 見よう';
    }
  };
  // 2 段目の わけ（答えの あと）
  const becauseText = (rule: number): string => {
    switch (rule) {
      case R.SEP:
        return 'できた むれの となりは 同じ 数字に ならない';
      case R.EXIT:
        return 'のびる 場所が ここだけ';
      case R.ROOM:
        return 'ひろさが たりない';
      case R.REACH:
        return 'どの むれも とどかない';
      case R.BRIDGE:
        return 'ここを とおらないと のびられない';
      case R.OVER:
        return 'くっつくと 大きすぎる';
      case R.EXACT:
        return 'へやが ぴったり うまる';
      case R.POCKET:
        return '分け方を ぜんぶ 考えると きまる';
      case R.TRY:
        return '入れると 矛盾する';
      case R.LINK:
        return 'ひもは 同じ むれ';
      default:
        return '';
    }
  };
  const cellName = (i: number): string => `${Math.floor(i / n) + 1} 行 ${(i % n) + 1} 列`;
  // 2 段目 = 答え。ヒントの 数には 数えない
  const answerText = (h: Extract<Hint, { kind: 'move' }>): string => {
    if (h.rule < 0) return h.text;
    const a = h.answer;
    const parts = a.length <= 2 ? a.map(([c, v]) => `${cellName(c)}は ${v}`).join('、') : `${a.length} マス（だいだいの 数字）`;
    return `${parts} ― ${becauseText(h.rule)}`;
  };
  const hintBtn = q<HTMLButtonElement>('.hint-btn');
  const setStage = (k: number): void => {
    hintStage = k;
    if (k === 1) hintBtn.dataset.stage = '1';
    else delete hintBtn.dataset.stage;
  };
  // ヒントは 2 段。1 回目 = 手筋の 名前と 見る 範囲（ヒントの 数に 数える）、もう 1 回 おすと 答えの マスと わけ（数えない = ★に ひびかない）。
  const doHint = (): void => {
    if (cleared) return;
    if (curHint && curHint.kind === 'move' && hintStage === 1) {
      setStage(2);
      sfx.hint();
      setMsg(answerText(curHint), true);
      drawHint();
      armHint();
      return;
    }
    clearHint();
    const h = hintFor(P, st, level.sol, allow);
    if (h.kind === 'done') return;
    sfx.hint();
    hintsUsed++;
    curHint = h;
    setStage(h.kind === 'move' && h.rule >= 0 && h.cells.length ? 1 : 2);
    if (h.kind === 'move') setMsg(hintStage === 1 ? `手筋「${h.name}」― ${lookText(h)}` : answerText(h), true);
    else setMsg(h.text, true);
    drawHint();
    persist();
    armHint();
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
    else if (el.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (el.closest('.help-btn')) openHelpSheet(kinds, m);
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) doHint();
    else if (el.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (el.closest('.again-btn')) deps.go({ screen: 'play', levelId: level.id });
    else if (el.closest('.select-btn')) deps.go({ screen: 'select' });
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

  return () => {
    disposed = true;
    stopHold();
    window.clearTimeout(hintTimer);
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

/** けしごむの 絵（24×24） */
function eraserSvg(): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15.5 L13.6 6.4 a2 2 0 0 1 2.8 -0.4 l2.2 1.6 a2 2 0 0 1 0.4 2.8 L13 19 H8.6 a2 2 0 0 1 -1.6 -0.8 L5.6 16.4 Z" fill="#fff" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /><path d="M9.6 12.2 L15.2 16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>`;
}
