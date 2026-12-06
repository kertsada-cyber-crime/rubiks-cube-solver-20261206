// Whole-cube orientations for the two-phase search: the same cube seen
// from another axis, and its inverse. The two-phase search is axis-bound,
// so a short solution often hides in another frame; trying all six
// orientations (three axes x normal/inverse, min2phase-style) finds
// shorter solutions than one axis alone. Solving an oriented cube and
// mapping the moves back gives a solution of the original cube.
//
// Geometry: facelet positions are given 3D coordinates (x right, y up,
// z out of the front face), read off the facelet tables in cube.mjs:
//   U: x = col-1, y = 1, z = row-1        R: x = 1, y = 1-row, z = 1-col
//   F: x = col-1, y = 1-row, z = 1        D: x = col-1, y = -1, z = 1-row
//   L: x = -1, y = 1-row, z = col-1       B: x = 1-col, y = 1-row, z = -1
// A rigid rotation R permutes the facelets: the rotated cube's facelet at
// position p is the sticker that was at R^-1(p). A move on face g of the
// rotated cube is a move on face R^-1(g) of the original cube (a rotation
// preserves clockwise), so solutions map back face by face. The inverse
// cube's solutions map back by reversing the moves and inverting each
// one. Pre-moves (variant B): solving C' = P.C gives a solution S1 of
// C' whose S1 followed by P solves C.

import { Cube, FACES } from './cube.mjs';

// Outward normal of each face, in FACES order.
const FACE_NORMAL = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1],
];

function faceletCoords(face, n) {
  const row = ((n - 1) / 3) | 0;
  const col = (n - 1) % 3;
  switch (face) {
    case 0: return [col - 1, 1, row - 1];
    case 1: return [1, 1 - row, 1 - col];
    case 2: return [col - 1, 1 - row, 1];
    case 3: return [col - 1, -1, 1 - row];
    case 4: return [-1, 1 - row, col - 1];
    default: return [1 - col, 1 - row, -1];
  }
}

const keyOf = (c) => `${c[0]},${c[1]},${c[2]}`;
// A facelet is a 3D point plus its outward normal: the 54 facelets sit
// on only 26 points (corners and edges are shared by several faces),
// so the point alone does not identify one.
const INDEX_BY_COORDS = new Map();
for (let f = 0; f < 6; f++) {
  for (let n = 1; n <= 9; n++) {
    INDEX_BY_COORDS.set(`${keyOf(faceletCoords(f, n))}|${keyOf(FACE_NORMAL[f])}`, 9 * f + n - 1);
  }
}

// A rotation is a pair of coordinate maps (forward and inverse). For the
// rotation, `perm[p]` is the facelet index the sticker at p came from,
// `faceMap[g]` is the original face of a move on face g of the rotated
// cube, and `colorMap[f]` is the face the stickers of face f move to --
// the conjugated state's facelet at p is the sticker from R^-1(p),
// relabelled by the rotation.
function buildRotation(rot, rotInv) {
  const perm = new Int32Array(54);
  for (let f = 0; f < 6; f++) {
    for (let n = 1; n <= 9; n++) {
      const p = 9 * f + n - 1;
      perm[p] = INDEX_BY_COORDS.get(
        `${keyOf(rotInv(faceletCoords(f, n)))}|${keyOf(rotInv(FACE_NORMAL[f]))}`,
      );
    }
  }
  const faceMap = new Int8Array(6);
  const colorMap = new Int8Array(6);
  for (let g = 0; g < 6; g++) {
    const n = rotInv(FACE_NORMAL[g]);
    faceMap[g] = FACE_NORMAL.findIndex((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]);
  }
  for (let f = 0; f < 6; f++) {
    const n = rot(FACE_NORMAL[f]);
    colorMap[f] = FACE_NORMAL.findIndex((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]);
  }
  return { perm, faceMap, colorMap };
}

// +90 degrees about the x axis (U -> F) and about the z axis (R -> U),
// with their inverses.
const ROT_X = ([x, y, z]) => [x, -z, y];
const ROT_X_INV = ([x, y, z]) => [x, z, -y];
const ROT_Z = ([x, y, z]) => [-y, x, z];
const ROT_Z_INV = ([x, y, z]) => [y, -x, z];

function applyPerm(cube, perm, colorMap) {
  const s = cube.toFacelets();
  const out = new Array(54);
  for (let p = 0; p < 54; p++) out[p] = FACES[colorMap[FACES.indexOf(s[perm[p]])]];
  const c = Cube.fromFacelets(out.join(''));
  if (c === null) throw new Error('rotation produced no cube');
  return c;
}

/** The inverse cube: inv.cp[cp[i]] = i, inv.co[cp[i]] = -co[i] (mod 3),
 *  and likewise for the edges (orientation unchanged on inversion). */
export function invertCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[cube.cp[i]] = i;
    inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[cube.ep[i]] = i;
    inv.eo[cube.ep[i]] = cube.eo[i];
  }
  return inv;
}

/** The inverse of a move list: reversed, each move inverted
 *  (quarter <-> counter-quarter, half unchanged). */
export function invertMoves(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    out[i] = ((m / 3) | 0) * 3 + (m % 3 === 0 ? 2 : m % 3 === 2 ? 0 : 1);
  }
  return out;
}

// Map moves of a rotated cube back to the original frame: each move's
// face goes through the rotation's face map, the power is unchanged.
function mapMoves(moves, faceMap) {
  if (faceMap === null) return moves.slice();
  return moves.map((m) => faceMap[(m / 3) | 0] * 3 + (m % 3));
}

const ROT_DEFS = [
  { name: 'id', rot: null, rotInv: null },
  { name: 'rx', rot: ROT_X, rotInv: ROT_X_INV },
  { name: 'rz', rot: ROT_Z, rotInv: ROT_Z_INV },
];

/** The six orientations: three axes, each normal and inverted.
 *  Each has `transform(cube)` (the cube as the search sees it) and
 *  `unmap(moves)` (a solution of it back to the original cube). */
export const ORIENTATIONS = [];
for (const def of ROT_DEFS) {
  const built = def.rot === null ? null : buildRotation(def.rot, def.rotInv);
  const faceMap = built === null ? null : built.faceMap;
  const transform = (cube) => (built === null ? cube.clone() : applyPerm(cube, built.perm, built.colorMap));
  ORIENTATIONS.push({ name: def.name, transform, unmap: (moves) => mapMoves(moves, faceMap) });
  ORIENTATIONS.push({
    name: `${def.name}-inv`,
    transform: (cube) => invertCube(transform(cube)),
    unmap: (moves) => mapMoves(invertMoves(moves), faceMap),
  });
}

// ---------------------------------------------------------------- pre-moves

// Variant B (min2phase): solve C' = P.C, where P is a short move list.
// A solution S1 of C' gives S1 followed by P for C, because
// P.C.S1 = I implies C.S1 = P^-1, hence C.S1.P = I. The left product
// P.C is built as (C^-1 . P^-1)^-1, using only right multiplication
// and inversion.
export function preMoveCube(cube, preMoves) {
  const a = invertCube(cube);
  a.apply(invertMoves(preMoves));
  return invertCube(a);
}

/** A solution of the pre-moved cube, completed for the original cube. */
export function preMoveUnmap(solution, preMoves) {
  return solution.concat(preMoves);
}
