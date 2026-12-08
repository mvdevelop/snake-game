/*
 * Chess — pure game logic. No React, no DOM, no side effects.
 *
 *  - Board: 8×8 array, rows 0–7 top→bottom (row 0 = rank 8). 'wK' = white
 *    king, 'bP' = black pawn, null = empty.
 *  - Legal move generation (pseudo-legal + king-safety filter), castling,
 *    en passant, auto-queen promotion.
 *  - Termination: checkmate, stalemate, 50-move rule, insufficient material,
 *    threefold repetition (position-key history; scan is capped at a
 *    window of the most recent positions — sufficient for real games, since
 *    the 50-move rule catches anything longer).
 *  - AI: negamax + alpha-beta with capture quiescence and piece-square
 *    tables. 'easy' = random, 'medium' = depth 2, 'hard' = depth 3.
 *    Deterministic when a seeded RNG is injected; a time budget bounds the
 *    search so the UI never hangs.
 *
 * Performance note: `applyMove` is cheap (no mate/stalemate test, which
 * would recurse through legalMoves). Use `makeMove` for player moves,
 * which finalises the terminal status.
 */

export type Color = 'w' | 'b';

/** 'wK', 'bP', ... — color + uppercase piece type (K Q R B N P). */
export type Piece = `${Color}${'K' | 'Q' | 'R' | 'B' | 'N' | 'P'}`;
export type Square = Piece | null;
/** Row 0 = rank 8 (black back rank); row 7 = rank 1 (white back rank). */
export type Board = Square[][];

export type CastlingRights = { wk: boolean; wq: boolean; bk: boolean; bq: boolean };
/** Square the enemy pawn passed through on its last double push. */
export type EnPassant = [number, number] | null;

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface ChessMove {
  from: [number, number];
  to: [number, number];
  piece: Piece;
  captured?: Piece;
  /** Set when a pawn reaches the last rank (auto-queen in this engine). */
  promotion?: boolean;
  /** Set for castling moves so applyMove can walk the rook. */
  castling?: boolean;
  /** Set for en passant moves (the captured pawn sits on our own rank). */
  enPassant?: boolean;
}

export type GameStatus = 'playing' | 'mate' | 'stalemate' | 'fifty' | 'insufficient' | 'repetition';

export interface ChessState {
  board: Board;
  /** Side to move. */
  player: Color;
  castling: CastlingRights;
  enPassant: EnPassant;
  /** Halfmove clock: full moves since last capture or pawn move. */
  halfmove: number;
  /** Fullmove counter (FEN field, unused by the engine). */
  fullmove: number;
  /** Position-key history (includes the current position as the last entry). */
  history: string[];
  status: GameStatus;
  lastMove: ChessMove | null;
  /** Internal: injectable RNG used by the AI ('easy' tier). */
  rng: () => number;
}

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// ---- Board helpers ----

export function emptyBoard(): Board {
  return Array.from({ length: 8 }, () => Array<Square>(8).fill(null));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function findKing(board: Board, color: Color): [number, number] | null {
  const target = (color + 'K') as Piece;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === target) return [r, c];
    }
  }
  return null;
}

/** Is `square` attacked by any piece of `enemy`? */
export function isAttacked(board: Board, square: [number, number], enemy: Color): boolean {
  const [r, c] = square;
  const pawn = (enemy + 'P') as Piece;
  const knight = (enemy + 'N') as Piece;
  const king = (enemy + 'K') as Piece;
  const rook = (enemy + 'R') as Piece;
  const bishop = (enemy + 'B') as Piece;
  const queen = (enemy + 'Q') as Piece;

  // Pawns attack "forward" relative to their own color.
  const pr = enemy === 'w' ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) {
    if (c - 1 >= 0 && board[pr][c - 1] === pawn) return true;
    if (c + 1 < 8 && board[pr][c + 1] === pawn) return true;
  }

  const KN = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ] as const;
  for (const [dr, dc] of KN) {
    const nr = r + dr,
      nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === knight) return true;
  }

  const K = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ] as const;
  for (const [dr, dc] of K) {
    const nr = r + dr,
      nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === king) return true;
  }

  const ROOK_DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  for (const [dr, dc] of ROOK_DIRS) {
    let nr = r + dr,
      nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p !== null) {
        if (p === rook || p === queen) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  const BISHOP_DIRS = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const;
  for (const [dr, dc] of BISHOP_DIRS) {
    let nr = r + dr,
      nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p !== null) {
        if (p === bishop || p === queen) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function inCheck(board: Board, color: Color): boolean {
  const king = findKing(board, color);
  return king !== null && isAttacked(board, king, other(color));
}

// ---- Move generation ----

const ROOK_DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
const BISHOP_DIRS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;
const KNIGHT_DIRS = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
] as const;
const KING_DIRS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
] as const;

