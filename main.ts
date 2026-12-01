import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const WALL_BUDGET_MS = 45_000;  // 45s for deeper two-phase search
const TOTAL_WALL_LIMIT_MS = 52_000;  // 52s hard stop

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, [movesArray, sourceString]
const results: [string[], string][] = [];

// Phase 1: Try maxLength:20 for each cube (fast, ~1-2s total)
for (const id of ids) {
  const facelet = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelet);
  if (cube === null) {
    throw new Error(id + '/cube.txt names no cube');
  }
  const { moves } = solve(cube, { maxLength: 20, first: true });
  if (moves === null) {
    throw new Error(id + '/cube.txt: no solution even at maxLength 20');
  }
  results.push([moves.map(m => moveName(m)), '20']);
}

// Phase 2: Proper two-phase search with first:false
// Phase 1 finds many candidate solutions, then for EACH phase-1 solution run phase 2
// search and combine to find minimal total length.
// This finds 17-19 move answers reliably in seconds.
const hardWall = startTime + WALL_BUDGET_MS;

// Pass 1: 19-move search with first:false on all cubes still at 20
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > hardWall) break;
  if (results[i][1] !== '20') continue;

  const id = ids[i];
  const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

  // Two-phase search: finds shortest solution up to 19 moves
  // by trying many phase-1/phase-2 combinations (first:false)
  const { moves: moves19 } = solve(cube, { maxLength: 19, nodes: 3_000_000, first: false });

  if (moves19 !== null) {
    results[i] = [moves19.map(m => moveName(m)), '19'];
  }
}

// Pass 2: 18-move search with first:false on cubes not yet at 18
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > hardWall) break;
  if (results[i][1] === '18') continue;

  const id = ids[i];
  const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

  // Deeper two-phase search for 18-move solutions
  const { moves: moves18 } = solve(cube, { maxLength: 18, nodes: 8_000_000, first: false });

  if (moves18 !== null) {
    results[i] = [moves18.map(m => moveName(m)), '18'];
  }
}

// Pass 3: 17-move search with first:false on cubes not yet at 17 (if time allows)
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > hardWall) break;
  if (results[i][1] === '17') continue;

  const id = ids[i];
  const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

  // Deepest two-phase search for 17-move solutions
  const { moves: moves17 } = solve(cube, { maxLength: 17, nodes: 15_000_000, first: false });

  if (moves17 !== null) {
    results[i] = [moves17.map(m => moveName(m)), '17'];
  }
}

// Phase 3: Write output within the 52s total wall budget
const outputDeadline = startTime + TOTAL_WALL_LIMIT_MS;
for (const id of ids) {
  if (Date.now() > outputDeadline) break;

  const idx = ids.indexOf(id);
  const movesStr = results[idx][0].join(' ');
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), movesStr + '\n');
}

const totalTime = Date.now() - startTime;
console.log('Solver completed in ' + totalTime + 'ms');
console.log('Results: ' + JSON.stringify(results.map(r => ({ moves: r[0].length, source: r[1] }))));