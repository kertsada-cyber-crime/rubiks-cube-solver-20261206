// Kociemba coordinates, move tables and pruning tables for the two-phase
// solver, built from scratch at runtime (no table files in the repo).
// The coordinates themselves are the standard ones of Herbert Kociemba's
// two-phase algorithm (see NOTICE): corner twist (3^7), edge flip (2^11),
// the slice-edge permutation FRtoBR (11,880 = 495 slice positions x 24
// orders), the corner permutation URFtoDLF (20,160), and the edge
// permutations URtoDF (20,160), URtoUL (1,320) and UBtoDF (1,320).
// Everything here is computed from cube.mjs's BASIC turns, so the tables
// agree with the model by construction.

import { BASIC, Cube } from './cube.mjs';

// Sizes of the coordinate spaces.
export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_FRtoBR = 11880;
export const N_SLICE = 495; // FRtoBR / 24: which positions hold slice edges
export const N_SLICE2 = 24; // FRtoBR % 24: the order of the slice edges
export const N_URFtoDLF = 20160;
export const N_URtoDF = 20160;
export const N_URtoUL = 1320;
export const N_UBtoDF = 1320;
export const N_PARITY = 2;

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2 (move numbers).
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;
export { IN_MOVES2 };

// A quarter turn of a face flips the corner parity; a half turn does not.
// PARITY_STEP[parity][move] is the parity after the move.
export const PARITY_STEP = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// The moves allowed after a move of face `last` (6 = none yet): never the
// same face twice in a row, and opposite faces only in the order U-D, R-L,
// F-B, so after D no U, after L no R, after B no F. Phase 1 may use all 18
// moves; phase 2 only MOVES2.
function allowedMoves(moves, last) {
  if (last === 6) return Int8Array.from(moves);
  return Int8Array.from(moves.filter((m) => {
    const face = (m / 3) | 0;
    return face !== last && face !== last - 3;
  }));
}
export const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const all = Array.from({ length: 18 }, (_, m) => m);
  return allowedMoves(all, last);
});
export const NEXT2 = Array.from({ length: 7 }, (_, last) => allowedMoves(MOVES2, last));

// ---------------------------------------------------------------- helpers

