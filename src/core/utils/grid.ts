/*
 * Pure grid/collision helpers shared by games that operate on a 2D grid
 * (Snake, Tetris, Sudoku). No React, no DOM — fully unit-testable.
 */

import type { Coords, Direction } from '../types';

/**
 * Build a 2D numeric matrix where every cell holds a unique sequential id
 * starting at 1 (row-major). Useful when you need stable cell keys
 * (e.g. "which cell does this snake body segment occupy").
 */
export function createGrid(rows: number, cols: number): number[][] {
  let counter = 1;
  const grid: number[][] = [];
  for (let row = 0; row < rows; row++) {
    const currentRow: number[] = [];
    for (let col = 0; col < cols; col++) {
      currentRow.push(counter++);
    }
    grid.push(currentRow);
  }
  return grid;
}

/**
 * Compute the coordinate adjacent to `coords` in a given direction.
 * Does NOT clamp — use `isOutOfBounds` to validate the result.
 */
export function coordsInDirection(coords: Coords, direction: Direction): Coords {
  switch (direction) {
    case 'UP':
      return { row: coords.row - 1, col: coords.col };
    case 'RIGHT':
      return { row: coords.row, col: coords.col + 1 };
    case 'DOWN':
      return { row: coords.row + 1, col: coords.col };
    case 'LEFT':
      return { row: coords.row, col: coords.col - 1 };
  }
}

/**
 * The opposite of a direction — used to prevent a snake from reversing
 * into its own neck.
 */
export function oppositeDirection(direction: Direction): Direction {
  switch (direction) {
    case 'UP':
      return 'DOWN';
    case 'DOWN':
      return 'UP';
    case 'LEFT':
      return 'RIGHT';
    case 'RIGHT':
      return 'LEFT';
  }
}

/**
 * Whether `coords` lies outside the given grid.
 */
export function isOutOfBounds(coords: Coords, rows: number, cols: number): boolean {
  if (coords.row < 0 || coords.col < 0) return true;
  if (coords.row >= rows || coords.col >= cols) return true;
  return false;
}

/**
 * Flatten a 2D grid index pair into a 1D index and back.
 */
export function toIndex(row: number, col: number, cols: number): number {
  return row * cols + col;
}

export function toCoords(index: number, cols: number): Coords {
  return { row: Math.floor(index / cols), col: index % cols };
}

/**
 * Pick a random integer in [min, max] (both inclusive).
 */
export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Pick a random value from an array.
 */
export function randomFrom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Fisher-Yates shuffle (returns a new array, does not mutate).
 */
export function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
