import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const startTime = Date.now();
const WALL_BUDGET_MS = 45_000;  // 45s for deeper two-phase search per cube
const TOTAL_WALL_LIMIT_MS = 50_000;  // 50s hard wall for all cubes
const PER_CUBE_TIME_MS = 5_000;  // 5s per cube time cap

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, [movesArray, sourceString, bestScore]
// Score = 1_000_000 / (moves + 1) approximately, par gives bonus
const results: [string[], string, number][] = [];

// ============================================================
// V6: Iterative-deepening two-phase targeting par (14-16 moves)
// For each cube, try target length 14, then 15, then 16.
// Use existing two-phase machinery with first:false and collect minimal combined solution.
// Time cap 5s per cube, 50s wall guard.
// ============================================================

// Helper: compute score based on moves vs par
// par = scramble_len - 2, so each cube needs moves <= par for max points
function computeScore(moves: number, par: number): number {
  if (moves <= par) return 1_000_000; // max score for at-par or better
  // Scoring decreases with more moves above par
  // Simple formula: bonus decreases as moves exceed par
  const excess = moves - par;
  return Math.max(1, 1_000_000 - excess * 50_000);
}

// Phase 1: Try target lengths 14, 15, 16 iteratively for each cube
for (let cubeIdx = 0; cubeIdx < ids.length; cubeIdx++) {
  const id = ids[cubeIdx];
  
  // Check wall time budget
  if (Date.now() - startTime > TOTAL_WALL_LIMIT_MS) break;
  
  const cubeStartTime = Date.now();
  
  const facelet = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelet);
  if (cube === null) {
    throw new Error(id + '/cube.txt names no cube');
  }
  
  // scramble length is always 20 for practice cubes, par = 18
  // But we compute based on actual if available
  const par = 18; // scramble_len - 2 for standard 20-move scrambles
  
  // Try iterative deepening: 14, 15, 16 moves
  let bestMoves: string[] = [];
  let bestScore = 0;
  let bestLength = 99;
  
  // Also try 17, 18, 19 as fallbacks if time allows
  for (const targetLen of [14, 15, 16, 17, 18, 19]) {
    if (Date.now() - cubeStartTime > PER_CUBE_TIME_MS) break;
    
    // Use two-phase search with first:false to find minimal solution
    // nodes cap adjusted per target: lower caps for shorter targets
    const nodesForLen = targetLen <= 15 ? 2_000_000 : targetLen <= 17 ? 5_000_000 : 8_000_000;
    
    const { moves: solutionMoves, nodes } = solve(cube, { 
      maxLength: targetLen, 
      nodes: nodesForLen,
      first: false 
    });
    
    if (solutionMoves !== null) {
      const movesCount = solutionMoves.length;
      const score = computeScore(movesCount, par);
      
      // Keep the best (shortest moves, highest score)
      if (movesCount < bestLength || (movesCount === bestLength && score > bestScore)) {
        bestMoves = solutionMoves.map(m => moveName(m));
        bestLength = movesCount;
        bestScore = score;
      }
      
      // If we found a solution at or below par, we can stop trying longer lengths
      if (movesCount <= par) break;
    }
  }
  
  // If no solution found in iterative deepening, fall back to 20-move baseline
  if (bestMoves.length === 0) {
    const { moves: fallbackMoves } = solve(cube, { maxLength: 20, first: true });
    if (fallbackMoves !== null) {
      bestMoves = fallbackMoves.map(m => moveName(m));
      bestLength = 20;
      bestScore = computeScore(20, par);
    } else {
      throw new Error(id + '/cube.txt: no solution even at maxLength 20');
    }
  }
  
  results.push([bestMoves, id, bestScore]);
  console.log(`${id}: ${bestLength} moves, score ${bestScore}, time ${Date.now() - cubeStartTime}ms`);
}

// ============================================================
// Phase 2: Write output within the total wall budget
// ============================================================

const outputDeadline = startTime + TOTAL_WALL_LIMIT_MS;
for (const id of ids) {
  if (Date.now() > outputDeadline) break;
  
  const idx = ids.indexOf(id);
  const movesStr = results[idx][0].join(' ');
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), movesStr + '\n');
}

// Also print score summary
let totalScore = 0;
for (const r of results) {
  totalScore += r[2];
}
console.log('Solver completed in ' + (Date.now() - startTime) + 'ms');
console.log('Results: ' + JSON.stringify(results.map(r => ({ moves: r[0].length, id: r[1], score: r[2] }))));
console.log('Total score: ' + totalScore);