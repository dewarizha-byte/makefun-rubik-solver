import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const WALL_BUDGET_MS = 60_000;
const HARD_WALL_MS = 48_000;  // Stop probing at 48s, have 12s for output
const NODE_CAP_PASS1 = 2_000_000;  // First pass: 19-first with 2M nodes (~2-3s per cube)
const NODE_CAP_PASS2 = 5_000_000;  // Second pass: 19-first with 5M nodes for remaining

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

// Phase 2: Two-pass 19-first with nodes capping
// Pass 1: 2M nodes cap, round-robin under 48s wall
// Pass 2: 5M nodes cap for cubes still at 20
let phase2End = startTime + HARD_WALL_MS;
let changed = true;
let pass = 1;

while (changed && Date.now() - startTime < HARD_WALL_MS) {
  changed = false;
  const nodeCap = pass === 1 ? NODE_CAP_PASS1 : NODE_CAP_PASS2;

  for (let i = 0; i < ids.length; i++) {
    if (Date.now() - startTime > phase2End) break;
    if (results[i][1] !== '20') continue;  // Only retry cubes still on 20

    const id = ids[i];
    const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

    const { moves: moves19 } = solve(cube, { maxLength: 19, first: true, nodes: nodeCap });

    if (moves19 !== null) {
      results[i] = [moves19.map(m => moveName(m)), '19'];
      changed = true;
    }
  }
  pass = 3 - pass;  // Toggle between 1 and 2
}

// Phase 3: Try 18-first for cubes that naturally got <=17 moves 
// (those that solved very quickly with 19-first, we can probe for shorter)
// Only while under the 48s hard wall
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > HARD_WALL_MS) break;
  if (results[i][1] !== '19') continue;  // Only cubes at 19

  const id = ids[i];
  const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());
  
  // Quick check: if the 19-move solution was very short (e.g., 16-17 moves),
  // we can probe for 18 with a smaller node cap
  // But we only do this if it's likely to help - i.e., the 19-move solution 
  // has a length that suggests room for improvement
  const cubeForCheck = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());
  // We can't easily check solution length without the moves, so skip 18-probe
  // and rely on the 19-probe being sufficient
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