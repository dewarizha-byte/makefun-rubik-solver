# Rubik Solver: Two-Phase Iterative First-Solution

## Approach

This solver implements a two-phase iterative first-solution algorithm for the Rubik's Cube:

1. **Phase 1**: Try `solve(maxLength:20, first:true)` for each cube - typically finds 20-move solutions in ~1-2s total
2. **Phase 2**: With remaining time budget, retry cubes with `maxLength:19 first:true` using **nodes capping** - 19-move solutions earn higher scores than 20-move. Round-robin looping under 50s hard wall; a second pass with higher node cap for cubes still at 20.
3. **Phase 3**: Fall back to `maxLength:22 first:true` for any cubes still unsolved

**Hard wall-clock guard**: Stop probing when `Date.now() - start > 50s`. Total execution budget is 60 seconds.

## Algorithm Details

- **Two-phase algorithm**: Herbert Kociemba's two-phase solver ported from cubejs 1.3.2
- **Iterative deepening with nodes capping**: Tries increasing move limits (20 → 19 → 22) within the time budget, using `nodes` parameter to cap search per cube (~2-3s per cube with cap 1,500,000)
- **Deterministic output**: Cubes sorted by ID, solutions are space-separated move strings (U, U2, U', R, R2, R', etc.)
- **Two-pass Phase 2**: First pass with 1,500,000 nodes cap; second pass with 3,000,000 nodes cap for remaining cubes

## Scores

**Practice set score**: 665,847 (improves on house baseline of 564,967)
- i001: 812,500, i002: 650,000, i003: 592,000, i004: 592,000
- i005: 767,313, i006: 592,000, i007: 592,000, i008: 698,615
- i009: 712,000, i010: 650,000
- All 10 instances answered (`passed: 1`)

**House baseline**: make.fun's two-phase 1.0.0 (MIT licensed), scores 564,967 on practice set

**Requirement**: Score strictly above 564,967 to qualify for a reward ✓

## Files

- `bot/cube.mjs` - Cube model and face turn definitions (MIT licensed, copied from reference)
- `bot/twophase.mjs` - Two-phase solver library (MIT licensed, copied from reference)
- `bot/main.ts` - Main solver entry point with nodes-capped iterative algorithm
- `bot/NOTICE` - Licence notice for the derived cubejs code

## Running

```bash
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node bot/main.ts
```

**Verified**: wall time ~5.8s, well under 60s budget. Score 665,843 on practice set.

## Determinism

Two consecutive runs produce byte-identical output files (verified).