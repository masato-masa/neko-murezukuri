import { getLevel, nextLevelId, worldIndexOf } from '../../levels.ts';
import { R, WORLD_TEXT, boardComps, edgeCells, errorsOf, hintFor, isSolved, levelAllow, puzOf, tipFor, type Hint } from '../../logic.ts';
import { boardLayers, catFace, defsSvg } from '../draw.ts';
import { themeOf } from '../theme.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, cellAt, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';

const stars = (n: number): string => [0, 1, 2].map((i) => `<span class="star${i < n ? ' on' : ''}">★</span>`).join('');
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 62; // 1 マスの最大（px）
const MIN_T = 22;
const padFor = (avail: number, n: number): number => Math.max(6, Math.min(12, Math.round((avail / n) * 0.12))); // 盤（白い カード）の 内側の 余白（px）。にゃんどくは 16px、ここは 8×8 を 指で 押せる 大きさを 優先して 6〜12px
const SVGNS = 'http://www.w3.org/2000/svg';
const HINT = '#ff7a00';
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
    .map((v) => `<button class="digit-btn" type="button" data-brush="${v}" aria-pressed="${v === 1}" aria-label="数字 ${v}" style="--dc:${theme.colors[v]}">${v}</button>`)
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
        <div class="status-bar"><span class="stat groups" aria-label="できた むれ"><span class="stat-label">むれ</span><span class="stat-num grp-now">0</span></span><span class="stat count" aria-label="のこりの マス"><span class="stat-label">あと</span><span class="stat-num cnt-now">0</span><span class="stat-label">マス</span></span></div>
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
          <div class="clear-cats" aria-hidden="true"></div>
          <p class="message-title">むれが そろった！</p>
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
  board.insertAdjacentHTML('afterbegin', defsSvg(theme, DP));
  const gCell = mk('g', { class: 'l-cell' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gNum = mk('g', { class: 'l-num', 'pointer-events': 'none' }, board);
  const gTouch = mk('g', { class: 'l-touch', 'pointer-events': 'none' }, board);
  const gErr = mk('g', { class: 'l-err', 'pointer-events': 'none' }, board);
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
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
  const clearHint = (): void => {
    window.clearTimeout(hintTimer);
    curHint = null;
    delete q<HTMLButtonElement>('.hint-btn').dataset.stage;
    gHint.replaceChildren();
  };
  const ring = (i: number, role: string, dash: boolean, fill: boolean): void => {
    mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: t * 0.22, fill: fill ? HINT : 'none', 'fill-opacity': fill ? 0.3 : 0, stroke: HINT, 'stroke-width': 2.8, 'stroke-dasharray': dash ? '6 4' : '0', class: 'hint-ring', 'data-role': role, 'data-cell': i }, gHint);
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
  // この面に 出てきた 数字ごとに、にっこり猫の タイルを ならべる（先頭から 順に ぽんと はずむ）
  const clearCats = (): string => {
    const vs = Array.from(new Set(P.cells.map((c) => (st[c] as number)).filter((v) => v > 0))).sort((a, b) => a - b).slice(0, 6);
    return vs
      .map((v, k) => `<svg viewBox="0 0 60 60" class="cc" style="animation-delay:${0.15 + k * 0.09}s"><rect x="3" y="3" width="54" height="54" rx="15" fill="url(#${DP}g${v})" stroke="${theme.colors[v]!}" stroke-width="1.5"/><path d="M6 4h48" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round" transform="translate(0 1.5)"/><g transform="translate(3 2) scale(.9)">${catFace(60, theme.colors[v]!, 'happy')}</g><text x="30" y="54" text-anchor="middle" font-size="22" font-weight="800" fill="#3b2a3c" font-family="var(--font)">${v}</text></svg>`)
      .join('');
  };

  const win = (): void => {
    cleared = true;
    clearHint();
    window.clearTimeout(noteTimer);
    setMsg('');
    const stn = deps.store.record(level.id, hintsUsed);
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
      const cols = [theme.glow, '#ffffff', theme.colors[2]!, theme.colors[5]!, theme.colors[7]!];
      for (let i = 0; i < 22; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        const ang = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 60 + Math.random() * 90;
        sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
        sp.style.setProperty('--dy', `${Math.sin(ang) * dist - 20}px`);
        sp.style.setProperty('--sc', `${0.6 + Math.random() * 0.9}`);
        sp.style.setProperty('--rot', `${Math.round(Math.random() * 240 - 120)}deg`);
        sp.style.animationDelay = `${0.28 + Math.random() * 0.35}s`;
        sp.innerHTML = `<svg viewBox="0 0 20 20"><path d="M10 1l2.6 6.2 6.4.5-4.9 4.2 1.6 6.4L10 14.9 4.3 18.3l1.6-6.4L1 7.7l6.4-.5z" fill="${cols[i % cols.length]}" stroke="rgba(120,80,40,.35)" stroke-width="1"/></svg>`;
        stage.appendChild(sp);
      }
    }
    srEl.textContent = 'むれが ぜんぶ できたよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.message-stars').innerHTML = stars(stn);
      q('.clear-cats').innerHTML = clearCats();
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
    if (curHint) clearHint();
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
    else if (el.closest('.help-btn')) openHelpSheet(kinds, m, theme);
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

  document.documentElement.style.setProperty('--bg', theme.bg);
  return () => {
    disposed = true;
    document.documentElement.style.removeProperty('--bg');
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
