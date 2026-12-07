import { describe, it, expect } from 'vitest';
import {
  createInitialState,
  step,
  spawnFood,
  occupiedCells,
  headIndex,
  intervalForScore,
  type SnakeState,
} from '@games/snake/snakeLogic';

/** A deterministic RNG: returns a fixed sequence, one value at a time. */
function seededRng(values: number[]) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i += 1;
    return v;
  };
}

describe('snakeLogic', () => {
  describe('createInitialState', () => {
    it('creates a 3-segment snake moving RIGHT', () => {
      const s = createInitialState(10, seededRng([0.5]));
      expect(s.snake).toHaveLength(3);
      expect(s.direction).toBe('RIGHT');
      expect(s.status).toBe('idle');
      expect(s.score).toBe(0);
    });

    it('spawns food that does not overlap the snake', () => {
      const s = createInitialState(10, seededRng([0.5]));
      const occupied = occupiedCells(s);
      const foodInGrid = s.food.row * s.size + s.food.col;
      expect(occupied.has(foodInGrid)).toBe(false);
    });
  });

  describe('step', () => {
    it('moves the snake one cell forward each tick', () => {
      let s = createInitialState(10, seededRng([0.5]));
      s = { ...s, status: 'playing' };
      const before = s.snake[0];
      const next = step(s).state;
      expect(next.snake[0].col).toBe(before.col + 1);
    });

    it('does not reverse direction (180° guard)', () => {
      let s = createInitialState(10, seededRng([0.5]));
      s = { ...s, status: 'playing', direction: 'RIGHT' };
      // Sending LEFT (opposite of RIGHT) must keep the snake moving RIGHT.
      const next = step(s, 'LEFT').state;
      expect(next.direction).toBe('RIGHT');
      expect(next.snake[0].col).toBe(s.snake[0].col + 1);
    });

    it('turns the snake when given a legal new direction', () => {
      let s = createInitialState(10, seededRng([0.5]));
      s = { ...s, status: 'playing', direction: 'RIGHT' };
      const next = step(s, 'DOWN').state;
      expect(next.direction).toBe('DOWN');
      expect(next.snake[0].row).toBe(s.snake[0].row + 1);
    });

    it('ends the game on a wall collision', () => {
      // Snake head at the right edge, moving RIGHT → next tick hits the wall.
      let s = createInitialState(10, seededRng([0.5]));
      s = {
        ...s,
        status: 'playing',
        snake: [
          { row: 1, col: 9 },
          { row: 1, col: 8 },
          { row: 1, col: 7 },
        ],
        direction: 'RIGHT',
        food: { row: 5, col: 5 },
      };
      const next = step(s, 'RIGHT').state;
      expect(next.status).toBe('gameover');
    });

    it('ends the game on self-collision', () => {
      // C-shaped body: the head at (2,3) moving DOWN enters (3,3), which
      // is occupied by the second segment. The tail is far away, so it
      // does not vacate that cell this tick.
      const s = createInitialState(10, seededRng([0.5]));
      const state: SnakeState = {
        ...s,
        status: 'playing',
        snake: [
          { row: 2, col: 3 }, // head
          { row: 3, col: 3 }, // will collide with the head's next cell
          { row: 3, col: 4 },
          { row: 2, col: 4 },
        ],
        direction: 'DOWN',
        food: { row: 5, col: 5 },
      };
      const next = step(state, 'DOWN').state;
      expect(next.status).toBe('gameover');
    });

    it('grows and scores when food is eaten', () => {
      let s = createInitialState(10, seededRng([0.5, 0.1]));
      s = { ...s, status: 'playing' };
      // Place food directly in front of the head.
      s = { ...s, food: { row: s.snake[0].row, col: s.snake[0].col + 1 } };
      const before = s.snake.length;
      const result = step(s);
      expect(result.ateFood).toBe(true);
      expect(result.state.snake.length).toBe(before + 1);
      expect(result.state.score).toBe(1);
    });
  });

  describe('spawnFood', () => {
    it('never places food on the snake', () => {
      const s = createInitialState(10, seededRng([0.5]));
      for (let i = 0; i < 50; i++) {
        const food = spawnFood(s, seededRng([0.5, 0.9, 0.1, 0.7]));
        const idx = food.row * s.size + food.col;
        expect(occupiedCells(s).has(idx)).toBe(false);
      }
    });
  });

  describe('intervalForScore', () => {
    it('starts at the base interval and decreases with score', () => {
      expect(intervalForScore(0)).toBeGreaterThan(intervalForScore(20));
      // Faster scores yield shorter intervals.
      expect(intervalForScore(10)).toBeLessThan(intervalForScore(0));
    });

    it('never drops below the minimum interval', () => {
      expect(intervalForScore(1000)).toBeGreaterThanOrEqual(80);
    });
  });

  describe('headIndex / occupiedCells', () => {
    it('headIndex returns the head cell index', () => {
      const s = createInitialState(5, seededRng([0.5]));
      const head = s.snake[0];
      expect(headIndex(s)).toBe(head.row * 5 + head.col);
    });
  });
});
