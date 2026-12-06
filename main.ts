// Rubik's Cube solver for make.fun (rubiks-cube-solver-01-run-20261206).
// Node 22 runs `node main.ts`: plain JavaScript, no types, no network, no
// clock. The whole run is bounded by node counts, never by wall time, so
// two executions write the same bytes.
//
// Plan per cube (min2phase-style, from the research synthesis): try the
// cube in six orientations (three axes x normal/inverse, transforms.mjs),
// because the two-phase search is axis-bound and a short solution often
// hides in another frame. Phase A takes a first solution of at most 21
// moves in every orientation; phase B then probes for a total of 19
// with a per-probe node cap, the cube set snapshotted per phase so a
// cube that improves mid-phase still gets its remaining orientations.
// A move-order phase then tries 28 fixed move orders at 19 moves on
// every cube still at 20 -- a reordered tree visits a different prefix,
// which is how the hardest cube's 19 turns up. Phase C probes for 18.
// Whatever pool is left is deliberately unspent rather than burned on
// tight tickets, which earlier experiments showed find nothing. Every
// solution is replayed on the local cube model and asserted solved
// before it is written.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { buildTables } from './tables.mjs';
import { solve } from './search.mjs';
import { ORIENTATIONS } from './transforms.mjs';

const IN = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budget shared by all 10 cubes. At the measured ~11M nodes/second
// this is ~35 seconds of search, plus ~4 seconds to build the tables --
// inside the 60-second wall even if the grader's CPU is slower. It is a
// count, not a time: the run is deterministic.
const POOL = 380000000;
const PROBE_CAP = 3000000; // nodes per (cube, orientation) probe
const PROBE2_CAP = 2000000; // nodes per (cube, orientation) phase-C probe
const FAST_CAP = 10000000; // nodes per (cube, orientation) fast pass
const ORDER_CAP = 1000000; // nodes per move-order attempt
const N_ORDERS = 28; // move orders tried per cube in the move-order phase

const T = buildTables();

const ids = readdirSync(IN).sort();
const cubes = ids.map((id) => {
  const cube = Cube.fromFacelets(readFileSync(join(IN, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  return { id, cube };
});

let pool = POOL;
const best = new Map();

// One attempt: solve `cube` seen through `orient`, within `maxLength`
// and `cap` nodes, and map the moves back to the original frame.
// Returns {moves, nodes} with moves null when nothing was found.
function attempt(cube, orient, maxLength, first, cap) {
  const capNow = Math.min(cap, pool);
  if (capNow <= 0) return { moves: null, nodes: 0 };
  const r = solve(orient.transform(cube), T, { maxLength, first, nodes: capNow });
  pool -= r.nodes;
  if (r.moves === null) return { moves: null, nodes: r.nodes };
  return { moves: orient.unmap(r.moves), nodes: r.nodes };
}

// Phase A: a first solution of at most 21 moves, in every orientation.
for (const { id, cube } of cubes) {
  let cur = null;
  for (const orient of ORIENTATIONS) {
    const r = attempt(cube, orient, 21, true, FAST_CAP);
    if (r.moves !== null && (cur === null || r.moves.length < cur.length)) cur = r.moves;
    if (pool <= 0) break;
  }
  if (cur === null) throw new Error(`${id}: no solution within 21 moves`);
  best.set(id, cur);
}

// Phases B and C: probe for a total of `target` moves. The cube set is
// snapshotted at the start of the phase, so a cube that improves
// mid-phase still gets its remaining orientations -- a tight bound is a
// fresh draw each time, and a shorter solution can turn up in any frame.
function probe(target, cap) {
  const round = cubes.filter(({ id }) => best.get(id).length >= target);
  for (const { id, cube } of round) {
    for (const orient of ORIENTATIONS) {
      if (pool <= 0) return;
      const r = attempt(cube, orient, target, false, cap);
      if (r.moves !== null && r.moves.length < best.get(id).length) best.set(id, r.moves);
    }
  }
}

// Deterministic pseudo-random move orders (LCG, fixed seed): a different
// order explores a different prefix of the depth-first tree within the
// same node cap, so a short solution hiding past the usual prefix can
// turn up. The orders are generated here, not read from a table, so the
// phase is fully reproducible.
let lcgSeed = 987654321;
const lcg = () => {
  lcgSeed = (lcgSeed * 1103515245 + 12345) & 0x7fffffff;
  return lcgSeed / 0x7fffffff;
};
function moveOrders() {
  const orders = [];
  for (let k = 0; k < N_ORDERS; k++) {
    const a = [...Array(18).keys()];
    for (let i = a.length - 1; i > 0; i--) {
      const j = (lcg() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    orders.push(a);
  }
  return orders;
}

// Move-order phase: for every cube still longer than `target`, try the
// fixed set of move orders at that target, base orientation only, one
// million nodes each. The identity frame needs no unmapping.
function moveOrderPhase(target) {
  const orders = moveOrders();
  const round = cubes.filter(({ id }) => best.get(id).length > target);
  for (const { id, cube } of round) {
    for (const order of orders) {
      if (pool <= 0) return;
      const budget = Math.min(ORDER_CAP, pool);
      const r = solve(cube, T, { maxLength: target, nodes: budget, order });
      pool -= r.nodes;
      if (r.moves !== null && r.moves.length < best.get(id).length) best.set(id, r.moves);
    }
  }
}

probe(19, PROBE_CAP);
moveOrderPhase(19);
probe(18, PROBE2_CAP);


// Write out, verifying each solution by replaying it first.
for (const { id, cube } of cubes) {
  const moves = best.get(id);
  if (!cube.clone().apply(moves).isSolved()) throw new Error(`${id}: solution does not solve the cube`);
  mkdirSync(join(OUT, id), { recursive: true });
  writeFileSync(join(OUT, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
