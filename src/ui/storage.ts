import { ALL_LEVELS } from '../levels.ts';


// 他のゲームと被らない接頭辞（murezukuri:）。クリア・★は面の番号（1-1〜8-5）に付く。
// 途中のようす（KEY_SAVE）は マスの数字（マスごとに 1 文字: 0 = まだ / 1〜9）と 使ったヒントの数。面を作り直したら v を上げて捨てる。
const KEY = 'murezukuri:v3'; // 2026-12-05 100 面に 作り直し（面の 中身が 変わった）ので 新しく する。v2 = 40 面の 記録 // 2026-12-05 面を 6×6・最大 4 で 作り直したので 記録も 新しく する（v1 は 古い 面の 記録）
const KEY_SAVE = 'murezukuri:save:v4';
const KEY_SAVE_OLD: string[] = ['murezukuri:save:v1', 'murezukuri:save:v2', 'murezukuri:save:v3']; // v1 = 初版の 面（MZ-3/4 で 作り直した ので 途中の ようすだけ 捨てる） // 面を 作り直したら ここに 古い キーを 足して 捨てる。★・クリアは KEY のまま 引きつぐ
export const starsOf = (hints: number): 1 | 2 | 3 => (hints === 0 ? 3 : hints <= 2 ? 2 : 1);
type Rec = { stars: 1 | 2 | 3 };
/** 途中のようす。s = マスの状態、h = ここまでに 見たヒントの数 */
export interface Saved {
  s: string;
  h: number;
}

/** 保存できない環境（プライベートモードなど）でも落ちないように、メモリへ逃がす。 */
const mem = new Map<string, string>();
const kv = {
  get(k: string): string | null {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return mem.get(k) ?? null;
    }
  },
  set(k: string, v: string): void {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      mem.set(k, v);
    }
  },
  del(k: string): void {
    try {
      window.localStorage.removeItem(k);
    } catch {
      mem.delete(k);
    }
  },
};

const readObj = <T>(key: string): Record<string, T> => {
  try {
    const raw = kv.get(key);
    const p = raw ? (JSON.parse(raw) as Record<string, T>) : {};
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
};

export class Progress {
  private data: Record<string, Rec> = readObj<Rec>(KEY);
  private saves: Record<string, Saved> = (KEY_SAVE_OLD.forEach((k) => kv.del(k)), readObj<Saved>(KEY_SAVE));

  private save(): void {
    kv.set(KEY, JSON.stringify(this.data));
  }
  isCleared(id: string): boolean {
    return !!this.data[id];
  }
  stars(id: string): number {
    return this.data[id]?.stars ?? 0;
  }
  isUnlocked(id: string): boolean {
    const i = ALL_LEVELS.findIndex((l) => l.id === id);
    if (i < 0) return false;
    return i === 0 || this.isCleared(ALL_LEVELS[i - 1]!.id);
  }
  /** クリアを記録する。★ は多いほうを残す。 */
  record(id: string, hints: number): number {
    const s = starsOf(hints);
    this.data[id] = { stars: Math.max(s, this.data[id]?.stars ?? 0) as 1 | 2 | 3 };
    this.save();
    this.dropSave(id);
    return s;
  }
  total(): number {
    return ALL_LEVELS.reduce((n, l) => n + (this.isCleared(l.id) ? 1 : 0), 0);
  }
  firstUncleared(): string {
    return (ALL_LEVELS.find((l) => !this.isCleared(l.id)) ?? ALL_LEVELS[ALL_LEVELS.length - 1]!).id;
  }
  unlockAll(): void {
    for (const l of ALL_LEVELS) if (!this.isCleared(l.id)) this.data[l.id] = { stars: 1 };
    this.save();
  }
  clear(): void {
    this.data = {};
    this.saves = {};
    kv.del(KEY);
    kv.del(KEY_SAVE);
    for (const k of KEY_SAVE_OLD) kv.del(k);
  }

  /** 途中のようす（離れても残る。続きから再開できる） */
  progress(id: string): Saved | null {
    const s = this.saves[id];
    return s && typeof s.s === 'string' && /^[0-9]+$/.test(s.s) && Number.isInteger(s.h) ? s : null;
  }
  setProgress(id: string, s: Saved): void {
    this.saves[id] = s;
    kv.set(KEY_SAVE, JSON.stringify(this.saves));
  }
  dropSave(id: string): void {
    if (!(id in this.saves)) return;
    delete this.saves[id];
    kv.set(KEY_SAVE, JSON.stringify(this.saves));
  }
}

export const settings = {
  sfx(): boolean {
    return kv.get('murezukuri:sfx') !== '0';
  },
  setSfx(v: boolean): void {
    kv.set('murezukuri:sfx', v ? '1' : '0');
  },
};
