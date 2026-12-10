// ヒント 1 回で変わる箇所が 1 つだけか、100 面の先頭状態から数える（npm run hint-one）。
import { readFileSync } from 'node:fs';
import { hintFor, isSolved, levelAllow, puzOf, type LevelDef } from '../src/logic.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
let levels = 0, multi = 0, maxCells = 0;
worlds.forEach((w, wi) => w.levels.forEach((l, li) => {
  const p = puzOf(l);
  const val = new Int8Array(p.N);
  for (const c of p.cells) if (p.giv[c]) val[c] = p.giv[c]!;
  if (isSolved(p, val)) return;
  const h = hintFor(p, val, l.sol, levelAllow(wi, li));
  levels++;
  if (h.kind !== "move") { console.log("move でない", l.id, h.kind); return; }
  maxCells = Math.max(maxCells, h.answer.length);
  if (h.answer.length !== 1) multi++;
}));
console.log(`面 ${levels} / 複数箇所になった面 ${multi} / 最大 ${maxCells} 箇所`);
if (multi) process.exit(1);
