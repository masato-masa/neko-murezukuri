// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';
import { isNativeApp } from '../native/platform.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  return ensureCtx();
}

/** 効果音の入切に関わらず AudioContext を用意する（BGM も同じ文脈を使う） */
function ensureCtx(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      bgmBus = ctx.createGain();
      bgmBus.gain.value = BGM_GAIN;
      bgmBus.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// ---- BGM（にゃんどくと同じ Suno 有料プランで作った曲「Lilting Garden Path」（つなぎ目なしのループ加工済み）を <audio> でループ。初回の操作で流れ始め、タブが隠れたら止める）----
const BGM_GAIN = 0.1; // 効果音の下で、考えるのを邪魔しない小ささ（約 −20dB）
let bgmBus: GainNode | null = null;
let bgmOn = !forceMute && settings.bgm();
const bgmUrl = Object.values(import.meta.glob('../assets/bgm/main.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)[0];
let bgmEl: HTMLAudioElement | null = null;
let bgmNode: MediaElementAudioSourceNode | null = null;
let retryArmed = false;

export const isBgmOn = (): boolean => bgmOn;
export function setBgmOn(v: boolean): void {
  bgmOn = v && !forceMute;
  settings.setBgm(v);
  if (bgmOn) startBgm();
  else bgmEl?.pause();
}

function bgmElement(): HTMLAudioElement | null {
  if (!bgmUrl || typeof Audio === 'undefined') return null;
  if (!bgmEl) {
    bgmEl = new Audio(bgmUrl);
    bgmEl.preload = 'auto';
    bgmEl.loop = true;
  }
  return bgmEl;
}

function startBgm(): void {
  if (!bgmOn) return;
  const el = bgmElement();
  const ac = ensureCtx();
  if (!el || !ac || !bgmBus) return;
  if (!bgmNode) {
    bgmNode = ac.createMediaElementSource(el);
    bgmNode.connect(bgmBus);
  }
  // すでに鳴っていれば何もしない（二重に始めない・音量の谷を作らない）
  if (!el.paused && ac.state === 'running') return;
  bgmBus.gain.cancelScheduledValues(ac.currentTime);
  bgmBus.gain.setValueAtTime(0.0001, ac.currentTime);
  startBgmEnvelope();
  if (el.paused) void el.play().catch(() => armRetry());
}

// ---- ループの継ぎ目を目立たせない: 曲の終わり約 2.5 秒で音量を下げ、頭の約 2.5 秒で上げる ----
// <audio loop> の素の折り返しだとプチッと鳴るので、音量を曲の位置から決める（上限は BGM_GAIN）。
const BGM_EDGE_FADE = 2.5;
let bgmEnvTimer = 0;
let bgmPlayStart = 0;
function bgmEnvelope(): void {
  const el = bgmEl;
  if (!el || !ctx || !bgmBus || el.paused) return;
  const d = el.duration;
  // 再生を始めた（再開した）直後は 1.2 秒かけて上げる
  let k = Math.min(1, (performance.now() - bgmPlayStart) / 1200);
  if (Number.isFinite(d) && d > BGM_EDGE_FADE * 2) {
    k = Math.min(k, el.currentTime / BGM_EDGE_FADE, (d - el.currentTime) / BGM_EDGE_FADE);
  }
  k = Math.max(0, Math.min(1, k));
  bgmBus.gain.setTargetAtTime(BGM_GAIN * k * k, ctx.currentTime, 0.03);
}
function startBgmEnvelope(): void {
  if (bgmEnvTimer || !bgmEl) return;
  bgmEl.addEventListener('playing', () => {
    bgmPlayStart = performance.now();
  });
  bgmPlayStart = performance.now();
  bgmEnvTimer = window.setInterval(bgmEnvelope, 50);
}

function armRetry(): void {
  if (retryArmed) return;
  retryArmed = true;
  const events = ['pointerdown', 'keydown'];
  const go = (): void => {
    for (const ev of events) window.removeEventListener(ev, go, true);
    retryArmed = false;
    window.setTimeout(startBgm, 0);
  };
  for (const ev of events) window.addEventListener(ev, go, true);
}

if (typeof document !== 'undefined') {
  if (bgmOn) {
    bgmElement();
    // アプリ版（Capacitor）は起動直後から流す。iOS の WebView は <audio> の自動再生を許している。
    // それでも AudioContext が止まったままなら、最初のタップで始める（下の armRetry）。
    // ブラウザ版は自動再生の制限があるので、最初の操作まで待つ。
    armRetry();
    if (isNativeApp && !document.hidden) startBgm();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) bgmEl?.pause();
    else if (bgmOn && bgmNode) {
      void ctx?.resume().catch(() => undefined);
      void bgmEl?.play().catch(() => armRetry());
    }
  });
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

/** 息の ような ノイズ（ぽふっ・しゃっ）。bp = 帯域の 中心 Hz */
function puff(dur: number, vol: number, bp: number, at = 0, q = 1.2): void {
  const c = audio();
  if (!c || !master) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = bp;
  f.Q.value = q;
  const g = c.createGain();
  const t0 = c.currentTime + at;
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

/** 猫の 「にゃ」。のこぎり波 + ビブラート を 母音の フィルタ（ふたつの 帯域）に とおして、音程を 上げて 下げる。 */
function meow(base: number, dur: number, vol: number, at = 0, rise = 1.5): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(base, t0);
  o.frequency.exponentialRampToValueAtTime(base * rise, t0 + dur * 0.35);
  o.frequency.exponentialRampToValueAtTime(base * rise * 0.72, t0 + dur);
  const lfo = c.createOscillator();
  const lg = c.createGain();
  lfo.frequency.value = 6.5;
  lg.gain.value = base * 0.025;
  lfo.connect(lg).connect(o.frequency);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
  g.gain.setValueAtTime(vol, t0 + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  // 「に」→「ゃ」: 第 1 フォルマントを 500 → 900 Hz、第 2 を 1700 → 2400 Hz へ ずらす
  for (const [f0, f1, gain] of [[520, 900, 1], [1700, 2500, 0.55]] as const) {
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 4;
    bp.frequency.setValueAtTime(f0, t0);
    bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.5);
    const gg = c.createGain();
    gg.gain.value = gain;
    o.connect(bp).connect(gg).connect(g);
  }
  g.connect(master);
  o.start(t0);
  lfo.start(t0);
  o.stop(t0 + dur + 0.05);
  lfo.stop(t0 + dur + 0.05);
}

/** ごろごろ: 低い のこぎり波を 25 Hz で ふるわせる */
function purr(dur: number, vol: number, at = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = 62;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const am = c.createGain();
  am.gain.value = 0.5;
  const lfo = c.createOscillator();
  lfo.frequency.value = 25;
  const lg = c.createGain();
  lg.gain.value = 0.5;
  lfo.connect(lg).connect(am.gain);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.12);
  g.gain.setValueAtTime(vol, t0 + dur - 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(lp).connect(am).connect(g).connect(master);
  o.start(t0);
  lfo.start(t0);
  o.stop(t0 + dur + 0.05);
  lfo.stop(t0 + dur + 0.05);
}

const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

// ---- 録音（にゃんどくと同じ、ElevenLabs で作った音。読み込めるまでは下の合成音で代わりに鳴らす）----
type SampleName = 'cat' | 'cross' | 'conflict' | 'win';
const sampleUrls = import.meta.glob('../assets/sfx/*.wav', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const buffers = new Map<SampleName, AudioBuffer>();
const SAMPLE_GAIN: Record<SampleName, number> = { cat: 0.26, cross: 0.14, conflict: 0.18, win: 0.4 };
let loading = false;
function loadSamples(c: AudioContext): void {
  if (loading) return;
  loading = true;
  for (const [path, url] of Object.entries(sampleUrls)) {
    const m = /\/(\w+)\.wav$/.exec(path);
    if (!m) continue;
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((d) => c.decodeAudioData(d))
      .then((buf) => buffers.set(m[1] as SampleName, buf))
      .catch(() => {
        /* 読めなければ合成音のまま */
      });
  }
}
const semis = (n: number): number => Math.pow(2, n / 12);
/** 録音を鳴らす。rate は再生速度（音の高さ）。鳴らせたら true。 */
function sample(name: SampleName, rate = 1, gainScale = 1): boolean {
  const c = audio();
  if (!c || !master) return !on;
  loadSamples(c);
  const buf = buffers.get(name);
  if (!buf) return false;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain();
  g.gain.value = SAMPLE_GAIN[name] * gainScale;
  src.connect(g).connect(master);
  src.start();
  return true;
}

export const sfx = {
  /** 数字を おいた（にくきゅうで ぽん。数字が 大きいほど 音が 高く） */
  place(v = 1): void {
    if (!gate('place', 25)) return;
    const step = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, Math.max(0, v - 1))]!;
    tone(330 * Math.pow(2, step / 12), 0.11, 'triangle', 0.07, 0, 0, 2400);
    puff(0.05, 0.05, 900, 0, 0.8);
    buzz(6);
  },
  /** むれが できた（にゃっ） */
  done(): void {
    if (!gate('done', 60)) return;
    meow(520, 0.26, 0.085);
    tone(1046.5, 0.14, 'sine', 0.035, 0.2, 0, 3200);
    buzz([8, 30, 12]);
  },
  /** 消した（ぽふっ） */
  erase(): void {
    if (!gate('erase', 30)) return;
    puff(0.08, 0.07, 600, 0, 0.7);
    tone(380, 0.06, 'sine', 0.03, 0, 260, 2000);
  },
  /** ルール違反が ふえた（ふにゃ… 低く 下がる 小さな 声） */
  wrong(): void {
    if (!gate('wrong', 250)) return;
    // やわらかい「ぽん…ぽぅ」。サイン波を 2 つ、ゆっくり下げるだけ（声や録音は使わない）
    tone(392, 0.2, 'sine', 0.05, 0, 330, 1600);
    tone(294, 0.3, 'sine', 0.045, 0.12, 247, 1300);
    buzz(14);
  },
  back(): void {
    if (!gate('back', 30)) return;
    tone(330, 0.07, 'sine', 0.04, 0, 220, 2400);
    puff(0.04, 0.03, 1200);
  },
  hint(): void {
    tone(880, 0.12, 'sine', 0.08, 0, 0, 3000);
    tone(1318.5, 0.2, 'sine', 0.07, 0.1, 0, 3000);
    buzz(10);
  },
  /** できあがり（にゃー → ごろごろ + きらきら） */
  /** ボタンを押した（下で録音に差し替える） */
  tap(): void {
    tone(660, 0.06, 'sine', 0.04, 0, 520, 2400);
  },
  clear(): void {
    meow(560, 0.42, 0.09, 0, 1.6);
    purr(1.15, 0.1, 0.3);
    [0, 4, 7, 12, 16].forEach((s, i) => tone(523.25 * Math.pow(2, s / 12), 0.4, 'triangle', 0.045, 0.45 + i * 0.1, 0, 3400));
    buzz([30, 40, 60]);
  },
};

// 録音に差し替える（読み込めていないときだけ、上の合成音が鳴る）
const synth = { ...sfx };
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
sfx.place = (v = 1): void => {
  if (!gate('place', 25)) return;
  if (sample('cat', semis(LADDER[Math.min(9, Math.max(0, v - 1))]! - 2))) buzz(6);
  else synth.place(v);
};
sfx.done = (): void => {
  if (!gate('done', 60)) return;
  if (sample('cat', semis(10), 0.8)) buzz([8, 30, 12]);
  else synth.done();
};
sfx.erase = (): void => {
  if (!gate('erase', 30)) return;
  if (!sample('cross', semis(-3), 0.8)) synth.erase();
};
sfx.wrong = (): void => {
  if (!gate('wrong', 250)) return;
  synth.wrong(); // 録音（conflict）は気持ち悪いと言われたので使わない（2026-12-07）
};
sfx.back = (): void => {
  if (!gate('back', 30)) return;
  if (!sample('cross', semis(-5), 0.9)) synth.back();
};
sfx.clear = (): void => {
  if (sample('win')) buzz([30, 40, 60]);
  else synth.clear();
};

/** ボタンを押した（ぽん。置く音・消す音とは別の、軽い音） */
sfx.tap = (): void => {
  if (!gate('tap', 40)) return;
  if (sample('cross', semis(4), 0.7)) buzz(5);
  else {
    tone(660, 0.06, 'sine', 0.04, 0, 520, 2400);
    puff(0.03, 0.02, 1400);
  }
};