const binom = (n, k) => {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i > n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const fact = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const rotLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

// A coordinate for the permutation of the cubies `lo..hi` (corners or
// edges): the index packs which slots those cubies occupy (a combination)
// with their order inside those slots (a permutation). `fromEnd` counts the
// combination from the far end, which makes the solved slice arrangement
// index 0 -- the property phase 2 relies on.
function permCoord(isCorner, lo, hi, fromEnd = false) {
  const span = hi - lo; // cubies after the first: index = combo * (span+1)! + perm
  const nPerm = fact(span + 1);
  const nAll = isCorner ? 7 : 11;
  const key = isCorner ? 'cp' : 'ep';
  const slot = new Array(span + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= span; i++) slot[i] = i + lo;
      let b = index % nPerm;
      let a = (index / nPerm) | 0;
      const perm = cube[key];
      for (let i = 0; i <= nAll; i++) perm[i] = -1;
      for (let j = 1; j <= span; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotRight(slot, 0, j);
          k--;
        }
      }
      let x = span;
      if (fromEnd) {
        for (let j = 0; j <= nAll; j++) {
          const c = binom(nAll - j, x + 1);
          if (a >= c) {
            perm[j] = slot[span - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = nAll; j >= 0; j--) {
          const c = binom(j, x + 1);
          if (a >= c) {
            perm[j] = slot[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[key];
      for (let i = 0; i <= span; i++) slot[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = nAll; j >= 0; j--) {
          if (lo <= perm[j] && perm[j] <= hi) {
            a += binom(nAll - j, x + 1);
            slot[span - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= nAll; j++) {
          if (lo <= perm[j] && perm[j] <= hi) {
            a += binom(j, x + 1);
            slot[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = span; j >= 0; j--) {
        let k = 0;
        while (slot[j] !== lo + j) {
          rotLeft(slot, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * nPerm + b;
    },
  };
}

// Corner twist: base-3 number of co[0..6]; co[7] follows from the sum.
const twistCoord = {
  set(cube, v) {
    let sum = 0;
    for (let i = 6; i >= 0; i--) {
      const o = v % 3;
      v = (v / 3) | 0;
      cube.co[i] = o;
      sum += o;
    }
    cube.co[7] = (3 - (sum % 3)) % 3;
    return cube;
  },
  get(cube) {
    let v = 0;
    for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
    return v;
  },
};

// Edge flip: base-2 number of eo[0..10]; eo[11] follows from the parity.
const flipCoord = {
  set(cube, v) {
    let sum = 0;
    for (let i = 10; i >= 0; i--) {
      const o = v % 2;
      v = (v / 2) | 0;
      cube.eo[i] = o;
      sum += o;
    }
    cube.eo[11] = (2 - (sum % 2)) % 2;
    return cube;
  },
  get(cube) {
    let v = 0;
    for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
    return v;
  },
};

export const COORD = {
  twist: twistCoord,
  flip: flipCoord,
  URFtoDLF: permCoord(true, 0, 5),
  URtoUL: permCoord(false, 0, 2),
  UBtoDF: permCoord(false, 3, 5),
  URtoDF: permCoord(false, 0, 5),
  FRtoBR: permCoord(false, 8, 11, true),
};

/** Parity (0 even, 1 odd) of the corner permutation. */
export function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  }
  return s % 2;
}

// ---------------------------------------------------------------- tables

// Move table for one coordinate: table[index * 18 + move] is the index
// after the move. Built by setting a cube to each index, turning it, and
// reading the coordinate back; `corners` picks which half of the cube the
// coordinate reads.
function buildMoveTable(isCorner, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let f = 0; f < 6; f++) {
      for (let p = 0; p < 3; p++) {
        turnBasic(cube, isCorner, f);
        table[i * 18 + f * 3 + p] = COORD[coord].get(cube);
      }
      turnBasic(cube, isCorner, f);
    }
  }
  return table;
}

// Applies one BASIC quarter turn to the corners (only) or edges (only) of
// a cube, in place. BASIC turns are single quarter turns, so repeating one
// four times returns to the start -- the move-table loop above relies on
// that to walk quarter, half, counter-quarter, identity.
function turnBasic(cube, isCorner, f) {
  const mv = BASIC[f];
  if (isCorner) {
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = mv.cp[to];
      cp[to] = cube.cp[from];
      co[to] = (cube.co[from] + mv.co[to]) % 3;
    }
    cube.cp = cp;
    cube.co = co;
  } else {
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = mv.ep[to];
      ep[to] = cube.ep[from];
      eo[to] = (cube.eo[from] + mv.eo[to]) % 2;
    }
    cube.ep = ep;
    cube.eo = eo;
  }
}

// Pruning table by breadth-first search from the solved index 0: dist[i]
// is the fewest moves (from `moves`) taking index i to 0, or 255 when
// unreachable. A queue keeps the search linear in the table size.
function buildPruningTable(size, moves, step) {
  const dist = new Uint8Array(size).fill(255);
  dist[0] = 0;
  let frontier = [0];
  let depth = 0;
  while (frontier.length > 0) {
    depth++;
    const next = [];
    for (const i of frontier) {
      for (const m of moves) {
        const j = step(i, m);
        if (dist[j] === 255) {
          dist[j] = depth;
          next.push(j);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

/** Builds every table once and returns them in one object. */
export function buildTables() {
  const T = {};
  T.twist = buildMoveTable(true, 'twist', N_TWIST);
  T.flip = buildMoveTable(false, 'flip', N_FLIP);
  T.FRtoBR = buildMoveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = buildMoveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = buildMoveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = buildMoveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = buildMoveTable(false, 'UBtoDF', N_UBtoDF);

  // Merge: URtoUL x UBtoDF -> URtoDF (-1 when the two halves overlap).
  // The two half-coordinates together place all six UR..DF edges.
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let bad = false;
      for (let i = 0; i < 12; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            bad = true;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = bad ? -1 : COORD.URtoDF.get(b);
    }
  }

  const allMoves = Array.from({ length: 18 }, (_, m) => m);
  // Phase-1 pruning: (slice, twist) and (slice, flip). A slice index is
  // FRtoBR / 24; the slice after a move depends only on the slice before
  // it, so the representative FRtoBR = slice * 24 (order part 0) suffices.
  T.sliceTwist = buildPruningTable(N_SLICE * N_TWIST, allMoves, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = buildPruningTable(N_SLICE * N_FLIP, allMoves, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  // Joint (flip, twist) pruning for phase 1: ignoring the slice can only
  // shorten the distance, so it is an admissible bound, and it is
  // stronger than either slice table alone where the slice is already
  // nearly right. Index = twist * 2048 + flip, so the flip is the low
  // 11 bits and the twist a shift away. BFS from solved, max depth 10.
  T.twistFlip = buildPruningTable(N_TWIST * N_FLIP, allMoves, (i, m) => {
    const flip = i & (N_FLIP - 1);
    const twist = i >> 11;
    return (T.twist[twist * 18 + m] << 11) | T.flip[flip * 18 + m];
  });
  // Phase-2 pruning: (slice-order, URFtoDLF, corner parity) and
  // (slice-order, URtoDF, corner parity). Once phase 1 is done the slice
  // edges sit in the slice, so FRtoBR is just its order part (0..23), and
  // phase-2 moves keep it that way.
  T.sliceURFtoDLFParity = buildPruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_STEP[parity][m];
  });
  T.sliceURtoDFParity = buildPruningTable(N_SLICE2 * N_URtoDF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_STEP[parity][m];
  });
  return T;
}
