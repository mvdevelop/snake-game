/*
 * Tetris — pure game logic. No React, no DOM, no side effects.
 *
 * Implements the standard (SRS) rotation system with wall kicks, a 7-bag
 * randomizer, ghost piece, hold, line clears, level/score progression and
 * lock-out detection. Every mutation returns a new state (immutable), so
 * the React component just calls these and renders.
 */

// ---- Constants ----

export const COLS = 10;
export const ROWS = 20;

export type Tetromino = 'I' | 'O' | 'T' | 'S' | 'Z' | 'L' | 'J';

export const ALL_TETROMINOES: readonly Tetromino[] = ['I', 'O', 'T', 'S', 'Z', 'L', 'J'];

export type Cell = Tetromino | null;
export type Board = Cell[][];

export type Rotation = 0 | 1 | 2 | 3;
export type RotateDir = 'cw' | 'ccw';
export type TetrisStatus = 'idle' | 'playing' | 'gameover';

export interface Piece {
  type: Tetromino;
  /** Top-left of the piece's bounding box, in board coords. */
  row: number;
  col: number;
  rotation: Rotation;
}

export interface TetrisState {
  board: Board;
  current: Piece;
  /** Next 3 pieces from the 7-bag. */
  nextQueue: readonly Tetromino[];
  /** Remaining pieces of the current bag. */
  bag: readonly Tetromino[];
  hold: Tetromino | null;
  canHold: boolean;
  score: number;
  level: number;
  lines: number;
  status: TetrisStatus;
  /** Internal: RNG used to refill the 7-bag (injectable for tests). */
  rng: () => number;
}

/** Base score for clearing 0–4 lines in one go (multiplied by level). */
export const LINE_SCORES = [0, 100, 300, 500, 800] as const;

/** Points awarded per cell of a soft drop / hard drop. */
export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;

// ---- Piece shapes (SRS) ----

export const BOX_SIZE: Record<Tetromino, number> = { I: 4, O: 2, J: 3, L: 3, S: 3, T: 3, Z: 3 };
export const SPAWN_COL: Record<Tetromino, number> = { I: 3, O: 4, J: 3, L: 3, S: 3, T: 3, Z: 3 };

export const PIECE_COLORS: Record<Tetromino, string> = {
  I: '#22d3ee',
  O: '#facc15',
  T: '#a855f7',
  S: '#4ade80',
  Z: '#f87171',
  L: '#fb923c',
  J: '#60a5fa',
};

type Grid2D = [number, number][];

/** Spawn-orientation (rotation 0) cells, per SRS. */
const BASE_CELLS: Record<Tetromino, Grid2D> = {
  I: [
    [1, 0],
    [1, 1],
    [1, 2],
    [1, 3],
  ],
  O: [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ],
  J: [
    [0, 0],
    [1, 0],
    [1, 1],
    [1, 2],
  ],
  L: [
    [0, 2],
    [1, 0],
    [1, 1],
    [1, 2],
  ],
  S: [
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
  ],
  T: [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, 2],
  ],
  Z: [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
  ],
};

const rotateCw = (cells: Grid2D, box: number): Grid2D =>
  cells.map(([r, c]) => [c, box - 1 - r] as [number, number]);

/** The 4 SRS rotation states for each piece. */
export const ROTATION_STATES: Record<Tetromino, Grid2D[]> = (() => {
  const out = {} as Record<Tetromino, Grid2D[]>;
  for (const type of ALL_TETROMINOES) {
    const box = BOX_SIZE[type];
    const states: Grid2D[] = [BASE_CELLS[type]];
    for (let i = 0; i < 3; i++) states.push(rotateCw(states[i], box));
    out[type] = states;
  }
  return out;
})();

/**
 * SRS wall-kick data. Each entry is a list of (dx, dy) test offsets in the
 * SRS convention where **+y is up**; convert to board coords with
 * `rowDelta = -dy`, `colDelta = dx`. Keys are `${fromRotation}${toRotation}`.
 */
type KickSet = Record<string, [number, number][]>;

