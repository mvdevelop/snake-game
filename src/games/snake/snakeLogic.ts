/*
 * Snake — pure game logic. No React, no DOM, no side effects.
 * Every function is deterministic (an optional RNG can be injected for
 * tests) so the whole game is unit-testable in isolation.
 */

import type { Coords, Direction } from '@core/types';
import {
  coordsInDirection,
  oppositeDirection,
  randomInt,
  toIndex,
} from '@core/utils/grid';

/** Default board size (configurable per match). */
export const SNAKE_SIZE = 20;

/** Base tick interval in ms (one grid cell per tick). */
export const BASE_INTERVAL_MS = 150;

/**
 * Speed-up cadence: every N points the snake moves faster.
 * `intervalForScore` clamps to `MIN_INTERVAL_MS`.
 */
export const SPEEDUP_EVERY = 5;
export const SPEEDUP_STEP_MS = 4;
export const MIN_INTERVAL_MS = 80;

export type SnakeStatus = 'idle' | 'playing' | 'gameover';

/** A snake segment (head first). */
export type SnakeBody = readonly Coords[];

export interface SnakeState {
  /** Board dimension (square). */
  size: number;
  /** Body segments, head first. */
  snake: SnakeBody;
  direction: Direction;
  food: Coords;
  score: number;
  status: SnakeStatus;
}

/** What happened in a {@link step} call — lets the renderer react. */
export interface StepResult {
  state: SnakeState;
  ateFood: boolean;
}

/**
 * Interval (ms) for the current score — the snake speeds up every
 * `SPEEDUP_EVERY` points until `MIN_INTERVAL_MS`.
 */
export function intervalForScore(score: number): number {
  const steps = Math.floor(score / SPEEDUP_EVERY);
  return Math.max(MIN_INTERVAL_MS, BASE_INTERVAL_MS - steps * SPEEDUP_STEP_MS);
}

/**
 * Create the initial state: a 3-segment snake near the middle of the
 * board, moving RIGHT, with food spawned away from the body.
 */
export function createInitialState(size: number = SNAKE_SIZE, rng: () => number = Math.random): SnakeState {
  const startRow = Math.round(size / 2);
  const startCol = Math.round(size / 3);

  const snake: Coords[] = [
    { row: startRow, col: startCol }, // head
    { row: startRow, col: startCol - 1 },
    { row: startRow, col: startCol - 2 },
  ];

  const state: SnakeState = {
    size,
    snake,
    direction: 'RIGHT',
    food: { row: 0, col: 0 },
    score: 0,
    status: 'idle',
  };

  state.food = spawnFood(state, rng);
  return state;
}

/**
 * Pick a random empty cell for the food (never on the snake body).
 * If the board is full (snake won the game) returns the head.
 */
export function spawnFood(state: SnakeState, rng: () => number = Math.random): Coords {
  const { size, snake } = state;
  const occupied = new Set(snake.map((c) => toIndex(c.row, c.col, size)));

  // Collect empty cells (deterministic given the state).
  const free: Coords[] = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!occupied.has(toIndex(row, col, size))) free.push({ row, col });
    }
  }

  if (free.length === 0) {
    return snake[0]; // board full — nothing to eat
  }

  const pick = Math.floor(rng() * free.length);
  return free[pick];
}

/**
 * Advance the game by one tick.
 *
 * - `inputDirection` (optional) is applied when it is a legal turn
 *   (i.e. not the 180° reversal of the current heading).
 * - Collision with a wall or the body ends the game.
 * - Eating food grows the snake and spawns new food.
 */
export function step(state: SnakeState, inputDirection?: Direction, rng: () => number = Math.random): StepResult {
  if (state.status === 'gameover') {
    return { state, ateFood: false };
  }

  let direction = state.direction;
  if (inputDirection && inputDirection !== oppositeDirection(direction)) {
    direction = inputDirection;
  }

  const playing = state.status === 'idle' ? 'playing' : state.status;
  let nextState: SnakeState = { ...state, direction, status: playing };

  const head = state.snake[0];
  const nextHead = coordsInDirection(head, direction);

  // Wall collision.
  if (nextHead.row < 0 || nextHead.row >= state.size || nextHead.col < 0 || nextHead.col >= state.size) {
    return { state: { ...nextState, status: 'gameover' }, ateFood: false };
  }

  const ateFood = nextHead.row === state.food.row && nextHead.col === state.food.col;

  // When not growing the tail vacates its cell, so exclude it from the
  // self-collision check (moving into the tail cell is legal).
  const bodyForCollision: Coords[] = ateFood ? [...state.snake] : state.snake.slice(0, -1);
  const hitsSelf = bodyForCollision.some((c) => c.row === nextHead.row && c.col === nextHead.col);
  if (hitsSelf) {
    return { state: { ...nextState, status: 'gameover' }, ateFood: false };
  }

  const newSnake: Coords[] = ateFood
    ? [nextHead, ...state.snake] // grow: keep the tail
    : [nextHead, ...state.snake.slice(0, -1)];

  nextState = {
    ...nextState,
    snake: newSnake,
    score: ateFood ? state.score + 1 : state.score,
    food: ateFood ? spawnFood({ ...nextState, snake: newSnake }, rng) : state.food,
  };

  return { state: nextState, ateFood };
}

/** Convenience: the set of occupied cell indices (for rendering). */
export function occupiedCells(state: SnakeState, size: number = state.size): Set<number> {
  return new Set(state.snake.map((c) => toIndex(c.row, c.col, size)));
}

/** Head cell index (for rendering the head distinctly). */
export function headIndex(state: SnakeState): number {
  const head = state.snake[0];
  return toIndex(head.row, head.col, state.size);
}

/** Random int helper re-export for tests. */
export { randomInt };
