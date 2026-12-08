import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell } from '@ui/layout/GameShell';
import { Button } from '@ui/elements/Button';
import { useGameStore } from '@core/state/gameStore';
import type { ScoreEntry } from '@core/types';
import {
  bestMove,
  CHESS_DRAW_SCORE,
  computeChessScore,
  createChessState,
  findKing,
  inCheck,
  legalMoves,
  makeMove,
  materialAdvantage,
  type Board,
  type ChessState,
  type Color,
  type Difficulty,
} from './chessLogic';
import './chess.css';

/** Unicode solid glyphs shared by both colours (CSS shades them). */
const GLYPHS: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };

const PIECE_NAMES_PT: Record<string, string> = {
  K: 'rei',
  Q: 'rainha',
  R: 'torre',
  B: 'bispo',
  N: 'cavalo',
  P: 'peão',
};

const FILES = 'abcdefgh';

/** Pieces each side starts with (for the "captured" readout). */
const START_COUNT: Record<string, number> = { Q: 1, R: 2, B: 2, N: 2, P: 8 };

type Opponent = 'ai' | '2p';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];
const DIFF_LABEL: Record<Difficulty, string> = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil' };

/** Human-readable result for each draw status. */
const DRAW_LABEL: Record<string, string> = {
  stalemate: 'empate por afogamento',
  fifty: 'empate pela regra dos 50 lances',
  insufficient: 'empate por material insuficiente',
  repetition: 'empate por repetição tripla',
};

/** Glyphs of the pieces `color` has LOST (i.e. captured by the opponent). */
function capturedByOpponent(board: Board, color: Color): string[] {
  const onBoard: Record<string, number> = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
  for (const p of board.flat()) {
    if (p !== null && p[0] === color) onBoard[p[1]] = (onBoard[p[1]] ?? 0) + 1;
  }
  const out: string[] = [];
  for (const t of ['Q', 'R', 'B', 'N', 'P']) {
    const lost = START_COUNT[t] - (onBoard[t] ?? 0);
    for (let i = 0; i < lost; i++) out.push(t);
  }
  return out;
}

/**
 * Xadrez, rendered in the DOM (turn-based → semantic grid + a11y), following
 * the hub's architecture:
 *
 *  - pure engine in `chessLogic.ts` (legal moves, castling, en passant,
 *    promotion, mate/stalemate/draw detection, negamax α-β + quiescence AI)
 *  - two ways to play: vs the IA (with difficulty + your colour) or two
 *    players on the same screen
 *  - undo (two plies vs the IA, one in 2P), move highlights, captured
 *    pieces and the material margin
 *  - on game end the score (difficulty base + material, or the draw score)
 *    is recorded to the store
 */
