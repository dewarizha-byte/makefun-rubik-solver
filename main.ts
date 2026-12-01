import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const WALL_BUDGET_MS = 50_000;  // 50s hard stop for ALL probing, 10s margin for output = 60s total
const TOTAL_WALL_LIMIT_MS = 60_000;
const NODE_CAP_19 = 3_000_000;    // 19-first: ~3-5s per cube
const NODE_CAP_18 = 20_000_000;  // 18-first: ~10-15s per cube (high cap for full pass)

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, [movesArray, sourceString]
// sourceString: '20' = maxLength 20, '19' = maxLength 19, '18' = maxLength 18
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

// Phase 2: Two-pass 19-first on cubes still at 20 moves
// Pass 1: 3M nodes cap, round-robin under 50s wall
// Pass 2: 3M nodes cap for remaining cubes still at 20
const hardWall = startTime + WALL_BUDGET_MS;
let probePass = 0;

while (Date.now() - startTime < WALL_BUDGET_MS && probePass < 2) {
  probePass++;
  const nodeCap = probePass === 1 ? NODE_CAP_19 : NODE_CAP_19;

  for (let i = 0; i < ids.length; i++) {
    if (Date.now() - startTime > hardWall) break;
    if (results[i][1] !== '20') continue;  // Only cubes still at 20 moves

    const id = ids[i];
    const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

    const { moves: moves19 } = solve(cube, { maxLength: 19, first: true, nodes: nodeCap });

    if (moves19 !== null) {
      results[i] = [moves19.map(m => moveName(m)), '19'];
    }
  }
}

// Phase 3: 18-first probe on EVERY cube with high node cap
// This is the key v4 addition: try 18-first on ALL cubes regardless of current answer
// Only while under the 50s hard wall
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > hardWall) break;

  const id = ids[i];
  const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

  const { moves: moves18 } = solve(cube, { maxLength: 18, first: true, nodes: NODE_CAP_18 });

  if (moves18 !== null && results[i][1] !== '18') {
    // 18-move solution found and cube wasn't already on 18
    // But only keep it if it's actually better than current
    // 18 moves typically scores higher than 19 or 20
    results[i] = [moves18.map(m => moveName(m)), '18'];
    // console.log(`Cube ${id}: 18-move solution found (nodes cap ${NODE_CAP_18})`);
  }
}

// Phase 4: Write output within the 60s total wall budget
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