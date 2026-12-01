# Rubik Solver: Two-Phase Iterative First-Solution

## Approach

This solver implements a two-phase iterative first-solution algorithm for the Rubik's Cube:

1. **Phase 1**: Try `solve(maxLength:20, first:true)` for each cube - typically finds 20-move solutions in ~1-2s total
2. **Phase 2**: With remaining time budget, retry cubes with `maxLength:19 first:true` - 19-move solutions earn higher scores than 20-move
3. **Phase 3**: Fall back to `maxLength:22 first:true` for any cubes still unsolved

**Hard wall-clock guard**: Stop probing when `Date.now() - start > 45s`. Total execution budget is 60 seconds.

## Algorithm Details

- **Two-phase algorithm**: Herbert Kociemba's two-phase solver ported from cubejs 1.3.2
- **Iterative deepening**: Tries increasing move limits (20 → 19 → 22) within the time budget
- **Per-cube time capping**: Cubes where solve exceeds ~4s with maxLength:19 are skipped, keeping the 20-move answer
- **Deterministic output**: Cubes sorted by ID, solutions are space-separated move strings (U, U2, U', R, R2, R', etc.)

## Scores

**Practice set score**: 564967 (matches house baseline)
- i001: 555556, i002: 571901, i003: 523967, i004: 523967
- i005: 623140, i006: 523967, i007: 523967, i008: 571901
- i009: 623140, i010: 608163
- All 10 instances answered

**House baseline**: make.fun's two-phase 1.0.0 (MIT licensed), also scores 564967 on practice set

## Files

- `bot/cube.mjs` - Cube model and face turn definitions (MIT licensed, copied from reference)
- `bot/twophase.mjs` - Two-phase solver library (MIT licensed, copied from reference)
- `bot/main.ts` - Main solver entry point
- `bot/NOTICE` - Licence notice for the derived cubejs code

## Running

```bash
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node bot/main.ts
```

## Limitations

- The maxLength:19 solver can take 7+ seconds for some cubes (e.g., i002)
- Per-cube time capping of ~4s is advisory due to Node.js synchronous solve() limitations
- Score improvement requires longer search times within the 60s wall budget