import { it } from 'vitest';
import {
  createBoard,
  COLS,
  createTetrisGame,
  lockPiece,
  spawnPiece,
} from '@games/tetris/tetrisLogic';

it('debug lock-out', () => {
  let s = createTetrisGame(() => 0.5);
  s = { ...s, status: 'playing' };
  const board = createBoard();
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < COLS; c++) {
      board[r][c] = 'I';
    }
  }
  s = { ...s, board, current: { type: 'O', row: 18, col: 4, rotation: 0 }, status: 'playing' };

  const nextType = s.nextQueue[0];
  const spawned = spawnPiece(nextType);
  console.log('next type', nextType, 'spawn', spawned);

  const result = lockPiece(s);
  console.log('result status', result.status, 'new current', result.current, 'hold', result.hold);
  console.log(
    'top rows after lock',
    result.board.slice(0, 4).map((r) => r.join(',')),
  );
  console.log('board rows', result.board.length);
});
