// 独立実装 B（audit と、面を選ぶときの除外に使う）。
import type { LevelDef } from '../src/logic.ts';

// ====== 実装 B ======
/** 盤の 先頭の まだ 決まって いない マス f を ふくむ むれ（大きさ v・つながった 形）を えらんで ならべる。 */
export function solveB(d: LevelDef, limit = 3): string[] {
  const n = d.n;
  const N = n * n;
  const hole = (i: number): boolean => d.giv[i] === '#';
  const giv = (i: number): number => (d.giv[i] === '.' || d.giv[i] === '#' ? 0 : Number(d.giv[i]));
  const wall = new Set(d.wall);
  const nbr: number[][] = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) {
    if (hole(i)) continue;
    if (i % n < n - 1 && !hole(i + 1) && !wall.has(2 * i)) {
      nbr[i]!.push(i + 1);
      nbr[i + 1]!.push(i);
    }
    if (i + n < N && !hole(i + n) && !wall.has(2 * i + 1)) {
      nbr[i]!.push(i + n);
      nbr[i + n]!.push(i);
    }
  }
  const links = d.link.map((e) => [e >> 1, (e & 1) === 0 ? (e >> 1) + 1 : (e >> 1) + n] as const);
  const val = new Int8Array(N);
  const sols: string[] = [];
  const enumConn = (f: number, size: number, allowed: (c: number) => boolean, cb: (S: number[]) => void): void => {
    const inS = new Uint8Array(N);
    const ban = new Uint8Array(N);
    const S = [f];
    inS[f] = 1;
    const rec = (): void => {
      if (S.length === size) {
        cb(S);
        return;
      }
      const fr: number[] = [];
      for (const c of S) for (const y of nbr[c]!) if (!inS[y] && !ban[y] && allowed(y) && !fr.includes(y)) fr.push(y);
      const added: number[] = [];
      for (const y of fr) {
        S.push(y);
        inS[y] = 1;
        rec();
        S.pop();
        inS[y] = 0;
        ban[y] = 1;
        added.push(y);
        if (sols.length >= limit) break;
      }
      for (const y of added) ban[y] = 0;
    };
    rec();
  };
  const rec = (): void => {
    if (sols.length >= limit) return;
    let f = -1;
    for (let i = 0; i < N; i++) if (!hole(i) && !val[i]) {
      f = i;
      break;
    }
    if (f < 0) {
      sols.push(Array.from({ length: N }, (_, i) => (hole(i) ? '#' : String(val[i]))).join(''));
      return;
    }
    const vs = giv(f) ? [giv(f)] : Array.from({ length: d.m }, (_, k) => k + 1);
    for (const v of vs) {
      enumConn(
        f,
        v,
        (c) => !val[c] && (giv(c) === 0 || giv(c) === v),
        (S) => {
          const inS = new Set(S);
          for (const c of S) for (const y of nbr[c]!) if (!inS.has(y) && (val[y] === v || (!val[y] && giv(y) === v))) return;
          for (const [a, b] of links) if (inS.has(a) !== inS.has(b)) return;
          for (const c of S) val[c] = v;
          rec();
          for (const c of S) val[c] = 0;
        },
      );
      if (sols.length >= limit) return;
    }
  };
  rec();
  return sols;
}