/** Pseudo-legal moves (no king-safety filter). */
export function generateMoves(
  state: Pick<ChessState, 'board' | 'player' | 'castling' | 'enPassant'>,
): ChessMove[] {
  const { board, player } = state;
  const enemy = other(player);
  const rights = state.castling;
  const ep = state.enPassant;
  const moves: ChessMove[] = [];

  const inBoard = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece === null || piece[0] !== player) continue;
      const type = piece[1];

      if (type === 'P') {
        const fwd = player === 'w' ? -1 : 1;
        const startRank = player === 'w' ? 6 : 1;
        const promoRank = player === 'w' ? 0 : 7;

        const oneR = r + fwd;
        if (inBoard(oneR, c) && board[oneR][c] === null) {
          const m: ChessMove = { from: [r, c], to: [oneR, c], piece };
          if (oneR === promoRank) m.promotion = true;
          moves.push(m);
          const twoR = r + 2 * fwd;
          if (r === startRank && board[twoR][c] === null) {
            moves.push({ from: [r, c], to: [twoR, c], piece });
          }
        }

        for (const dc of [-1, 1]) {
          const cr = r + fwd,
            cc = c + dc;
          if (!inBoard(cr, cc)) continue;
          const target = board[cr][cc];
          if (target !== null && target[0] === enemy) {
            const m: ChessMove = { from: [r, c], to: [cr, cc], piece, captured: target };
            if (cr === promoRank) m.promotion = true;
            moves.push(m);
          }
          // En passant: the ep target (the square the enemy pawn passed
          // through) sits on the capturing pawn's FORWARD row. The capture
          // lands there; the enemy pawn is removed from our own row.
          if (ep !== null && ep[0] === cr && ep[1] === cc) {
            moves.push({
              from: [r, c],
              to: [cr, cc],
              piece,
              captured: (enemy + 'P') as Piece,
              enPassant: true,
            });
          }
        }
        continue;
      }

      if (type === 'N') {
        for (const [dr, dc] of KNIGHT_DIRS) {
          const nr = r + dr,
            nc = c + dc;
          if (!inBoard(nr, nc)) continue;
          const target = board[nr][nc];
          if (target === null || target[0] === enemy) {
            moves.push({ from: [r, c], to: [nr, nc], piece, captured: target ?? undefined });
          }
        }
        continue;
      }

      if (type === 'K') {
        for (const [dr, dc] of KING_DIRS) {
          const nr = r + dr,
            nc = c + dc;
          if (!inBoard(nr, nc)) continue;
          const target = board[nr][nc];
          if (target === null || target[0] === enemy) {
            moves.push({ from: [r, c], to: [nr, nc], piece, captured: target ?? undefined });
          }
        }

        // Castling (kingside = toward the h-file, col 7).
        const homeRank = player === 'w' ? 7 : 0;
        const kRight = player === 'w' ? rights.wk : rights.bk;
        const qRight = player === 'w' ? rights.wq : rights.bq;
        if (r === homeRank && c === 4) {
          const king = (player + 'K') as Piece;
          const rook = (player + 'R') as Piece;

          if (
            kRight &&
            board[r][5] === null &&
            board[r][6] === null &&
            board[r][7] === rook &&
            !isAttacked(board, [r, 4], enemy) &&
            !isAttacked(board, [r, 5], enemy) &&
            !isAttacked(board, [r, 6], enemy)
          ) {
            moves.push({ from: [r, 4], to: [r, 6], piece: king, castling: true });
          }
          if (
            qRight &&
            board[r][3] === null &&
            board[r][2] === null &&
            board[r][1] === null &&
            board[r][0] === rook &&
            !isAttacked(board, [r, 4], enemy) &&
            !isAttacked(board, [r, 3], enemy) &&
            !isAttacked(board, [r, 2], enemy)
          ) {
            moves.push({ from: [r, 4], to: [r, 2], piece: king, castling: true });
          }
        }
        continue;
      }

      // Sliding pieces.
      const dirs =
        type === 'R' ? ROOK_DIRS : type === 'B' ? BISHOP_DIRS : [...ROOK_DIRS, ...BISHOP_DIRS];
      for (const [dr, dc] of dirs) {
        let nr = r + dr,
          nc = c + dc;
        while (inBoard(nr, nc)) {
          const target = board[nr][nc];
          if (target === null) {
            moves.push({ from: [r, c], to: [nr, nc], piece });
          } else {
            if (target[0] === enemy) {
              moves.push({ from: [r, c], to: [nr, nc], piece, captured: target });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    }
  }
  return moves;
}

/** Apply a move to the state. Status is the cheap check set only. */
export function applyMove(state: ChessState, move: ChessMove): ChessState {
  const board = cloneBoard(state.board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = move.piece;
  const player = piece[0] as Color;
  const enemy = other(player);

  board[fr][fc] = null;
  board[tr][tc] = move.promotion ? ((player + 'Q') as Piece) : piece;

  // Castling walks the rook.
  if (move.castling) {
    if (tc === 6) {
      board[tr][5] = board[tr][7];
      board[tr][7] = null;
    } else if (tc === 2) {
      board[tr][3] = board[tr][0];
      board[tr][0] = null;
    }
  }

  // En passant removes the enemy pawn from our own rank.
  if (move.enPassant) {
    board[fr][tc] = null;
  }

  // Castling rights: lost when a king moves or its home rook is gone/taken.
  const castling: CastlingRights = { ...state.castling };
  if (piece[1] === 'K') {
    if (player === 'w') {
      castling.wk = false;
      castling.wq = false;
    } else {
      castling.bk = false;
      castling.bq = false;
    }
  }
  if (piece[1] === 'R') {
    if (fr === 7 && fc === 0) castling.wq = false;
    if (fr === 7 && fc === 7) castling.wk = false;
    if (fr === 0 && fc === 0) castling.bq = false;
    if (fr === 0 && fc === 7) castling.bk = false;
  }
  if (tr === 7 && tc === 0) castling.wq = false;
  if (tr === 7 && tc === 7) castling.wk = false;
  if (tr === 0 && tc === 0) castling.bq = false;
  if (tr === 0 && tc === 7) castling.bk = false;

  // En passant target: only after a double pawn push.
  let enPassant: EnPassant = null;
  if (piece[1] === 'P' && Math.abs(tr - fr) === 2) {
    enPassant = [(fr + tr) / 2, fc];
  }

  const isCapture = move.captured !== undefined || piece[1] === 'P';
  const next: ChessState = {
    ...state,
    board,
    player: enemy,
    castling,
    enPassant,
    halfmove: isCapture ? 0 : state.halfmove + 1,
    fullmove: player === 'b' ? state.fullmove + 1 : state.fullmove,
    history: state.history,
    lastMove: move,
    status: 'playing',
  };

  // Record the position AFTER this move (for threefold detection), then run
  // the cheap (non-recursive) terminal checks. Mate/stalemate is left to
  // `makeMove` — testing it here would recurse through legalMoves on every
  // search node.
  next.history = [...next.history, statePositionFEN(next)];
  next.status = cheapStatus(next);
  return next;
}

/**
 * applyMove + terminal-status finalisation — the call the UI should use.
 * Detects checkmate / stalemate (no legal moves) on top of the cheap draws.
 */
export function makeMove(state: ChessState, move: ChessMove): ChessState {
  const next = applyMove(state, move);
  if (next.status !== 'playing') return next;
  if (legalMoves(next).length === 0) {
    return { ...next, status: inCheck(next.board, next.player) ? 'mate' : 'stalemate' };
  }
  return next;
}

/** Legal moves: pseudo-legal with the moved king left in check removed. */
export function legalMoves(state: ChessState): ChessMove[] {
  const pseudo = generateMoves(state);
  const out: ChessMove[] = [];
  for (const m of pseudo) {
    const next = applyMove(state, m);
    const king = findKing(next.board, state.player);
    if (king !== null && !isAttacked(next.board, king, other(state.player))) out.push(m);
  }
  return out;
}

/** Cheap status checks that do not recurse (safe on every search node). */
function cheapStatus(state: ChessState): GameStatus {
  if (state.halfmove >= 100) return 'fifty';
  if (countRecentOccurrences(state.history) >= 3) return 'repetition';
  if (insufficientMaterial(state.board)) return 'insufficient';
  return 'playing';
}

/**
 * Count how many times the latest position-key occurred, scanning only a
 * recent window. Threefold repetition between captures is bounded by the
 * 50-move rule, so a window of the last 120 halfmoves covers any
 * repetition the 50-move rule would not already have ended the game.
 */
const REPETITION_WINDOW = 120;
function countRecentOccurrences(history: string[]): number {
  const target = history[history.length - 1];
  const start = Math.max(0, history.length - REPETITION_WINDOW);
  let n = 0;
  for (let i = start; i < history.length; i++) if (history[i] === target) n++;
  return n;
}

/**
 * Threefold position key: material + active color + castling + en passant
 * target. The halfmove clock is deliberately excluded (FIDE: a position is
 * the same even when the clocks differ). The ep target is always included
 * (conservative: may miss a few repetitions, never counts a false one).
 */
function statePositionFEN(
  state: Pick<ChessState, 'board' | 'player' | 'castling' | 'enPassant'>,
): string {
  const ep = state.enPassant;
  const epFen = ep === null ? '-' : String(8 - ep[0]) + String.fromCharCode(97 + ep[1]);
  return [boardToFEN(state.board), state.player, castlingFEN(state.castling), epFen].join(' ');
}

export function insufficientMaterial(board: Board): boolean {
  let minors = 0;
  let anyOther = false;
  let kings = 0;
  for (const p of board.flat()) {
    if (p === null) continue;
    if (p[1] === 'K') kings++;
    else if (p[1] === 'B' || p[1] === 'N') minors++;
    else anyOther = true;
  }
  if (kings < 2) return false;
  if (anyOther) return false;
  return minors <= 1; // K vs K, or K + one minor vs K
}

// ---- FEN ----

const FEN_TO_PIECE: Record<string, Piece> = {
  r: 'bR',
  n: 'bN',
  b: 'bB',
  q: 'bQ',
  k: 'bK',
  p: 'bP',
  R: 'wR',
  N: 'wN',
  B: 'wB',
  Q: 'wQ',
  K: 'wK',
  P: 'wP',
};

export function boardToFEN(board: Board): string {
  let out = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p === null) {
        empty++;
      } else {
        if (empty > 0) {
          out += String(empty);
          empty = 0;
        }
        out += p[0] === 'w' ? p[1] : p[1].toLowerCase();
      }
    }
    if (empty > 0) out += String(empty);
    if (r < 7) out += '/';
  }
  return out;
}