export const ChessGame: React.FC = () => {
  const recordGame = useGameStore((s) => s.recordGame);
  const highScore = useGameStore((s) => s.highScores['chess'] ?? 0);

  const [opponent, setOpponent] = useState<Opponent>('ai');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  /** The human's colour (AI mode only). */
  const [color, setColor] = useState<Color>('w');

  /** Run history: index 0 is the initial position; the last entry is `game`. */
  const [run, setRun] = useState<ChessState[]>(() => [createChessState()]);
  const [runId, setRunId] = useState(0);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [thinking, setThinking] = useState(false);
  /** runId of the last recorded run (-1 = none yet). */
  const recordedRef = useRef(-1);

  const game = run[run.length - 1];

  // ---- Derived state ----
  const ended = game.status !== 'playing';
  const winner: Color | null =
    game.status === 'mate' && game.lastMove ? (game.lastMove.piece[0] as Color) : null;

  const moves = useMemo(() => (game.status === 'playing' ? legalMoves(game) : []), [game]);
  const dest = useMemo(() => new Set(moves.map((m) => m.to[0] * 8 + m.to[1])), [moves]);

  const checked = !ended && inCheck(game.board, game.player);
  const checkedKing = checked ? findKing(game.board, game.player) : null;

  /**
   * The score recorded when the run ends (0 while playing). In AI mode it is
   * from the human's colour; in 2P mode it credits the winning side (or
   * either side on a draw).
   */
  const perspective: Color = winner === null ? 'w' : opponent === 'ai' ? color : winner;
  const finalScore = ended
    ? computeChessScore(game.board, opponent === 'ai' ? difficulty : 'medium', winner, perspective)
    : 0;

  // ---- New game / config changes reset the run ----
  const newGame = useCallback(() => {
    setRun([createChessState()]);
    setRunId((id) => id + 1);
    setSelected(null);
    setThinking(false);
  }, []);

  useEffect(() => {
    newGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opponent, difficulty, color]);

  // ---- AI reply (the engine plays the opposite colour) ----
  useEffect(() => {
    if (opponent !== 'ai' || game.status !== 'playing' || game.player === color) return;
    setThinking(true);
    const timer = setTimeout(() => {
      const m = bestMove(game, difficulty);
      if (m) setRun((r) => [...r, makeMove(r[r.length - 1], m)]);
      setThinking(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [game, opponent, difficulty, color]);

  // ---- Persist the score once per finished run ----
  useEffect(() => {
    if (!ended || recordedRef.current === runId) return;
    recordedRef.current = runId;
    const entry: ScoreEntry = {
      player: 'Você',
      score: finalScore,
      date: new Date().toISOString().split('T')[0],
    };
    void recordGame('chess', entry);
  }, [ended, runId, finalScore, recordGame]);

  // ---- Interaction ----
  const onSquare = useCallback(
    (r: number, c: number) => {
      if (thinking || ended) return;
      if (opponent === 'ai' && game.player !== color) return;
      const piece = game.board[r][c];

      if (selected) {
        if (selected[0] === r && selected[1] === c) {
          setSelected(null);
          return;
        }
        if (piece && piece[0] === game.player) {
          setSelected([r, c]); // switch the selection
          return;
        }
        const m = moves.find(
          (mv) =>
            mv.from[0] === selected[0] &&
            mv.from[1] === selected[1] &&
            mv.to[0] === r &&
            mv.to[1] === c,
        );
        if (m) {
          setRun((rr) => [...rr, makeMove(rr[rr.length - 1], m)]);
          setSelected(null);
        } else {
          setSelected(null);
        }
        return;
      }
      if (piece && piece[0] === game.player) setSelected([r, c]);
    },
    [thinking, ended, opponent, game, color, selected, moves],
  );

  /** Undo one full exchange (2 plies vs the IA, 1 in 2P). */
  const undo = useCallback(() => {
    const n = opponent === 'ai' ? 2 : 1;
    setRun((r) => (r.length > n ? r.slice(0, r.length - n) : r));
    setSelected(null);
  }, [opponent]);

  const canUndo = !thinking && run.length > (opponent === 'ai' ? 2 : 1);

  // ---- Board presentation ----
  const flip = opponent === 'ai' && color === 'b';
  const order = flip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const lastFrom = game.lastMove ? game.lastMove.from[0] * 8 + game.lastMove.from[1] : -1;
  const lastTo = game.lastMove ? game.lastMove.to[0] * 8 + game.lastMove.to[1] : -1;

  const diff = materialAdvantage(game.board, 'w');
  const capturedW = capturedByOpponent(game.board, 'w'); // white lost
  const capturedB = capturedByOpponent(game.board, 'b'); // black lost

  const turnLabel =
    opponent === 'ai'
      ? thinking
        ? 'A IA está pensando…'
        : game.player === color
          ? 'Sua vez'
          : 'Vez da IA'
      : game.player === 'w'
        ? 'Vez das brancas'
        : 'Vez das pretas';

  const resultLabel = ended
    ? winner
      ? `${winner === 'w' ? 'Brancas' : 'Pretas'} vencem`
      : DRAW_LABEL[game.status]
    : null;

  const currentBest = Math.max(highScore, finalScore);

  return (
    <GameShell
      title="Xadrez"
      icon="♞"
      score={finalScore}
      highScore={currentBest}
      showVirtualPad={false}
      stats={[
        { label: 'Resultado', value: resultLabel ?? (game.player === 'w' ? 'Brancas' : 'Pretas') },
        { label: 'Lances', value: run.length - 1 },
      ]}
    >
      <div className="chess-wrap">
        {/* Mode / difficulty / colour */}
        <div className="chess-toolbar">
          <div className="chess-seg" role="group" aria-label="Oponente">
            <button
              type="button"
              className={
                opponent === 'ai' ? 'chess-seg__btn chess-seg__btn--active' : 'chess-seg__btn'
              }
              onClick={() => setOpponent('ai')}
            >
              IA
            </button>
            <button
              type="button"
              className={
                opponent === '2p' ? 'chess-seg__btn chess-seg__btn--active' : 'chess-seg__btn'
              }
              onClick={() => setOpponent('2p')}
            >
              2 Jogadores
            </button>
          </div>

          {opponent === 'ai' && (
            <>
              <div className="chess-seg" role="group" aria-label="Dificuldade">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={
                      difficulty === d ? 'chess-seg__btn chess-seg__btn--active' : 'chess-seg__btn'
                    }
                    onClick={() => setDifficulty(d)}
                  >
                    {DIFF_LABEL[d]}
                  </button>
                ))}
              </div>

              <div className="chess-seg" role="group" aria-label="Sua cor">
                <button
                  type="button"
                  className={
                    color === 'w' ? 'chess-seg__btn chess-seg__btn--active' : 'chess-seg__btn'
                  }
                  onClick={() => setColor('w')}
                >
                  Brancas
                </button>
                <button
                  type="button"
                  className={
                    color === 'b' ? 'chess-seg__btn chess-seg__btn--active' : 'chess-seg__btn'
                  }
                  onClick={() => setColor('b')}
                >
                  Pretas
                </button>
              </div>
            </>
          )}
        </div>

        {/* Turn / check / material readout */}
        <div className="chess-status">
          <span className="chess-status__turn" role="status">
            {turnLabel}
            {checked && ' · Xeque!'}
          </span>
          <span className="chess-status__material" aria-label="Diferença de material">
            {diff === 0
              ? 'material igual'
              : `${diff > 0 ? 'Brancas' : 'Pretas'} +${Math.abs(diff)}`}
          </span>
        </div>

        {/* Board */}
        <div className="chess-board-area">
          <div className="chess-board" role="group" aria-label="Tabuleiro de xadrez, 8 por 8">
            {order.map((r) =>
              order.map((c) => {
                const p = game.board[r][c];
                const key = r * 8 + c;
                const isLight = (r + c) % 2 === 0;
                const classes = [
                  'chess-square',
                  isLight ? 'chess-square--light' : 'chess-square--dark',
                  lastFrom === key || lastTo === key ? 'chess-square--last' : '',
                  selected && selected[0] === r && selected[1] === c
                    ? 'chess-square--selected'
                    : '',
                  checkedKing && checkedKing[0] === r && checkedKing[1] === c
                    ? 'chess-square--checked'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                const isDest = dest.has(key);
                const isCapture = isDest && p !== null;

                return (
                  <button
                    key={key}
                    type="button"
                    className={classes}
                    onClick={() => onSquare(r, c)}
                    aria-label={`${FILES[c]}${8 - r}${
                      p
                        ? `, ${p[0] === 'w' ? 'branca' : 'preta'}, ${PIECE_NAMES_PT[p[1]]}`
                        : ', vazia'
                    }`}
                  >
                    {p && (
                      <span
                        className={
                          p[0] === 'w' ? 'chess-piece chess-piece--w' : 'chess-piece chess-piece--b'
                        }
                        aria-hidden="true"
                      >
                        {GLYPHS[p[1]]}
                      </span>
                    )}
                    {isDest && (
                      <span
                        className={isCapture ? 'chess-dest chess-dest--capture' : 'chess-dest'}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              }),
            )}

            {ended && (
              <div className="chess-overlay" role="status">
                <h2 className="chess-overlay__title">{winner ? 'Xeque-mate!' : 'Empate'}</h2>
                <p className="chess-overlay__text">
                  {winner
                    ? `${winner === 'w' ? 'Brancas' : 'Pretas'} vencem a partida.`
                    : DRAW_LABEL[game.status]}
                </p>
                <p className="chess-overlay__score">
                  {finalScore} pts
                  {winner === null ? ` (empate: ${CHESS_DRAW_SCORE} pts)` : ''}
                </p>
                <Button variant="primary" pill onClick={newGame}>
                  Jogar novamente
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Captured pieces */}
        <div className="chess-captured" aria-label="Peças capturadas">
          <div className="chess-captured__row">
            <span className="chess-captured__label">Brancas</span>
            <span className="chess-captured__glyphs chess-piece--w" aria-hidden="true">
              {capturedW.length > 0 ? capturedW.map((t) => GLYPHS[t]).join('') : '—'}
            </span>
          </div>
          <div className="chess-captured__row">
            <span className="chess-captured__label">Pretas</span>
            <span className="chess-captured__glyphs chess-piece--b" aria-hidden="true">
              {capturedB.length > 0 ? capturedB.map((t) => GLYPHS[t]).join('') : '—'}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="chess-actions">
          <button
            type="button"
            className="chess-action"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Desfazer lance"
          >
            ↶ Desfazer
          </button>
          <Button variant="secondary" pill onClick={newGame}>
            Nova partida
          </Button>
        </div>
      </div>
    </GameShell>
  );
};
