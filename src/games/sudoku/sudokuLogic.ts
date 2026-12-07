/*
 * Sudoku — pure game logic. No React, no DOM.
 *
 *  - Grid generation: backtracking solver with MRV (minimum-remaining-values)
 *    heuristic; a full solution is generated, then cells are removed in
 *    180°-symmetric pairs while the puzzle keeps a UNIQUE solution.
 *  - Validation: row / column / 3×3 box conflicts.
 *  - Hints: solve the current board and read the value of an empty cell.
 *
 * All entry points accept an injectable RNG so tests are deterministic.
 */

export type Difficulty = 'easy' | 'medium' | 'hard';

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/** Target clue counts per difficulty (fewer clues = harder). */
export const CLUE_TARGETS: Record<Difficulty, number> = {
  easy: 35,
  medium: 30,
  hard: 25,
};

/** Base points for finishing a puzzle (time and hints subtract from this). */
export const BASE_SCORE: Record<Difficulty, number> = {
  easy: 1000,
  medium: 1500,
  hard: 2000,
};

export const HINT_PENALTY = 150;

/** 9×9 board; 0 = empty, 1–9 = value. */
export type SudokuBoard = number[][];

const SIZE = 9;

// ---- Board helpers ----

export function emptyBoard(): SudokuBoard {
  return Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
}

export function cloneBoard(board: SudokuBoard): SudokuBoard {
  return board.map((row) => [...row]);
}

export function toIndex(row: number, col: number): number {
  return row * SIZE + col;
}

export function toCoords(index: number): { row: number; col: number } {
  return { row: Math.floor(index / SIZE), col: index % SIZE };
}

/** The 3×3 box (0–8) containing the cell. */
export function boxOf(row: number, col: number): number {
  return Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

/** 180°-rotation partner of a flat index (used for symmetric digging). */
export function symmetryIndex(index: number): number {
  return SIZE * SIZE - 1 - index;
}

export function countClues(board: SudokuBoard): number {
  let n = 0;
  for (const row of board) for (const v of row) if (v !== 0) n += 1;
  return n;
}

// ---- Validation ----

/** True when the cell's value conflicts with a peer in row/col/box. */
export function inConflict(board: SudokuBoard, row: number, col: number): boolean {
  const v = board[row][col];
  if (v === 0) return false;

  for (let i = 0; i < SIZE; i++) {
    if (i !== col && board[row][i] === v) return true;
    if (i !== row && board[i][col] === v) return true;
  }

  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) {
      if ((r === row && c === col) || board[r][c] !== v) continue;
      return true;
    }
  }
  return false;
}

/** Indices of all cells currently in conflict (symmetric: both duplicates flagged). */
export function conflictIndices(board: SudokuBoard): Set<number> {
  const out = new Set<number>();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (inConflict(board, r, c)) out.add(toIndex(r, c));
    }
  }
  return out;
}

/** Are the given values mutually consistent? (no duplicates in any unit) */
export function hasConflict(board: SudokuBoard): boolean {
  return conflictIndices(board).size > 0;
}

/** Board is full and conflict-free (therefore a valid solution). */
export function isSolved(board: SudokuBoard): boolean {
  for (const row of board) for (const v of row) if (v === 0) return false;
  return conflictIndices(board).size === 0;
}

// ---- Solver (backtracking + MRV) ----

interface MvvCell {
  row: number;
  col: number;
  candidates: number[];
}

/** Candidate values for an empty cell (conflicts against filled cells only). */
function candidatesFor(board: SudokuBoard, row: number, col: number): number[] {
  const used = new Set<number>();
  for (let i = 0; i < SIZE; i++) {
    used.add(board[row][i]);
    used.add(board[i][col]);
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) used.add(board[r][c]);
  }
  const out: number[] = [];
  for (let v = 1; v <= SIZE; v++) if (!used.has(v)) out.push(v);
  return out;
}

/**
 * The empty cell with the fewest candidates (MRV). Returns a cell with an
 * empty candidate list when a dead end is reached, and `null` when the
 * board is complete.
 */
function findMRVCell(board: SudokuBoard): MvvCell | null {
  let best: MvvCell | null = null;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== 0) continue;
      const candidates = candidatesFor(board, r, c);
      if (candidates.length === 0) return { row: r, col: c, candidates };
      if (!best || candidates.length < best.candidates.length) {
        best = { row: r, col: c, candidates };
        if (best.candidates.length === 1) return best;
      }
    }
  }
  return best;
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Fill a board in place (backtracking). Returns false when no solution
 * exists from the current state. `rng` randomises candidate order.
 */
function backtrack(board: SudokuBoard, rng: () => number): boolean {
  const cell = findMRVCell(board);
  if (!cell) return true; // complete

  const values = rng ? shuffleInPlace([...cell.candidates], rng) : cell.candidates;
  for (const v of values) {
    board[cell.row][cell.col] = v;
    if (backtrack(board, rng)) return true;
    board[cell.row][cell.col] = 0;
  }
  return false;
}

/**
 * Solve a board (giving a conflict-free result when one exists).
 * Returns null when the givens are inconsistent or unsolvable.
 */