function castlingFEN(r: CastlingRights): string {
  const out = (r.wk ? 'K' : '') + (r.wq ? 'Q' : '') + (r.bk ? 'k' : '') + (r.bq ? 'q' : '');
  return out === '' ? '-' : out;
}

export function parseFEN(fen: string): ChessState {
  const [pos, active, castle, ep, half, full] = fen.trim().split(/\s+/);
  if (pos === undefined) throw new Error('Invalid FEN');
  const board = emptyBoard();
  const rows = pos.split('/');
  if (rows.length !== 8) throw new Error('Invalid FEN: expected 8 ranks');
  rows.forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        c += Number(ch);
      } else {
        const p = FEN_TO_PIECE[ch];
        if (p === undefined) throw new Error(`Invalid FEN piece: ${ch}`);
        board[r][c] = p;
        c++;
      }
      if (c > 8) throw new Error('Invalid FEN: rank over 8 files');
    }
    if (c !== 8) throw new Error('Invalid FEN: rank does not cover 8 files');
  });

  const castling: CastlingRights = {
    wk: castle?.includes('K') ?? false,
    wq: castle?.includes('Q') ?? false,
    bk: castle?.includes('k') ?? false,
    bq: castle?.includes('q') ?? false,
  };

  let enPassant: EnPassant = null;
  if (ep !== undefined && ep !== '-') {
    const file = ep.charCodeAt(0) - 97;
    if (file < 0 || file > 7) throw new Error(`Invalid FEN en passant square: ${ep}`);
    const rank = Number(ep[1]);
    if (!Number.isInteger(rank) || rank < 1 || rank > 8) {
      throw new Error(`Invalid FEN en passant rank: ${ep}`);
    }
    enPassant = [8 - rank, file];
  }

  const state: ChessState = {
    board,
    player: active === 'b' ? 'b' : 'w',
    castling,
    enPassant,
    halfmove: half !== undefined ? Number(half) || 0 : 0,
    fullmove: full !== undefined ? Number(full) || 1 : 1,
    history: [],
    status: 'playing',
    lastMove: null,
    rng: Math.random,
  };
  // Seed the history with the start position so threefold detection counts
  // it (start + two returns = three occurrences).
  state.history = [statePositionFEN(state)];
  return state;
}