const JLSTZ_KICKS: KickSet = {
  '01': [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  '10': [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  '12': [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  '21': [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  '23': [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
  '32': [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  '30': [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  '03': [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
};

const I_KICKS: KickSet = {
  '01': [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  '10': [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  '12': [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
  '21': [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  '23': [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  '32': [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
  '30': [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  '03': [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
};

const KICKS: Record<'JLSTZ' | 'I', KickSet> = { JLSTZ: JLSTZ_KICKS, I: I_KICKS };

// ---- Core helpers ----

export function createBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}

export function spawnPiece(type: Tetromino): Piece {
  return { type, row: 0, col: SPAWN_COL[type], rotation: 0 };
}

/** The 4 occupied [row, col] offsets of a piece in its current rotation. */
export function pieceCells(piece: Pick<Piece, 'type' | 'rotation'>): Grid2D {
  return ROTATION_STATES[piece.type][piece.rotation];
}

/**
 * Would `piece` (shifted by dr/dc) hit a wall, the floor or a locked cell?
 * Cells above the board (row < 0) are allowed.
 */
export function collides(board: Board, piece: Piece, dr = 0, dc = 0): boolean {
  for (const [r, c] of pieceCells(piece)) {
    const row = piece.row + r + dr;
    const col = piece.col + c + dc;
    if (col < 0 || col >= COLS || row >= ROWS) return true;
    if (row >= 0 && board[row][col] !== null) return true;
  }
  return false;
}

function shuffleBag(rng: () => number): Tetromino[] {
  const bag = ALL_TETROMINOES.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

/**
 * Create a fresh game: empty board, a shuffled 7-bag, the next-3 queue
 * filled, and the first piece spawned (in `idle` — first input starts it).
 */
export function createTetrisGame(rng: () => number = Math.random): TetrisState {
  let bag = shuffleBag(rng);
  const take = (): Tetromino => {
    if (bag.length === 0) bag = shuffleBag(rng);
    return bag.shift() as Tetromino;
  };

  const queue: Tetromino[] = [take(), take(), take()];
  const current = spawnPiece(take());

  return {
    board: createBoard(),
    current,
    nextQueue: queue,
    bag,
    hold: null,
    canHold: true,
    score: 0,
    level: 1,
    lines: 0,
    status: 'idle',
    rng,
  };
}

export function startGame(state: TetrisState): TetrisState {
  return state.status === 'idle' ? { ...state, status: 'playing' } : state;
}

// ---- Moves (all return a new state, or null when the move is illegal) ----

/** Move horizontally/vertically by (dx, dy). */
export function move(state: TetrisState, dx: number, dy: number): TetrisState | null {
  if (state.status === 'gameover') return null;
  if (collides(state.board, state.current, dy, dx)) return null;
  return {
    ...state,
    current: { ...state.current, row: state.current.row + dy, col: state.current.col + dx },
  };
}

/** Rotate with SRS wall kicks. Returns null when every kick test fails. */
export function rotate(state: TetrisState, dir: RotateDir): TetrisState | null {
  if (state.status === 'gameover') return null;
  const piece = state.current;
  const to = ((piece.rotation + (dir === 'cw' ? 1 : 3)) % 4) as Rotation;
  const table = KICKS[piece.type === 'I' ? 'I' : 'JLSTZ'];

  for (const [dx, dy] of table[`${piece.rotation}${to}`]) {
    const candidate: Piece = { ...piece, rotation: to, row: piece.row - dy, col: piece.col + dx };
    if (!collides(state.board, candidate)) {
      return { ...state, current: candidate };
    }
  }
  return null;
}

/** Move down one row (gravity step) — also used for soft drop. */
export function softDrop(state: TetrisState): TetrisState {
  if (state.status === 'gameover') return state;
  const moved = move(state, 0, 1);
  if (!moved) return state;
  return { ...moved, score: moved.score + SOFT_DROP_POINTS };
}

/** Rows the piece falls to when dropped instantly. */
export function ghostOffset(state: TetrisState): number {
  let dy = 0;
  while (!collides(state.board, state.current, dy + 1, 0)) dy += 1;
  return dy;
}

/** Drop to the ghost row, award hard-drop points, lock and advance. */
export function hardDrop(state: TetrisState): TetrisState {
  if (state.status === 'gameover') return state;
  const dy = ghostOffset(state);
  const moved = move(state, 0, dy);
  if (!moved) return state;
  return lockPiece({ ...moved, score: moved.score + dy * HARD_DROP_POINTS });
}

/** Swap the current piece with the held one (once per piece). */
export function holdPiece(state: TetrisState): TetrisState | null {
  if (!state.canHold || state.status === 'gameover') return null;
  const swapped = state.hold === null ? spawnPiece(state.current.type) : spawnPiece(state.hold);
  if (collides(state.board, swapped)) return null;
  return {
    ...state,
    current: swapped,
    hold: state.hold ?? state.current.type,
    canHold: false,
  };
}

// ---- Game loop tick ----

/**
 * One gravity tick: move down, or lock the piece if it can't move.
 * This is what the game loop calls on every (level-scaled) interval.
 */
export function tickGravity(state: TetrisState): TetrisState {
  if (state.status === 'gameover') return state;
  const moved = move(state, 0, 1);
  if (moved) return moved;
  return lockPiece(state);
}

/**
 * Write the piece into the board, clear full lines, update
 * score/level/lines, spawn the next piece and detect game over
 * (spawn blocked = lock-out).
 */
export function lockPiece(state: TetrisState): TetrisState {
  const board = state.board.map((row) => [...row]);

  for (const [r, c] of pieceCells(state.current)) {
    const row = state.current.row + r;
    const col = state.current.col + c;
    if (row >= 0) board[row][col] = state.current.type;
  }

  // Clear full lines (bottom-up; splice + re-check the same index).
  let cleared = 0;
  for (let i = ROWS - 1; i >= 0; i--) {
    if (board[i].every((cell) => cell !== null)) {
      board.splice(i, 1);
      board.push(Array<Cell>(COLS).fill(null));
      cleared += 1;
      i += 1;
    }
  }

  const lines = state.lines + cleared;
  const level = Math.floor(lines / 10) + 1;
  const score = state.score + LINE_SCORES[cleared] * state.level;

  // Advance the 7-bag / queue and spawn the next piece.
  let bag = [...state.bag];
  if (bag.length === 0) bag = shuffleBag(state.rng);
  const queue = [...state.nextQueue];
  const nextType = queue.shift() as Tetromino;
  const pulled = bag.shift() as Tetromino;

  const current = spawnPiece(nextType);
  const status: TetrisStatus = collides(board, current) ? 'gameover' : state.status;

  return {
    ...state,
    board,
    current,
    bag,
    nextQueue: [...queue, pulled],
    canHold: true,
    score,
    lines,
    level,
    status,
  };
}

/** Gravity interval (ms) for a given level — gets faster as you level up. */
export function intervalForLevel(level: number): number {
  return Math.max(80, 800 - (level - 1) * 50);
}
