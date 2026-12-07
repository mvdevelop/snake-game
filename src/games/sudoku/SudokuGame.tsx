import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameShell } from '@ui/layout/GameShell';
import { Button } from '@ui/elements/Button';
import { useGameStore } from '@core/state/gameStore';
import type { ScoreEntry } from '@core/types';
import {
  CLUE_TARGETS,
  DIFFICULTIES,
  computeScore,
  conflictIndices,
  createPuzzle,
  hintFor,
  isSolved,
  toCoords,
  toIndex,
  type Difficulty,
  type SudokuBoard,
} from './sudokuLogic';
import './sudoku.css';

const MAX_HINTS = 3;
const HINT_SHORTCUT = 'h';

interface SudokuGameProps {
  /** Optional override of the difficulty (defaults to 'easy'). */
  defaultDifficulty?: Difficulty;
}

/**
 * Sudoku, rendered in the DOM (turn-based → semantic grid + a11y).
 *
 * - Difficulty selector regenerates a unique-solution puzzle.
 * - Cell selection + keyboard (arrows / 1-9 / 0·Del) and mouse input.
 * - Mobile number pad, 3 hints, undo/redo, timer, pause, conflict highlight.
 * - On completion the score (base − time − hints) is recorded to the store.
 */
export const SudokuGame: React.FC<SudokuGameProps> = ({ defaultDifficulty = 'easy' }) => {
  const recordGame = useGameStore((s) => s.recordGame);
  const highScore = useGameStore((s) => s.highScores['sudoku'] ?? 0);

  const [difficulty, setDifficulty] = useState<Difficulty>(defaultDifficulty);
  const [givens, setGivens] = useState<SudokuBoard>(() => createPuzzle(difficulty));
  const [board, setBoard] = useState<SudokuBoard>(() => givens.map((r) => [...r]));
  const [selected, setSelected] = useState<number | null>(null);

  const [undoStack, setUndoStack] = useState<SudokuBoard[]>([]);
  const [redoStack, setRedoStack] = useState<SudokuBoard[]>([]);

  const [hintsLeft, setHintsLeft] = useState(MAX_HINTS);
  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoCheck, setAutoCheck] = useState(true);

  const solvedRef = useRef(false);
  const boardRef = useRef(board);
  boardRef.current = board;
  const givensRef = useRef(givens);
  givensRef.current = givens;

  const solved = useMemo(() => isSolved(board), [board]);
  const conflicts = useMemo(
    () => (autoCheck ? conflictIndices(board) : new Set<number>()),
    [board, autoCheck],
  );

  // ---- Regenerate the puzzle when the difficulty changes. ----
  const newPuzzle = useCallback((d: Difficulty) => {
    const puzzle = createPuzzle(d);
    setGivens(puzzle);
    setBoard(puzzle.map((r) => [...r]));
    setSelected(null);
    setUndoStack([]);
    setRedoStack([]);
    setHintsLeft(MAX_HINTS);
    setSeconds(0);
    setPaused(false);
    solvedRef.current = false;
  }, []);

  useEffect(() => {
    newPuzzle(difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty]);

  // ---- Timer: ticks every second while playing and not paused/solved. ----
  useEffect(() => {
    if (paused || solved) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [paused, solved]);

  // ---- Persist the score once when the puzzle is completed. ----
  useEffect(() => {
    if (solved && !solvedRef.current) {
      solvedRef.current = true;
      const entry: ScoreEntry = {
        player: 'Você',
        score: computeScore(difficulty, seconds, MAX_HINTS - hintsLeft),
        date: new Date().toISOString().split('T')[0],
      };
      void recordGame('sudoku', entry);
    }
  }, [solved, difficulty, seconds, hintsLeft, recordGame]);

  const finalScore = solved ? computeScore(difficulty, seconds, MAX_HINTS - hintsLeft) : 0;

  // ---- Cell mutation (records undo history). ----
  const placeValue = useCallback((index: number, value: number) => {
    const g = givensRef.current;
    const { row, col } = toCoords(index);
    if (g[row][col] !== 0) return; // givens are locked
    setBoard((prev) => {
      setUndoStack((h) => [...h, prev]);
      setRedoStack([]);
      const next = prev.map((r) => [...r]);
      next[row][col] = value;
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setUndoStack((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setBoard((cur) => {
        setRedoStack((r) => [...r, cur]);
        return prev;
      });
      return h.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setBoard((cur) => {
        setUndoStack((h) => [...h, cur]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  const applyHint = useCallback(() => {
    if (hintsLeft <= 0 || solved) return;
    const h = hintFor(boardRef.current);
    if (!h) return;
    placeValue(h.index, h.value);
    setSelected(h.index);
    setHintsLeft((n) => n - 1);
  }, [hintsLeft, solved, placeValue]);

  const moveSelection = useCallback((deltaRow: number, deltaCol: number) => {
    setSelected((sel) => {
      if (sel === null) return 0;
      const { row, col } = toCoords(sel);
      const r = (row + deltaRow + 9) % 9;
      const c = (col + deltaCol + 9) % 9;
      return toIndex(r, c);
    });
  }, []);

  // ---- Keyboard control (attached to the focused grid). ----
  const onGridKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (solved) return;
      const key = e.key;

      if (key === 'ArrowUp') {
        e.preventDefault();
        moveSelection(-1, 0);
        return;
      }
      if (key === 'ArrowDown') {
        e.preventDefault();
        moveSelection(1, 0);
        return;
      }
      if (key === 'ArrowLeft') {
        e.preventDefault();
        moveSelection(0, -1);
        return;
      }
      if (key === 'ArrowRight') {
        e.preventDefault();
        moveSelection(0, 1);
        return;
      }
      if (key === 'Backspace' || key === 'Delete' || key === '0') {
        e.preventDefault();
        if (selected !== null) placeValue(selected, 0);
        return;
      }
      if (key.toLowerCase() === HINT_SHORTCUT) {
        e.preventDefault();
        applyHint();
        return;
      }
      if (key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      const digit = Number(key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= 9) {
        if (selected !== null) placeValue(selected, digit);
      }
    },
    [solved, selected, moveSelection, placeValue, applyHint, undo, redo],
  );

  const currentBest = Math.max(highScore, finalScore);

  return (
    <GameShell
      title="Sudoku"
      icon="🔢"
      score={finalScore}
      highScore={currentBest}
      showVirtualPad={false}
    >
      <div className="sudoku-wrap">
        {/* Difficulty + timer */}
        <div className="sudoku-toolbar">
          <div className="sudoku-difficulty" role="group" aria-label="Dificuldade">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                className={d === difficulty ? 'sudoku-diff sudoku-diff--active' : 'sudoku-diff'}
                onClick={() => setDifficulty(d)}
              >
                {d === 'easy' ? 'Fácil' : d === 'medium' ? 'Médio' : 'Difícil'}
              </button>
            ))}
          </div>

          <div className="sudoku-timer" aria-label="Tempo decorrido">
            {formatTime(seconds)}
          </div>
        </div>

        <div className="sudoku-board-area">
          <div
            className="sudoku-board"
            role="grid"
            aria-label={`Tabuleiro de Sudoku, ${CLUE_TARGETS[difficulty]} pistas`}
            tabIndex={0}
            onKeyDown={onGridKeyDown}
          >
            {board.map((row, r) => (
              <div key={r} className="sudoku-row" role="row">
                {row.map((value, c) => {
                  const index = toIndex(r, c);
                  const isGiven = givens[r][c] !== 0;
                  const isSelected = selected === index;
                  const isError = conflicts.has(index) && value !== 0;
                  const classes = [
                    'sudoku-cell',
                    isGiven ? 'sudoku-cell--given' : '',
                    isSelected ? 'sudoku-cell--selected' : '',
                    isError ? 'sudoku-cell--error' : '',
                    boxClass(r, c),
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      key={c}
                      type="button"
                      role="gridcell"
                      aria-label={`Célula ${r + 1},${c + 1}${value ? `, valor ${value}` : ', vazia'}`}
                      aria-selected={isSelected}
                      className={classes}
                      onClick={() => {
                        setSelected(index);
                        if (!isGiven) placeValue(index, 0);
                      }}
                    >
                      {value !== 0 ? value : ''}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {solved && (
            <div className="sudoku-overlay" role="status">
              <h2 className="sudoku-overlay__title">Resolvido! 🎉</h2>
              <p className="sudoku-overlay__text">
                {formatTime(seconds)} · {MAX_HINTS - hintsLeft} dicas · {finalScore} pts
              </p>
              <Button variant="primary" pill onClick={() => newPuzzle(difficulty)}>
                Novo Sudoku
              </Button>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="sudoku-controls">
          <div className="sudoku-numpad" role="group" aria-label="Teclado numérico">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button
                key={n}
                type="button"
                className="sudoku-num"
                onClick={() => selected !== null && placeValue(selected, n)}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              className="sudoku-num sudoku-num--tool"
              onClick={() => selected !== null && placeValue(selected, 0)}
              aria-label="Apagar"
            >
              ⌫
            </button>
          </div>

          <div className="sudoku-actions">
            <button
              type="button"
              className="sudoku-action"
              onClick={undo}
              disabled={undoStack.length === 0}
              aria-label="Desfazer"
            >
              ↶ Desfazer
            </button>
            <button
              type="button"
              className="sudoku-action"
              onClick={redo}
              disabled={redoStack.length === 0}
              aria-label="Refazer"
            >
              ↷ Refazer
            </button>
            <button
              type="button"
              className="sudoku-action"
              onClick={applyHint}
              disabled={hintsLeft === 0 || solved}
            >
              💡 Dica ({hintsLeft})
            </button>
            <button
              type="button"
              className="sudoku-action"
              onClick={() => setPaused((p) => !p)}
              disabled={solved}
              aria-pressed={paused}
            >
              {paused ? '▶ Continuar' : '⏸ Pausar'}
            </button>
          </div>

          <label className="sudoku-toggle">
            <input
              type="checkbox"
              checked={autoCheck}
              onChange={(e) => setAutoCheck(e.target.checked)}
            />
            Destacar erros
          </label>
        </div>
      </div>
    </GameShell>
  );
};

/** Adds a class marking the 3×3 box boundary (for thicker borders). */
function boxClass(row: number, col: number): string {
  if (row % 3 === 2) return 'sudoku-cell--box-bottom';
  if (col % 3 === 2) return 'sudoku-cell--box-right';
  return '';
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
