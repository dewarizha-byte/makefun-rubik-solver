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
// V11: Min2phase engine with 18-depth probe + 50K 17-depth bonus pass
// Skip 17-depth full probe to avoid 130s+ runtime on hard cubes
// First pass: d18 probe with 20M nodes
// Bonus pass: for cubes whose d18 solution length >= 17, run d17 probe with 50K nodes
// If valid result, use it. Otherwise keep d18 result.
// ============================================================

async function solveCubeWithMin2Phase(id: string, facelet: string): Promise<string[]> {
  if (min2phaseEngine !== null) {
    try {
      const Search = (min2phaseEngine.default || min2phaseEngine).Search;
      // First pass: 18-depth probe with 20M nodes
      const s1 = new Search().solution(facelet, 18, 20000000, 0, 0);
      
      // If valid solution string (not Error, not null), parse moves
      // Use trim().split(/\s+/) to handle double-spaced solutions from min2phase
      if (s1 !== null && !s1.startsWith('Error')) {
        const moves18 = s1.trim().split(/\s+/).filter(m => m.length > 0);
        if (moves18.length > 0 && moves18.length <= 20) {
          // Bonus pass: if d18 solution >= 17 moves, try 17-depth with 50K nodes
          if (moves18.length >= 17) {
            try {
              const s2 = new Search().solution(facelet, 17, 50000, 0, 0);
              if (s2 !== null && !s2.startsWith('Error')) {
                const moves17 = s2.trim().split(/\s+/).filter(m => m.length > 0);
                if (moves17.length > 0 && moves17.length <= 20) {
                  return moves17;
                }
              }
            } catch {
              // d17 probe failed, keep d18 result
            }
          }
          return moves18;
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