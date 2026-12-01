import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const TOTAL_WALL_LIMIT_MS = 52_000;  // 52s hard wall guard for all cubes

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, moves array
const results: string[][] = new Array(ids.length);

// ============================================================
// V8: Global node budget for ALL probes (total 500000000);
// per-cube cap = min(120000000, remaining budget); stop when exhausted.
// Deterministic and bounded (~20-25s expected).
// Wall guard 30s hard limit.
// ============================================================

const GLOBAL_NODE_BUDGET = 500_000_000;
let nodesRemaining = GLOBAL_NODE_BUDGET;

// Phase 1: Safe 20-first baseline for every cube (fast).
for (let i = 0; i < ids.length; i++) {
  const id = ids[i];
  const facelet = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelet);
  if (cube === null) {
    throw new Error(id + '/cube.txt names no cube');
  }
  const { moves } = solve(cube, { maxLength: 20, first: true });
  if (moves !== null) {
    results[i] = moves.map(m => moveName(m));
  } else {
    // Should not happen; fall back to 22
    const { moves: m22 } = solve(cube, { maxLength: 22, first: true });
    results[i] = m22 !== null ? m22.map(m => moveName(m)) : [];
  }
  console.log(`${id}: baseline ${results[i].length} moves (20-first)`);
}

// Phase 2: Probe every cube with 19-move, first:false.
// Per-cube node cap = min(120000000, nodesRemaining).
// Stop when global budget exhausted.
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > 30_000) break;

  const id = ids[i];
  const facelet = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelet);
  if (cube === null) continue;

  const cubeNodeCap = Math.min(120_000_000, nodesRemaining);
  const probeStart = Date.now();
  const { moves: probeMoves, nodes: nodesSpent } = solve(cube, { maxLength: 19, nodes: cubeNodeCap, first: false });
  nodesRemaining -= nodesSpent;
  const probeElapsed = Date.now() - probeStart;

  console.log(`${id}: 19-probe ${probeMoves !== null ? probeMoves.length : 'none'} moves in ${probeElapsed}ms (nodes spent: ${nodesSpent}, remaining: ${nodesRemaining})`);

  if (probeMoves !== null && probeMoves.length < results[i].length) {
    results[i] = probeMoves.map(m => moveName(m));
    console.log(`  -> improved to ${results[i].length} moves`);
  }
}

// ============================================================
// Phase 3: Write output within the total wall budget
// ============================================================

const outputDeadline = startTime + 30_000;
for (const id of ids) {
  if (Date.now() > outputDeadline) break;
  const idx = ids.indexOf(id);
  const movesStr = results[idx].join(' ');
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), movesStr + '\n');
}

console.log('Solver completed in ' + (Date.now() - startTime) + 'ms');
console.log('Results: ' + JSON.stringify(results.map((r, i) => ({ id: ids[i], moves: r.length }))));
console.log('Nodes remaining: ' + nodesRemaining);