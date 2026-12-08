import { describe, expect, it } from 'vitest';
import {
  applyMove,
  boardToFEN,
  bestMove,
  CHESS_DRAW_SCORE,
  CHESS_WIN_SCORE,
  computeChessScore,
  createChessState,
  evaluate,
  findKing,
  inCheck,
  insufficientMaterial,
  legalMoves,
  makeMove,
  materialAdvantage,
  parseFEN,
  toFEN,
  type Board,
  type ChessState,
} from '@games/chess/chessLogic';

/** Seeded PRNG (mulberry32) — deterministic AI tests. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Find a legal move by from/to (both are [row, col]). */
function findMove(state: ChessState, from: [number, number], to: [number, number]) {
  return legalMoves(state).find(
    (m) => m.from[0] === from[0] && m.from[1] === from[1] && m.to[0] === to[0] && m.to[1] === to[1],
  );
}

const initialState = () => createChessState(mulberry32(42));

describe('chessLogic', () => {
  describe('FEN', () => {
    it('parses the initial position', () => {
      const s = parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      expect(s.board[0][0]).toBe('bR');
      expect(s.board[7][0]).toBe('wR');
      expect(s.board[6][4]).toBe('wP');
      expect(s.board[4][4]).toBeNull();
      expect(s.player).toBe('w');
      expect(s.castling).toEqual({ wk: true, wq: true, bk: true, bq: true });
      expect(boardToFEN(s.board)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
      expect(s.history).toHaveLength(1); // seeded with the start position
    });

    it('round-trips a midgame FEN (ep target included)', () => {
      // After 1. e4 d5: black just played d7-d5, ep target d6.
      const s = parseFEN('r1bqk1nr/ppp1pppp/2n2n2/3p4/3P4/5N2/PPP1PPPP/R1BQKB1R w KQkq d6 0 3');
      expect(s.enPassant).toEqual([2, 3]); // d6 → row 2, col 3
      const back = parseFEN(toFEN(s));
      expect(back.enPassant).toEqual(s.enPassant);
      expect(back.castling).toEqual(s.castling);
      expect(back.player).toBe('w');
      expect(back.halfmove).toBe(0);
      expect(boardToFEN(back.board)).toBe(boardToFEN(s.board));
    });

    it('rejects malformed FENs', () => {
      expect(() => parseFEN('garbage')).toThrow();
      expect(() => parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1')).toThrow();
      expect(() => parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq z9 0 1')).toThrow();
    });
  });

  describe('move generation', () => {
    it('the starting position has 20 legal moves (16 pawns + 4 knights; castling is blocked by the knights)', () => {
      const s = initialState();
      expect(legalMoves(s).length).toBe(20);
    });

    it('generates both castling moves when the path is clear', () => {
      // Kings + rooks only: both white castles are available.
      const s = parseFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
      const castles = legalMoves(s).filter((m) => m.castling);
      expect(castles).toHaveLength(2);
      expect(castles.map((m) => m.to)).toEqual(
        expect.arrayContaining([
          [7, 6],
          [7, 2],
        ]),
      );
    });

    it('walks the rook on castling and clears both white rights', () => {
      const s = parseFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
      const m = findMove(s, [7, 4], [7, 6])!; // O-O: king e1→g1, rook h1→f1
      const after = applyMove(s, m);
      expect(after.board[7][6]).toBe('wK'); // g1 = king
      expect(after.board[7][5]).toBe('wR'); // f1 = rook
      expect(after.board[7][4]).toBeNull(); // e1 vacated
      expect(after.board[7][7]).toBeNull(); // h1 vacated
      expect(after.castling.wk).toBe(false);
      expect(after.castling.wq).toBe(false); // moving the king loses both rights
    });

    it('capturing a home rook drops only that side’s right', () => {
      // White rook a4 captures the black queenside rook on a8.
      const s = parseFEN('r3k2r/8/8/8/R7/8/8/R3K2R w KQkq - 0 1');
      const m = findMove(s, [4, 0], [0, 0])!; // Ra4xa8
      const after = applyMove(s, m);
      expect(after.board[0][0]).toBe('wR');
      expect(after.castling.bq).toBe(false); // a8 no longer holds a black rook
      expect(after.castling.bk).toBe(true); // h8 rook is still home
      expect(after.castling.wk).toBe(true); // white home rooks never moved
      expect(after.castling.wq).toBe(true);
    });

    it('generates en passant and removes the captured pawn', () => {
      // Black just pushed d7-d5 (ep target d6); the white pawn on e5
      // captures en passant onto d6, removing the black d-pawn.
      const s = parseFEN('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
      const ep = findMove(s, [3, 4], [2, 3]);
      expect(ep?.enPassant).toBe(true);
      const after = applyMove(s, ep!);
      expect(after.board[2][3]).toBe('wP'); // landed on d6
      expect(after.board[3][3]).toBeNull(); // the black d-pawn is gone
    });

    it('marks promotion on the last rank', () => {
      const s = parseFEN('8/P7/8/8/8/8/8/4K2k w - - 0 1');
      const m = findMove(s, [1, 0], [0, 0])!;
      expect(m.promotion).toBe(true);
      const after = applyMove(s, m);
      expect(after.board[0][0]).toBe('wQ');
    });

    it('filters king moves that stay in check', () => {
      // White king e1 is checked by the rook e8: the e-file is off-limits.
      const s = parseFEN('2k1r3/8/8/8/8/8/8/4K3 w - - 0 1');
      expect(inCheck(s.board, 'w')).toBe(true);
      expect(findMove(s, [7, 4], [6, 4])).toBeUndefined(); // e2 stays on the e-file
      expect(findMove(s, [7, 4], [7, 3])).toBeDefined(); // d1 escapes
    });
  });

  describe('check / mate / stalemate', () => {
    it('detects check', () => {
      const s = parseFEN('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
      expect(inCheck(s.board, 'b')).toBe(true); // white rook e1 eyes the 8th-rank king
    });

    it('ends fool’s mate as checkmate', () => {
      // After 1. f3 e5 2. g4 — black to play Qh4#.
      // Black: pawns a7-d7, f7-h7 (e7 vacated by e5); white: pawns a2-e2, h2,
      // plus f3 and g4. Qd8-h4 is open via the empty e7 square.
      const s = parseFEN('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2');
      const qh4 = findMove(s, [0, 3], [4, 7])!;
      expect(qh4).toBeDefined();
      expect(makeMove(s, qh4).status).toBe('mate');
    });

    it('detects stalemate reached by play', () => {
      // White Kf6 + Qf7; Kg6 walls in the black king on h8.
      // f6 = row 2 (8−6), col 5; g6 = row 2, col 6.
      const s = parseFEN('7k/5Q2/5K2/8/8/8/8/8 w - - 0 1');
      const kg6 = findMove(s, [2, 5], [2, 6])!; // Kf6 → g6
      const after = makeMove(s, kg6);
      expect(after.status).toBe('stalemate');
      expect(legalMoves(after).length).toBe(0);
      expect(inCheck(after.board, 'b')).toBe(false);
    });
  });

  describe('draws', () => {
    it('flags K vs K as insufficient material', () => {
      const s = parseFEN('8/8/8/8/8/8/8/4k2K w - - 0 1');
      expect(insufficientMaterial(s.board)).toBe(true);
    });

    it('flags K + N vs K as insufficient material', () => {
      const s = parseFEN('8/8/8/8/8/8/6N1/4k2K w - - 0 1');
      expect(insufficientMaterial(s.board)).toBe(true);
    });

    it('does not flag K + P vs K', () => {
      const s = parseFEN('8/8/8/8/8/8/7P/4k2K w - - 0 1');
      expect(insufficientMaterial(s.board)).toBe(false);
    });

    it('ends the game on the 50-move rule', () => {
      const s = parseFEN('4k3/8/8/8/8/8/8/4K3 w - - 99 80');
      const m = findMove(s, [7, 4], [7, 3])!; // Kd1 — a quiet king move
      expect(makeMove(s, m).status).toBe('fifty');
    });

    it('ends the game on threefold repetition', () => {
      let st = initialState();
      // 1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 — start position a 3rd time
      // (the g1/g8 knights shuffle home; castling rights never change, so the
      // position key repeats exactly).
      const seq: [number, number, number, number][] = [
        [7, 6, 5, 5], // Nf3
        [0, 6, 2, 5], // ...Nf6
        [5, 5, 7, 6], // Ng1
        [2, 5, 0, 6], // ...Ng8
        [7, 6, 5, 5], // Nf3
        [0, 6, 2, 5], // ...Nf6
        [5, 5, 7, 6], // Ng1
        [2, 5, 0, 6], // ...Ng8
      ];
      for (const [fr, fc, tr, tc] of seq) {
        const m = legalMoves(st).find(
          (mv) => mv.from[0] === fr && mv.from[1] === fc && mv.to[0] === tr && mv.to[1] === tc,
        );
        expect(m, `expected move ${fr},${fc} → ${tr},${tc}`).toBeDefined();
        st = makeMove(st, m!);
      }
      expect(st.status).toBe('repetition');
    });
  });

  describe('AI', () => {
    it('finds mate in 1', () => {
      // White Re6 + Kg6 vs Kh8: Re8# is mate (8th rank + king cover).
      const s = parseFEN('7k/8/4R1K1/8/8/8/8/8 w - - 0 1');
      s.rng = mulberry32(1);
      const m = bestMove(s, 'hard', 0)!;
      expect(m.to).toEqual([0, 4]); // e8
      expect(makeMove(s, m).status).toBe('mate');
    });

    it('captures an undefended queen', () => {
      const s = parseFEN('4k3/8/8/3q4/8/8/3R3K/8 w - - 0 1');
      s.rng = mulberry32(1);
      const m = bestMove(s, 'medium', 0)!;
      expect(m.from).toEqual([6, 3]); // the rook
      expect(m.to).toEqual([3, 3]); // the queen's square
    });

    it('easy tier is random but deterministic with a seeded RNG', () => {
      const ma = bestMove(initialState(), 'easy', 0)!;
      const mb = bestMove(initialState(), 'easy', 0)!;
      expect(ma.from).toEqual(mb.from);
      expect(ma.to).toEqual(mb.to);
    });

    it('never plays a move that leaves the king in check', () => {
      // White must escape the check from the rook e8.
      const s = parseFEN('2k1r3/8/8/8/8/8/8/4K3 w - - 0 1');
      s.rng = mulberry32(1);
      const m = bestMove(s, 'medium', 0)!;
      const after = makeMove(s, m);
      expect(inCheck(after.board, 'w')).toBe(false); // the white king is safe
      expect(legalMoves(after).length).toBeGreaterThan(0);
    });
  });

  describe('evaluation', () => {
    it('is positive for white when white is up a queen', () => {
      const s = parseFEN('4k3/8/8/8/8/8/Q5K1/8 w - - 0 1');
      expect(materialAdvantage(s.board, 'w')).toBeGreaterThan(800);
      expect(evaluate(s.board, 'w')).toBeGreaterThan(0);
      expect(evaluate(s.board, 'b')).toBeLessThan(0);
    });
  });

  describe('findKing', () => {
    it('locates both kings', () => {
      const s = parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      expect(findKing(s.board, 'w')).toEqual([7, 4]);
      expect(findKing(s.board, 'b')).toEqual([0, 4]);
    });
  });

  describe('scoring', () => {
    // White queen on d5, nothing else except the two kings.
    const board: Board = [
      ['bK', null, null, null, null, null, null, null],
      [null, null, null, null, 'wQ', null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, 'wK', null, null, null],
    ];

    it('a draw always earns the draw score, from any perspective', () => {
      for (const p of ['w', 'b'] as const) {
        expect(computeChessScore(board, 'hard', null, p)).toBe(CHESS_DRAW_SCORE);
      }
    });

    it('a win by the perspective side earns base + material margin', () => {
      // White won, and is up a queen → margin = 900.
      expect(computeChessScore(board, 'easy', 'w', 'w')).toBe(CHESS_WIN_SCORE.easy + 900);
      expect(computeChessScore(board, 'hard', 'w', 'w')).toBe(CHESS_WIN_SCORE.hard + 900);
    });

    it('a win by the other side earns 0 for the perspective side', () => {
      // Black won; the score recorded from White's view is 0.
      expect(computeChessScore(board, 'easy', 'b', 'w')).toBe(0);
      // …and from Black's view it is the base (the margin is from b's view,
      // which is negative here, so it is floored at the base).
      expect(computeChessScore(board, 'easy', 'b', 'b')).toBe(CHESS_WIN_SCORE.easy);
    });
  });
});
