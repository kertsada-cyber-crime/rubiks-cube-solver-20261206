// Herbert Kociemba's two-phase search, written from scratch for this entry
// (coordinates and tables in tables.mjs; see NOTICE for the algorithm's
// origin). No clock is read anywhere: the search is bounded only by a node
// count, so two runs spend the same nodes and write the same bytes.
//
// Phase 1 drives the cube into the subgroup <U, D, R2, F2, L2, B2> --
// corners untwisted, edges unflipped, slice edges in the slice -- by
// iterative deepening on the phase-1 length. For each phase-1 sequence,
// phase 2 finishes the cube with phase-2 moves only, again by deepening
// on the phase-2 length. With `first`, the search stops at its first
// solution (the baseline's behaviour); without it, it keeps going for
// shorter solutions until the node budget is spent, and returns the
// shortest one it found.
//
//   solve(cube, T, {maxLength, nodes, first})
//     -> {moves, nodes}: moves is an array of move numbers, or null when
//        nothing within maxLength was found; nodes is how many search
//        nodes were spent. `d1` restricts the phase-1 deepening to one
//        exact phase-1 length (the deep probes use 13); `order` is a
//        caller-supplied permutation of the 18 moves tried first.

import {
  COORD,
  IN_MOVES2,
  NEXT1,
  NEXT2,
  N_SLICE,
  N_SLICE2,
  PARITY_STEP,
  cornerParity,
} from './tables.mjs';

export function solve(cube, T, { maxLength = 22, nodes = Infinity, first = false, order = null, d1 = null } = {}) {
  // Starting coordinates of the scrambled cube.
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frToBr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frToBr0 / N_SLICE2) | 0; // FRtoBR = slice * 24 + order
  const parity0 = cornerParity(cube);
  const urfToDlf0 = COORD.URFtoDLF.get(cube);
  const urToUl0 = COORD.URtoUL.get(cube);
  const ubToDf0 = COORD.UBtoDF.get(cube);

  // The order moves are tried in: by default the tables' own order, or
  // a caller-supplied permutation of the 18 moves. A different order
  // explores a different prefix of the depth-first tree within the same
  // node cap, which is how a short solution hiding past the usual
  // prefix turns up.
  const N1 = NEXT1.slice();
  const N2 = NEXT2.slice();
  if (order !== null) {
    const rank = new Int8Array(18);
    for (let i = 0; i < 18; i++) rank[order[i]] = i;
    const sortByRank = (list) => Int8Array.from(list).sort((a, b) => rank[a] - rank[b]);
    for (let last = 0; last < 7; last++) {
      N1[last] = sortByRank(NEXT1[last]);
      N2[last] = sortByRank(NEXT2[last]);
    }
  }

  const path = new Int8Array(40); // the moves of the solution being built
  let best = null; // shortest solution found, as move numbers
  let bestLen = maxLength + 1;
  let spent = 0; // nodes spent so far (the only budget that matters)
  let halted = false; // true once the budget is spent or `first` is met

  // Lower bound on the moves still needed in phase 1: the further of the
  // (slice, flip), (slice, twist) and joint (flip, twist) pruning
  // tables. The joint table's depth is at most 10, so when 10 or more
  // moves remain it cannot prune and the lookup is skipped.
  const h1 = (flip, twist, slice, left) =>
    Math.max(
      T.sliceFlip[N_SLICE * flip + slice],
      T.sliceTwist[N_SLICE * twist + slice],
      left < 10 ? T.twistFlip[(twist << 11) | flip] : 0,
    );

  // Lower bound on the moves still needed in phase 2: the further of the
  // (slice-order, URtoDF, parity) and (slice-order, URFtoDLF, parity)
  // pruning tables. `frToBr` here is the slice-order part (0..23): after
  // phase 1 the slice edges sit in the slice, so that is all it can be.
  const h2 = (urToDf, urfToDlf, frToBr, parity) =>
    Math.max(
      T.sliceURtoDFParity[(N_SLICE2 * urToDf + frToBr) * 2 + parity],
      T.sliceURFtoDLFParity[(N_SLICE2 * urfToDlf + frToBr) * 2 + parity],
    );

  // Depth-first phase 2: exactly `left` moves remain, `depth` moves of
  // the whole solution are already fixed in path. Returns true when the
  // moves in path solve the cube.
  function phase2(depth, left, urToDf, urfToDlf, frToBr, parity, lastFace) {
    if (++spent > nodes) {
      halted = true;
      return false;
    }
    if (left === 0) return h2(urToDf, urfToDlf, frToBr, parity) === 0;
    if (h2(urToDf, urfToDlf, frToBr, parity) > left) return false;
    const next = N2[lastFace];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          left - 1,
          T.URtoDF[urToDf * 18 + m],
          T.URFtoDLF[urfToDlf * 18 + m],
          T.FRtoBR[frToBr * 18 + m],
          PARITY_STEP[parity][m],
          (m / 3) | 0,
        )
      ) {
        return true;
      }
      if (halted) return false;
    }
    return false;
  }

  // A phase-1 sequence of length d1 is fixed in path[0..d1): replay it to
  // get the phase-2 coordinates, then try phase-2 lengths from the lower
  // bound upward while the total stays under the best solution so far.
  function enterPhase2(d1) {
    let urfToDlf = urfToDlf0;
    let frToBr = frToBr0;
    let parity = parity0;
    let urToUl = urToUl0;
    let ubToDf = ubToDf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urfToDlf = T.URFtoDLF[urfToDlf * 18 + m];
      frToBr = T.FRtoBR[frToBr * 18 + m];
      parity = PARITY_STEP[parity][m];
      urToUl = T.URtoUL[urToUl * 18 + m];
      ubToDf = T.UBtoDF[ubToDf * 18 + m];
    }
    const urToDf = T.merge[urToUl * 336 + ubToDf];
    const lastFace = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = h2(urToDf, urfToDlf, frToBr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urToDf, urfToDlf, frToBr, parity, lastFace)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) halted = true;
        return;
      }
      if (halted) return;
    }
  }

  // Depth-first phase 1: exactly `left` moves remain to reach the
  // subgroup. At the bottom, when the subgroup is reached, hand over to
  // phase 2 -- unless the last phase-1 move is itself a phase-2 move, in
  // which case the same whole sequence is found again with one fewer
  // phase-1 move (phase-2 moves leave flip, twist and slice untouched),
  // so it is skipped here to avoid the duplicate.
  function phase1(depth, left, flip, twist, slice, lastFace) {
    if (++spent > nodes) {
      halted = true;
      return;
    }
    if (left === 0) {
      if (h1(flip, twist, slice, 0) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
        enterPhase2(depth);
      }
      return;
    }
    if (h1(flip, twist, slice, left) > left) return;
    const next = N1[lastFace];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        left - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0,
        (m / 3) | 0,
      );
      if (halted) return;
    }
  }

  // Iterative deepening on the phase-1 length; bestLen shrinks as shorter
  // solutions turn up, which ends the loop early. With `d1` set, only
  // that one phase-1 length is tried.
  const d1List = d1 === null ? null : [d1];
  for (let k = 0; (d1List === null ? k < bestLen : k < d1List.length) && !halted; k++) {
    const d = d1List === null ? k : d1List[k];
    if (d >= bestLen) break;
    phase1(0, d, flip0, twist0, slice0, 6);
  }
  return { moves: best, nodes: spent };
}
