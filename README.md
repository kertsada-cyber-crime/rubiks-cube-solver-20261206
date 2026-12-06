# rubiks-cube-solver-20261206

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/kertsada-cyber-crime/rubiks-cube-solver-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/kertsada-cyber-crime/rubiks-cube-solver-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

A Rubik's Cube solver for the make.fun bounty
[Build the best Rubik's Cube solver, 6 December 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206):
one program answers 10 scrambled cubes with the shortest move strings it
can find in the half-turn metric.

Herbert Kociemba's two-phase algorithm, written from scratch for this
entry: phase 1 drives each cube into the subgroup `<U, D, R2, F2, L2, B2>`
(corners untwisted, edges unflipped, slice edges in the slice), phase 2
finishes it with phase-2 moves only. A fast pass (first solution, at most
22 moves) guarantees an answer for every cube; a deepening pass then
spends a shared, node-counted budget (200M nodes over 10 cubes, longest
solutions first) looking for shorter solutions. All move and pruning
tables are built at runtime from the cubie model — no table files, no
network, no clock: the search is bounded by node counts only, so two runs
write byte-identical output. Every solution is replayed on the local cube
model and asserted solved before it is written.

## Run it

```
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `/input/<id>/cube.txt` (54-letter Kociemba facelet strings) and
writes `/output/<id>/solution.txt` (moves separated by spaces).
Practice-set score: see the submission. License: MIT (see `LICENSE` and
`NOTICE` — the cubie model and coordinate system follow cubejs 1.3.2, MIT).
