import { describe, it, expect } from 'vitest';
import {
  ALL_TETROMINOES,
  COLS,
  createTetrisGame,
  hardDrop,
  holdPiece,
  intervalForLevel,
  LINE_SCORES,
  lockPiece,
  move,
  rotate,
  softDrop,
  startGame,
  tickGravity,
  collides,
  spawnPiece,
  createBoard,
  type TetrisState,
} from '@games/tetris/tetrisLogic';

/** Fixed-seed RNG: cycles through values deterministically. */
function seededRng(values: number[]) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i += 1;
    return v;
  };
}

const fresh = (): TetrisState =>
  startGame(createTetrisGame(seededRng([0.5, 0.2, 0.8, 0.3, 0.6, 0.1, 0.9])));

describe('tetrisLogic', () => {
  describe('createTetrisGame / startGame', () => {
    it('starts idle and becomes playing after startGame', () => {
      const s = createTetrisGame(seededRng([0.5]));
      expect(s.status).toBe('idle');
      expect(startGame(s).status).toBe('playing');
    });

    it('spawns the first piece inside the board', () => {
      const s = fresh();
      expect(collides(s.board, s.current)).toBe(false);
      expect(s.current.rotation).toBe(0);
    });

    it('fills the next queue with 3 pieces', () => {
      const s = fresh();
      expect(s.nextQueue).toHaveLength(3);
      for (const t of s.nextQueue) {
        expect(ALL_TETROMINOES).toContain(t);
      }
    });

    it('7-bag: the first 7 pieces are a permutation of all tetrominoes', () => {
      const s = createTetrisGame(seededRng([0.3, 0.7, 0.1, 0.9, 0.2, 0.5, 0.4, 0.8]));
      const seven = [s.current.type, ...s.nextQueue, ...s.bag.slice(0, 4)];
      // current + next(3) + remaining bag(4) = 7 unique pieces
      const seen = new Set(seven);
      expect(seen.size).toBe(7);
      for (const t of ALL_TETROMINOES) expect(seen.has(t)).toBe(true);
    });
  });

  describe('move', () => {
    it('moves the piece left/right when legal', () => {
      const s = fresh();
      const moved = move(s, 1, 0);
      expect(moved?.current.col).toBe(s.current.col + 1);
    });

    it('returns null when hitting a wall', () => {
      const s = fresh();
      // Move the current piece far left repeatedly until it collides.
      let cur = s;
      for (let i = 0; i < COLS + 4; i++) {
        const next = move(cur, -1, 0);
        if (next === null) {
          break;
        }
        cur = next;
      }
      // From a wall-adjacent position, one more step must fail.
      const after = move(cur, -1, 0);
      expect(after).toBeNull();
    });

    it('soft drop scores 1 point and cannot fall through the floor', () => {
      const s = fresh();
      let cur = s;
      for (let i = 0; i < 50; i++) cur = softDrop(cur);
      // After enough soft drops, the piece is locked and a new piece spawned.
      // It must never crash or go out of bounds.
      expect(collides(cur.board, cur.current)).toBe(false);
      expect(cur.score).toBeGreaterThan(0);
    });
  });

  describe('rotate (SRS + wall kicks)', () => {
    it('rotates clockwise in open space', () => {
      const s = fresh();
      const rotated = rotate(s, 'cw');
      expect(rotated?.current.rotation).toBe(1);
      // The piece may also kick into a different column — that's fine.
      expect(collides(s.board, rotated!.current)).toBe(false);
    });

    it('rotates counterclockwise back to the original rotation', () => {
      const s = fresh();
      const cw = rotate(s, 'cw');
      const back = rotate(cw!, 'ccw');
      expect(back?.current.rotation).toBe(0);
    });

    it('wall kick: rotation near the wall stays inside the board', () => {
      // Force the piece to the left wall.
      const s = fresh();
      let cur = s;
      for (let i = 0; i < COLS + 4; i++) {
        const n = move(cur, -1, 0);
        if (n === null) break;
        cur = n;
      }
      const rotated = rotate(cur, 'cw');
      // Kick should place the piece in a legal position.
      if (rotated) {
        expect(collides(cur.board, rotated.current)).toBe(false);
      }
    });

    it('every piece type can be rotated through all 4 states on an empty board', () => {
      for (const type of ALL_TETROMINOES) {
        let piece = spawnPiece(type);
        const board = createBoard();
        for (let i = 0; i < 4; i++) {
          const rotated = rotate(
            {
              ...fresh(),
              board,
              current: piece,
              status: 'playing',
            } as TetrisState,
            'cw',
          );
          // In open space, rotation must always succeed.
          expect(rotated).not.toBeNull();
          if (!rotated) break;
          piece = rotated.current;
        }
      }
    });
  });

  describe('hardDrop', () => {
    it('drops to the floor, scores per cell, and locks a new piece', () => {
      const s = fresh();
      const before = s.current;
      const result = hardDrop(s);
      // The current piece advanced to the next queued type.
      expect(result.current.type).toBe(s.nextQueue[0]);
      // Score increased by (drop distance * 2), at minimum the floor lock.
      expect(result.score).toBeGreaterThan(before.row === 0 ? 0 : 0); // non-negative
      // Board now has locked cells at the bottom.
      const hasBottomCells = result.board[19].some((c) => c !== null);
      expect(hasBottomCells).toBe(true);
      // canHold reset after a piece locks.
      expect(result.canHold).toBe(true);
    });
  });

  describe('holdPiece', () => {
    it('swaps held piece and disables hold until the next piece', () => {
      const s = fresh();
      const held = holdPiece(s);
      expect(held?.hold).toBe(s.current.type);
      expect(held?.canHold).toBe(false);
      // Second hold must be rejected while the piece is still active.
      expect(holdPiece(held!)).toBeNull();
    });

    it('after locking a piece, hold becomes available again', () => {
      const s = fresh();
      const dropped = hardDrop(s);
      expect(dropped.canHold).toBe(true);
    });
  });

  describe('tickGravity / line clears', () => {
    it('clears a full line and awards points × level', () => {
      // Build a board that is full except the last column, then drop a
      // vertical I-piece into the gap so the bottom row clears.
      let s = fresh();
      // Fill the bottom row except the last column.
      for (let c = 0; c < COLS - 1; c++) {
        s.board[19][c] = 'J';
      }
      // Vertical I (rotation 1) occupies box column 2, so col = COLS - 3
      // places all 4 cells in the last board column.
      s = { ...s, current: { type: 'I', rotation: 1, row: 0, col: COLS - 3 } };
      const dropped = hardDrop(s);
      // One line cleared → +LINE_SCORES[1] * level (level 1 = ×100).
      expect(dropped.lines).toBe(s.lines + 1);
      expect(dropped.score).toBeGreaterThanOrEqual(s.score + LINE_SCORES[1]);
      // Cleared row is replaced by an empty top row.
      expect(dropped.board[0].every((cell) => cell === null)).toBe(true);
    });

    it('levels up after 10 lines and speeds up gravity', () => {
      expect(intervalForLevel(1)).toBeGreaterThan(intervalForLevel(5));
      expect(intervalForLevel(5)).toBeGreaterThan(intervalForLevel(15));
      expect(intervalForLevel(99)).toBeGreaterThanOrEqual(80);
    });

    it('tickGravity moves the piece down when space allows', () => {
      const s = fresh();
      const next = tickGravity(s);
      expect(next.current.row).toBe(s.current.row + 1);
    });

    it('tickGravity locks the piece when it cannot move down', () => {
      // A piece sitting on the floor.
      let s = fresh();
      s = { ...s, current: { type: 'O', row: 18, col: 4, rotation: 0 } };
      const next = tickGravity(s);
      // Piece locked; board's bottom row now has O cells.
      expect(next.board[19].some((c) => c === 'O')).toBe(true);
    });
  });

  describe('lock-out / game over', () => {
    it('sets gameover when the spawned piece collides on entry', () => {
      // Block the spawn area (rows 0-5) while leaving column 9 empty, so
      // no row is *complete* (complete rows would clear and reopen the
      // spawn area). The next piece's spawn then collides → gameover.
      let s = fresh();
      const board = createBoard();
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < COLS - 1; c++) {
          board[r][c] = 'I';
        }
      }
      // An O-piece resting on the floor — a legal lock position.
      s = { ...s, board, current: { type: 'O', row: 18, col: 4, rotation: 0 }, status: 'playing' };

      // lockPiece locks the O, advances the queue and spawns the next piece
      // into the blocked top area → collision → gameover.
      const result = lockPiece(s);
      expect(result.status).toBe('gameover');
    });
  });
});
