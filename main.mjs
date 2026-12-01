#!/usr/bin/env node
const { mkdirSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
let { Cube, moveName } = require('./cube.mjs');
let { initTables, solve } = require('./twophase.mjs');

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const WALL_BUDGET_MS = 60_000;
const HARD_WALL_MS = 45_000;

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, [movesArray | null, sourceString]
const results = [];

// Phase 1: Try maxLength:20 for each cube (fast, ~1-2s total)
for (const id of ids) {
  const facelet = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelet);
  if (cube === null) {
    throw new Error(id + '/cube.txt names no cube');
  }
  const { moves } = solve(cube, { maxLength: 20, first: true });
  if (moves === null) {
    results.push([null, '20']);
  } else {
    results.push([moves.map(m => moveName(m)), '20']);
  }
}

// Phase 2: Retry with maxLength:19 using remaining time budget
// Hard wall: stop when Date.now() - startTime > 45s
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > HARD_WALL_MS) break;

  const id = ids[i];
  const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());

  const solveStart = Date.now();
  const { moves: moves19 } = solve(cube, { maxLength: 19, first: true });
  const solveElapsed = Date.now() - solveStart;

  if (moves19 !== null && Date.now() - startTime <= HARD_WALL_MS) {
    results[i] = [moves19.map(m => moveName(m)), '19'];
  }
}

// Phase 3: Fall back to maxLength:22 for any cubes still unsolved
for (let i = 0; i < ids.length; i++) {
  if (Date.now() - startTime > HARD_WALL_MS) break;

  if (results[i][0] === null) {
    const id = ids[i];
    const cube = Cube.fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim());
    const { moves } = solve(cube, { maxLength: 22, first: true });
    results[i] = [
      moves ? moves.map(m => moveName(m)) : [],
      '22',
    ];
  }
}

// Write output within the 60s wall budget
const outputDeadline = startTime + WALL_BUDGET_MS;
for (const id of ids) {
  if (Date.now() > outputDeadline) break;

  const idx = ids.indexOf(id);
  const movesStr = results[idx][0]?.join(' ') || '';
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), movesStr + '\n');
}

console.log('Solver completed in ' + (Date.now() - startTime) + 'ms');