export function toFEN(state: ChessState): string {
  const ep = state.enPassant;
  // Standard FEN en passant square: file letter first, then rank.
  const epFen = ep === null ? '-' : String.fromCharCode(97 + ep[1]) + String(8 - ep[0]);
  return [
    boardToFEN(state.board),
    state.player,
    castlingFEN(state.castling),
    epFen,
    String(state.halfmove),
    String(state.fullmove),
  ].join(' ');
}

/** Initial state (start of game) with the given RNG. */
export function createChessState(rng: () => number = Math.random): ChessState {
  return { ...parseFEN(INITIAL_FEN), rng };
}

// ---- Evaluation & AI ----

const PIECE_VALUES: Record<string, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

// Piece-square tables (white perspective, rank 8 first — same layout as the
// board; black mirrors vertically). Values in centi-pawns (Tomasz Michniewski).
const TABLES: Record<string, number[][]> = {
  P: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [40, 40, 40, 40, 40, 40, 40, 40],
    [30, 30, 30, 30, 30, 30, 30, 30],
    [20, 20, 20, 20, 20, 20, 20, 20],
    [10, 10, 10, 10, 10, 10, 10, 10],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  N: [
    [-50, -40, -40, 0, 0, -40, -40, -50],
    [-40, 0, 10, 20, 20, 10, 0, -40],
    [-40, 10, 20, 30, 30, 20, 10, -40],
    [-30, 20, 30, 40, 40, 30, 20, -30],
    [-30, 20, 30, 40, 40, 30, 20, -30],
    [-30, 10, 20, 30, 30, 20, 10, -30],
    [-30, -20, 0, 0, 0, 0, -20, -30],
    [-50, -40, -40, 0, 0, -40, -40, -50],
  ],
  B: [
    [-20, -20, -20, -20, -20, -20, -20, -20],
    [-20, 0, 0, 0, 0, 0, 0, -20],
    [-20, 0, 10, 15, 15, 10, 0, -20],
    [-20, 5, 5, 10, 10, 5, 5, -20],
    [-20, 0, 5, 10, 10, 5, 0, -20],
    [-20, 5, 0, 0, 0, 0, 5, -20],
    [-20, 0, 0, 0, 0, 0, 0, -20],
    [-20, -20, -20, -20, -20, -20, -20, -20],
  ],
  R: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 40, 30, 20, 20, 30, 40, 50],
    [10, 20, 30, 30, 30, 30, 20, 10],
    [10, 10, 10, 20, 20, 10, 10, 10],
    [10, 10, 10, 20, 20, 10, 10, 10],
    [10, 10, 10, 20, 20, 10, 10, 10],
    [10, 10, 10, 10, 10, 10, 10, 10],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  Q: [
    [-20, -10, -10, -20, -20, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 5, 10, 5, 5, 10, 5, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-10, 5, 5, 5, 5, 5, 5, -10],
    [-10, 0, 5, 10, 5, 0, 0, -10],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-20, -10, -10, -20, -20, -10, -10, -20],
  ],
  K: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -30, -30, -40, -40, -30, -30, -30],
    [-20, -20, -20, -20, -20, -20, -20, -20],
    [-10, -10, 0, 0, 0, -10, -10, -10],
    [20, 20, 20, 20, 20, 20, 20, 20],
    [20, 20, 20, 20, 20, 20, 20, 20],
    [20, 20, 20, 20, 20, 20, 20, 20],
  ],
};

