import { describe, it, expect } from 'vitest';
import {
  boxOf,
  CLUE_TARGETS,
  computeScore,
  countSolutions,
  createPuzzle,
  emptyBoard,
  generateSolvedBoard,
  HINT_PENALTY,
  hintFor,
  isSolved,
  solveBoard,
  symmetryIndex,
  toCoords,
  toIndex,
} from '@games/sudoku/sudokuLogic';

/**
 * Seeded PRNG (mulberry32). Unlike a cycling array, it provides the kind of
 * randomness the digger needs to explore enough pair orderings, while
 * staying fully deterministic for tests.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = (seed: number) => mulberry32(seed);

describe('sudokuLogic', () => {
  describe('board helpers', () => {
    it('toIndex / toCoords are inverse operations', () => {
      for (let i = 0; i < 81; i++) {
        const { row, col } = toCoords(i);
        expect(toIndex(row, col)).toBe(i);
      }
    });

    it('boxOf maps to the 3×3 box', () => {
      expect(boxOf(0, 0)).toBe(0);
      expect(boxOf(2, 8)).toBe(2);
      expect(boxOf(3, 2)).toBe(3);
      expect(boxOf(8, 8)).toBe(8);
    });

    it('symmetryIndex pairs cells across the center', () => {
      expect(symmetryIndex(0)).toBe(80);
      expect(symmetryIndex(80)).toBe(0);
      expect(symmetryIndex(40)).toBe(40); // center
    });

    it('emptyBoard is 9×9 of zeros', () => {
      const b = emptyBoard();
      expect(b.length).toBe(9);
      expect(b[0].length).toBe(9);
      expect(b.flat().every((v) => v === 0)).toBe(true);
    });
  });

  describe('generateSolvedBoard', () => {
    it('produces a complete, valid solution', () => {
      const solved = generateSolvedBoard(rng(3));
      expect(solved.length).toBe(9);
      for (let i = 0; i < 9; i++) {
        const row = new Set(solved[i]);
        const col = new Set(solved.map((r) => r[i]));
        const box = new Set(
          [0, 1, 2]
            .map((dr) =>
              [0, 1, 2].map((dc) => solved[Math.floor(i / 3) * 3 + dr][(i % 3) * 3 + dc]),
            )
            .flat(),
        );
        expect(row.size).toBe(9);
        expect(col.size).toBe(9);
        expect(box.size).toBe(9);
      }
      expect(isSolved(solved)).toBe(true);
    });
  });

  describe('countSolutions', () => {
    it('an empty board has many solutions (hits the cap)', () => {
      expect(countSolutions(emptyBoard(), 2, rng(7))).toBe(2);
    });

    it('returns 0 for an inconsistent board', () => {
      // Two 5s stacked in column 0 → a real conflict.
      const bad = generateSolvedBoard(rng(7)).map((r) => [...r]);
      bad[0][0] = 5;
      bad[1][0] = 5;
      expect(countSolutions(bad, 2, rng(7))).toBe(0);
    });

    it('a createPuzzle result has exactly one solution', () => {
      const puzzle = createPuzzle('medium', rng(7));
      expect(countSolutions(puzzle, 2, rng(7))).toBe(1);
    });
  });

  describe('createPuzzle', () => {
    it('respects the clue budget per difficulty', () => {
      for (const difficulty of ['easy', 'medium', 'hard'] as const) {
        const puzzle = createPuzzle(difficulty, rng(7));
        const clues = puzzle.flat().filter((v) => v !== 0).length;
        expect(clues).toBeLessThanOrEqual(CLUE_TARGETS[difficulty]);
        expect(clues).toBeGreaterThan(0);
      }
    });

    it('removes cells in 180°-symmetric pairs', () => {
      const puzzle = createPuzzle('easy', rng(7));
      for (let i = 0; i < 80; i++) {
        const a = puzzle[toCoords(i).row][toCoords(i).col];
        const { row, col } = toCoords(symmetryIndex(i));
        expect(a === 0).toBe(puzzle[row][col] === 0);
      }
    });

    it('hard target is below the easy target', () => {
      expect(CLUE_TARGETS.hard).toBeLessThan(CLUE_TARGETS.easy);
    });
  });

  describe('hints', () => {
    it('hintFor returns a value consistent with the solution', () => {
      const puzzle = createPuzzle('easy', rng(7));
      const h = hintFor(puzzle, rng(7));
      expect(h).not.toBeNull();
      // Filling that hint into its cell must leave the puzzle solvable.
      const filled = puzzle.map((r) => [...r]);
      const { row, col } = toCoords(h!.index);
      filled[row][col] = h!.value;
      expect(solveBoard(filled, rng(7))).not.toBeNull();
    });

    it('hintFor returns null on a solved board', () => {
      const solved = generateSolvedBoard(rng(7));
      expect(hintFor(solved, rng(7))).toBeNull();
    });
  });

  describe('computeScore', () => {
    it('subtracts time and hints, floored at 0', () => {
      expect(computeScore('easy', 0, 0)).toBe(1000);
      expect(computeScore('medium', 60, 1)).toBe(1500 - 60 - HINT_PENALTY);
      expect(computeScore('hard', 10000, 3)).toBe(0);
    });
  });
});
