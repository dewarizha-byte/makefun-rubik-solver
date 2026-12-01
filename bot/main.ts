import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const WALL_BUDGET_MS = 60_000;
const HARD_WALL_MS = 50_000;  // Stop probing at 50s, have 10s for output
const NODE_CAP_FIRST_PASS = 1_500_000;  // ~2-3s per cube
const NODE_CAP_SECOND_PASS = 3_000_000; // Second pass for remaining cubes

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, [movesArray, sourceString]
// sourceString: '20' = solved with maxLength 20, '19' = solved with maxLength 19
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

// Phase 2: Retry with maxLength:19 using nodes cap while under 50s wall
// Loop round-robin; a second pass with higher cap for cubes still at 20
let phase2End = startTime + HARD_WALL_MS;
let changed = true;
let pass = 1;

while (changed && Date.now() - startTime < HARD_WALL_MS) {
  changed = false;
  const nodeCap = pass === 1 ? NODE_CAP_FIRST_PASS : NODE_CAP_SECOND_PASS;

  for (let i = 0; i < ids.length; i++) {
    if (Date.now() - startTime > phase2End) break;

    // Only retry cubes still on 20 moves
    if (results[i][1] !== '20') continue;

    const id = ids[i];
    const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

    const { moves: moves19 } = solve(cube, { maxLength: 19, first: true, nodes: nodeCap });

    if (moves19 !== null) {
      results[i] = [moves19.map(m => moveName(m)), '19'];
      changed = true;
      console.log(`Cube ${id}: 19-move solution found (nodes cap ${nodeCap})`);
    }
  }
  pass++;
}

// Phase 3: Fall back to maxLength:22 for any cubes still unsolved (should not happen)
// Only while under the 50s hard wall
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > HARD_WALL_MS) break;

  if (results[i][1] === '22') {
    const id = ids[i];
    const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());
    const { moves } = solve(cube, { maxLength: 22, first: true });
    results[i] = [moves.map(m => moveName(m)), '22'];
  }
}

// Write output within the 60s wall budget
const outputDeadline = startTime + WALL_BUDGET_MS;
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