/** Endgame king table: the king becomes an attacking piece. */
const ENDGAME_KING: number[][] = [
  [-50, -40, -40, -50, -50, -40, -40, -50],
  [-30, -20, -10, 0, 0, -10, -20, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -20, -10, 0, 0, -10, -20, -30],
  [-50, -40, -40, -50, -50, -40, -40, -50],
];

/** Total material (both sides) below which the endgame king table applies. */
const ENDGAME_MATERIAL_THRESHOLD = 2000;

/** Static evaluation, positive = advantage for `color`. */
export function evaluate(board: Board, color: Color): number {
  let score = 0;
  let material = 0;
  for (const p of board.flat()) {
    if (p === null) continue;
    material += PIECE_VALUES[p[1]] ?? 0;
  }
  const endgame = material < ENDGAME_MATERIAL_THRESHOLD;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p === null) continue;
      const pc = p[0] as Color;
      const type = p[1];
      const table = type === 'K' && endgame ? ENDGAME_KING : TABLES[type];
      const rr = pc === 'w' ? r : 7 - r;
      score += (pc === 'w' ? 1 : -1) * ((PIECE_VALUES[type] ?? 0) + table[rr][c]);
    }
  }

  return color === 'w' ? score : -score;
}

/**
 * Signed material advantage for `color` (positive when `color` leads).
 * Used by the UI for final scoring.
 */