export function solveBoard(
  board: SudokuBoard,
  rng: () => number = Math.random,
): SudokuBoard | null {
  if (hasConflict(board)) return null;
  const out = cloneBoard(board);
  return backtrack(out, rng) ? out : null;
}

/** Count solutions, stopping at `limit`. 0 = unsolvable. */
export function countSolutions(
  board: SudokuBoard,
  limit = 2,
  rng: () => number = Math.random,
): number {
  if (hasConflict(board)) return 0;
  let count = 0;
  const b = cloneBoard(board);

  const search = (): boolean => {
    const cell = findMRVCell(b);
    if (!cell) {
      count += 1;
      return count >= limit;
    }
    const values = rng ? shuffleInPlace([...cell.candidates], rng) : cell.candidates;
    for (const v of values) {
      b[cell.row][cell.col] = v;
      if (search()) return true;
      b[cell.row][cell.col] = 0;
      if (count >= limit) return true;
    }
    return false;
  };

  search();
  return count;
}

// ---- Puzzle generation ----

/** Generate a fully-solved, valid board (random permutation of the solution space). */
export function generateSolvedBoard(rng: () => number = Math.random): SudokuBoard {
  const solved = solveBoard(emptyBoard(), rng);
  if (!solved) throw new Error('Sudoku: failed to generate a base board');
  return solved;
}

/**
 * Dig `puzzle` toward `target` clues using `candidates` (arrays of indices
 * to blank together), one pass at a time. A removal is kept only when it
 * preserves the UNIQUE solution; passes stop at the target or when a whole
 * pass removes nothing (uniqueness blocks further digging).
 */
function dig(
  puzzle: SudokuBoard,
  candidates: number[][],
  rng: () => number,
  target: number,
): boolean {
  const countClues = (): number => {
    let n = 0;
    for (const row of puzzle) for (const v of row) if (v !== 0) n += 1;
    return n;
  };

  let clues = countClues();
  while (clues > target) {
    shuffleInPlace(candidates, rng);
    let removed = 0;
    for (const candidate of candidates) {
      if (clues <= target) break;
      const test = cloneBoard(puzzle);
      for (const idx of candidate) {
        const { row, col } = toCoords(idx);
        test[row][col] = 0;
      }
      if (countSolutions(test, 2, rng) === 1) {
        for (const idx of candidate) {
          const { row, col } = toCoords(idx);
          puzzle[row][col] = 0;
        }
        clues -= candidate.length;
        removed += 1;
      }
    }
    if (removed === 0) break; // uniqueness blocks further digging
  }
  return countClues() <= target;
}

/**
 * Create a puzzle with a UNIQUE solution and at most `CLUE_TARGETS[difficulty]`
 * clues.
 *
 * Strategy (unique-solution guaranteed, symmetric aesthetics when possible):
 *  1. Blank cells in 180°-symmetric pairs (better aesthetics, faster dig).
 *  2. If the target is still out of reach (symmetry limits how far some
 *     boards can dig), finish by blanking single cells — every removal is
 *     still verified to keep the solution unique, so the puzzle always has
 *     exactly one solution and at most the target clue count.
 */
export function createPuzzle(difficulty: Difficulty, rng: () => number = Math.random): SudokuBoard {
  const full = generateSolvedBoard(rng);
  const puzzle = cloneBoard(full);
  const target = CLUE_TARGETS[difficulty];

  // Phase 1: 180°-symmetric pairs.
  const pairs: number[][] = [];
  const seen = new Set<number>();
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (seen.has(i)) continue;
    const j = symmetryIndex(i);
    pairs.push(j === i ? [i] : [i, j]);
    seen.add(i);
    seen.add(j);
  }
  const reached = dig(puzzle, pairs, rng, target);

  // Phase 2 (fallback): individual cells, still preserving uniqueness.
  if (!reached) {
    const singles: number[][] = [];
    for (let i = 0; i < SIZE * SIZE; i++) {
      const { row, col } = toCoords(i);
      if (puzzle[row][col] !== 0) singles.push([i]);
    }
    dig(puzzle, singles, rng, target);
  }

  return puzzle;
}

// ---- Hints & scoring ----

/**
 * Pick a random empty cell and return its value in the (unique) solution.
 * Returns null when the board is complete or unsolvable.
 */
export function hintFor(
  board: SudokuBoard,
  rng: () => number = Math.random,
): { index: number; value: number } | null {
  const empties: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (board[Math.floor(i / SIZE)][i % SIZE] === 0) empties.push(i);
  }
  if (empties.length === 0) return null;

  const solution = solveBoard(board, rng);
  if (!solution) return null;

  const idx = empties[Math.floor(rng() * empties.length)];
  const { row, col } = toCoords(idx);
  return { index: idx, value: solution[row][col] };
}

/**
 * Score for finishing a puzzle:
 * `base - seconds - hintsUsed × HINT_PENALTY` (floored at 0).
 */
export function computeScore(difficulty: Difficulty, seconds: number, hintsUsed: number): number {
  return Math.max(0, BASE_SCORE[difficulty] - seconds - hintsUsed * HINT_PENALTY);
}
