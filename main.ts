import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

// Min2phase engine (GPL-3.0, Chen Shuang cs0x7f)
let min2phaseEngine: any = null;
try {
  const m2pModule = await import('./vendor/min2phase.js');
  min2phaseEngine = m2pModule.default || m2pModule;
  min2phaseEngine.initFull();
} catch {
  min2phaseEngine = null;
}

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Read cube IDs (sorted deterministically)
const ids = readdirSync(INPUT_DIR).sort();

// Results: for each cube, moves array
const results: string[][] = new Array(ids.length);

// ============================================================
// V10: Min2phase engine with 18-depth probe only
// Skip 17-depth to avoid 130s+ runtime on hard cubes
// If s1 is valid (not Error, not null), parse moves and use it.
// If s1 is Error/null, fallback to twophase 20-first.
// ============================================================

async function solveCubeWithMin2Phase(id: string, facelet: string): Promise<string[]> {
  if (min2phaseEngine !== null) {
    try {
      const Search = (min2phaseEngine.default || min2phaseEngine).Search;
      // 18-depth probe only (no 17-depth to avoid 130s+ runtime)
      const s = new Search().solution(facelet, 18, 20000000, 0, 0);
      
      // If valid solution string (not Error, not null), parse moves
      // Use trim().split(/\s+/) to handle double-spaced solutions from min2phase
      if (s !== null && !s.startsWith('Error')) {
        const moves = s.trim().split(/\s+/).filter(m => m.length > 0);
        if (moves.length > 0 && moves.length <= 20) {
          return moves;
        }
      }
      // If Error or invalid, fall through to twophase 20-first
    } catch (e) {
      // min2phase failed, fall through to twophase
    }
  }
  
  // Fallback to twophase 20-first
  const cube = Cube.fromFacelets(facelet);
  if (cube === null) {
    throw new Error(id + '/cube.txt names no cube');
  }
  const { moves } = solve(cube, { maxLength: 20, first: true });
  if (moves !== null) {
    return moves.map(m => moveName(m));
  }
  // Last resort: 22
  const { moves: m22 } = solve(cube, { maxLength: 22, first: true });
  return m22 !== null ? m22.map(m => moveName(m)) : [];
}

// Phase 1: Safe 20-first baseline for every cube (fast).
for (let i = 0; i < ids.length; i++) {
  const id = ids[i];
  const facelet = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const moves = await solveCubeWithMin2Phase(id, facelet);
  results[i] = moves;
  console.log(`${id}: ${results[i].length} moves`);
}

// Phase 2: Write output within the total wall budget
const TOTAL_WALL_LIMIT_MS = 52_000;
const startTime = Date.now();

const outputDeadline = startTime + TOTAL_WALL_LIMIT_MS;
for (const id of ids) {
  if (Date.now() > outputDeadline) break;
  const idx = ids.indexOf(id);
  const movesStr = results[idx].join(' ');
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), movesStr + '\n');
}

console.log('Solver completed in ' + (Date.now() - startTime) + 'ms');
console.log('Results: ' + JSON.stringify(results.map((r, i) => ({ id: ids[i], moves: r.length }))));