export function materialAdvantage(board: Board, color: Color): number {
  let diff = 0;
  for (const p of board.flat()) {
    if (p === null) continue;
    const v = PIECE_VALUES[p[1]] ?? 0;
    diff += p[0] === color ? v : -v;
  }
  return diff;
}

/** Base points for winning a game against the AI (before draw deduction). */
export const CHESS_WIN_SCORE: Record<Difficulty, number> = {
  easy: 100,
  medium: 250,
  hard: 500,
};

/** A drawn game (any draw type) earns this fixed score. */
export const CHESS_DRAW_SCORE = 25;

/**
 * Final score for a finished game, from the perspective of `perspective`
 * (the side the score is recorded for — the human in AI mode):
 *  - a win by `perspective` earns `CHESS_WIN_SCORE[difficulty]` plus the
 *    leftover material margin in their favour (floored at the base);
 *  - a win by the opponent earns 0;
 *  - any draw earns `CHESS_DRAW_SCORE`.
 */
export function computeChessScore(
  board: Board,
  difficulty: Difficulty,
  winner: Color | null,
  perspective: Color,
): number {
  if (winner === null) return CHESS_DRAW_SCORE;
  if (winner !== perspective) return 0; // the recorded side lost
  const margin = materialAdvantage(board, perspective);
  return CHESS_WIN_SCORE[difficulty] + Math.max(0, margin);
}

function movePriority(m: ChessMove): number {
  let p = 0;
  if (m.captured !== undefined) {
    p += 10 * (PIECE_VALUES[m.captured[1]] ?? 0) - (PIECE_VALUES[m.piece[1]] ?? 0);
  }
  if (m.promotion) p += 800;
  return p;
}

function orderedMoves(state: ChessState): ChessMove[] {
  const moves = legalMoves(state);
  moves.sort((a, b) => movePriority(b) - movePriority(a));
  return moves;
}

const MATE = 100000;

