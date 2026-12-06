// Rubik's Cube solver for make.fun (rubiks-cube-solver-01-run-20261206).
// Node 22 runs `node main.ts`: plain JavaScript, no types, no network, no
// clock. The whole run is bounded by node counts, never by wall time, so
// two executions write the same bytes.
//
// Plan per cube: a fast two-phase pass (first solution, at most 22 moves)
// guarantees an answer; then a deepening pass spends a shared node budget
// (longest solutions first, unused budget flowing on) looking for shorter
// solutions, down to 17 moves. Every solution is replayed on the local
// cube model and asserted solved before it is written.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { buildTables } from './tables.mjs';
import { solve } from './search.mjs';

const IN = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budget for the deepening pass, shared by all 10 cubes. At the
// measured ~18M nodes/second on this machine this is ~11 seconds of
// search, plus ~2 seconds to build the tables and ~1 second for the fast
// pass -- well inside the 60-second wall even if the grader's CPU is
// twice as slow. It is a count, not a time: the run is deterministic.
const DEEP_POOL = 200000000;
const STOP_AT = 17; // a solution this short needs no more polishing

const T = buildTables();

const ids = readdirSync(IN).sort();
const cubes = ids.map((id) => {
  const cube = Cube.fromFacelets(readFileSync(join(IN, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  return { id, cube };
});

// Fast pass: first solution of at most 22 moves for every cube.
const best = new Map();
for (const { id, cube } of cubes) {
  const r = solve(cube, T, { maxLength: 22, first: true });
  if (r.moves === null) throw new Error(`${id}: no solution within 22 moves`);
  best.set(id, r.moves);
}

// Deepening pass: longest solutions first; each cube gets an even share
// of the pool that is still left, and whatever it does not spend flows on
// to the next cube. A cube already at STOP_AT moves is left alone.
let pool = DEEP_POOL;
const order = [...cubes].sort((a, b) => best.get(b.id).length - best.get(a.id).length);
for (let k = 0; k < order.length && pool > 0; k++) {
  const { id, cube } = order[k];
  const cur = best.get(id);
  if (cur.length <= STOP_AT) continue;
  const stillOpen = order.slice(k).filter((c) => best.get(c.id).length > STOP_AT).length;
  const share = Math.floor(pool / stillOpen);
  if (share <= 0) break;
  const r = solve(cube, T, { maxLength: cur.length - 1, nodes: share });
  pool -= r.nodes;
  if (r.moves !== null && r.moves.length < cur.length) best.set(id, r.moves);
}

// Write out, verifying each solution by replaying it first.
for (const { id, cube } of cubes) {
  const moves = best.get(id);
  if (!cube.clone().apply(moves).isSolved()) throw new Error(`${id}: solution does not solve the cube`);
  mkdirSync(join(OUT, id), { recursive: true });
  writeFileSync(join(OUT, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