/**
 * Mate score at absolute ply: a mated side gets `-(MATE - ply)`, so the
 * side delivering mate scores `MATE - ply` — the faster the mate, the
 * higher the score. A depth counter can't be used: a mate detected deeper
 * in the tree would outrank a faster mate found at a higher node.
 */
const mateScore = (ply: number) => -(MATE - ply);

const QUIESCE_CAPS = 3;
/** Hard bound on check-extension plies inside quiescence (perpetual checks). */
const CHECK_EXT_MAX = 8;

function quiesce(
  state: ChessState,
  alpha: number,
  beta: number,
  depth: number,
  ply: number,
  qBase: number,
  deadline: number,
): number {
  if (deadline > 0 && performance.now() > deadline) return evaluate(state.board, state.player);
  if (state.status !== 'playing') {
    return state.status === 'mate' ? mateScore(ply) : 0;
  }

  const checked = inCheck(state.board, state.player);
  const legal = orderedMoves(state);

  // Terminal BEFORE stand-pat: a mated position must not read as material.
  if (legal.length === 0) return checked ? mateScore(ply) : 0;
  // Perpetual-check guard: stop extending check lines indefinitely.
  if (checked && ply - qBase >= CHECK_EXT_MAX) return evaluate(state.board, state.player);

  // Only extend the search through capture lines (horizon effect) — except
  // when in check, where escape moves must be searched or the position is
  // wildly mis-scored.
  const standPat = evaluate(state.board, state.player);
  if (!checked && standPat >= beta) return beta;
  if (depth <= 0 && !checked) return standPat;

  let best = standPat;
  if (best > alpha) alpha = best;

  // Follow capture/promotion lines; only in-check positions (with the
  // extension budget left) expand to full legal moves.
  const candidates =
    depth > 0 ? legal.filter((m) => m.captured !== undefined || m.promotion) : legal;
  for (const m of candidates) {
    const score = -quiesce(applyMove(state, m), -beta, -alpha, depth - 1, ply + 1, qBase, deadline);
    if (score > best) {
      best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
  }
  return best;
}

function negamax(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  deadline: number,
): number {
  if (deadline > 0 && performance.now() > deadline) return evaluate(state.board, state.player);
  if (state.status !== 'playing') {
    return state.status === 'mate' ? mateScore(ply) : 0; // cheapStatus draws
  }
  if (depth === 0) return quiesce(state, alpha, beta, QUIESCE_CAPS, ply, ply, deadline);

  const moves = orderedMoves(state);
  if (moves.length === 0) {
    return inCheck(state.board, state.player) ? mateScore(ply) : 0;
  }

  let best = -Infinity;
  for (const m of moves) {
    const score = -negamax(applyMove(state, m), depth - 1, -beta, -alpha, ply + 1, deadline);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

const DEPTHS: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

/** Time budget for the AI search (0 = no budget, used in tests). */
export const AI_TIME_BUDGET_MS = 1200;

/**
 * Pick the AI's move for `state` (the AI plays `state.player`).
 * 'easy' plays a random legal move; 'medium'/'hard' use alpha-beta search
 * with quiescence at the configured depth. Deterministic when the state's
 * RNG is seeded.
 */
export function bestMove(
  state: ChessState,
  difficulty: Difficulty,
  timeBudgetMs: number = AI_TIME_BUDGET_MS,
): ChessMove | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;

  if (difficulty === 'easy') {
    return moves[Math.floor(state.rng() * moves.length)] ?? null;
  }

  const deadline = timeBudgetMs > 0 ? performance.now() + timeBudgetMs : 0;
  const depth = DEPTHS[difficulty];
  const ordered = orderedMoves(state);

  let bestScore = -Infinity;
  let best = ordered[0];
  let alpha = -Infinity;
  for (const m of ordered) {
    // ply 1: the first move of the line (the side that just moved is the one
    // whose turn is next in `applyMove`'s result).
    const score = -negamax(applyMove(state, m), depth - 1, -Infinity, -alpha, 1, deadline);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
    if (bestScore > alpha) alpha = bestScore;
  }
  return best;
}
