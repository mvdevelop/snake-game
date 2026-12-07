import React, { useEffect, useRef, useState } from 'react';
import { GameShell } from '@ui/layout/GameShell';
import { Button } from '@ui/elements/Button';
import { useGameLoop } from '@core/hooks/useGameLoop';
import { InputManager } from '@core/input/InputManager';
import { useGameStore } from '@core/state/gameStore';
import type { Direction, ScoreEntry } from '@core/types';
import {
  COLS,
  ROWS,
  createTetrisGame,
  hardDrop,
  holdPiece,
  intervalForLevel,
  move,
  PIECE_COLORS,
  pieceCells,
  rotate,
  ROTATION_STATES,
  softDrop,
  startGame,
  tickGravity,
  ghostOffset,
  type Tetromino,
  type TetrisState,
} from './tetrisLogic';
import './tetris.css';

// ---- Canvas layout constants ----
const CELL = 30;
const PANEL_X = 320;
const PANEL_W = 140;
const CANVAS_W = PANEL_X + PANEL_W;
const CANVAS_H = ROWS * CELL;

/** Fill one cell with a bevel look. */
function fillCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  type: Tetromino,
) {
  ctx.fillStyle = PIECE_COLORS[type];
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
}

/** Panel background for the side boxes. */
function panelBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** Draw a piece (rotation 0) centred inside a box. */
function drawMini(
  ctx: CanvasRenderingContext2D,
  type: Tetromino | null,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
) {
  if (!type) return;
  const m = 22; // mini cell size
  const cells = ROTATION_STATES[type][0];
  const minR = Math.min(...cells.map((c) => c[0]));
  const maxR = Math.max(...cells.map((c) => c[0]));
  const minC = Math.min(...cells.map((c) => c[1]));
  const maxC = Math.max(...cells.map((c) => c[1]));
  const ox = x + (boxW - (maxC - minC + 1) * m) / 2;
  const oy = y + (boxH - (maxR - minR + 1) * m) / 2;
  for (const [r, c] of cells) {
    fillCell(ctx, ox + (c - minC) * m, oy + (r - minR) * m, m, type);
  }
}

/**
 * Tetris, rendered on a `<canvas>` (main grid + hold/next panel).
 * Driven by the shared core: `useGameLoop` for level-scaled gravity,
 * `InputManager` for keyboard + virtual controls, and the global store
 * for the high score.
 */
export const TetrisGame: React.FC = () => {
  const recordGame = useGameStore((s) => s.recordGame);
  const highScore = useGameStore((s) => s.highScores['tetris'] ?? 0);

  const [state, setState] = useState<TetrisState>(() => createTetrisGame());
  const [paused, setPaused] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<InputManager | null>(null);
  const reportedRef = useRef(false);

  // --- Unified input: arrows move/soft-drop, z/x rotate, space hard-drops,
  //     c holds, p/escape pauses. The virtual D-pad forwards its directions.
  useEffect(() => {
    const input = new InputManager({
      mode: 'realtime',
      reverseGuard: false,
      extraKeyMap: {
        z: 'rotateCw',
        Z: 'rotateCw',
        x: 'rotateCcw',
        X: 'rotateCcw',
        ' ': 'hardDrop',
        c: 'hold',
        C: 'hold',
        p: 'pause',
        P: 'pause',
        Escape: 'pause',
      },
    });
    inputRef.current = input;
    const unsubscribe = input.subscribe(({ action }) => handleActionRef.current(action));
    return () => {
      unsubscribe();
      input.destroy();
    };
  }, []);

  const handleAction = (action: string) => {
    if (action === 'pause') {
      if (stateRef.current.status !== 'gameover') setPaused((p) => !p);
      return;
    }
    const s = stateRef.current;
    if (s.status === 'gameover') return;

    let next: TetrisState | null = null;
    switch (action) {
      case 'left':
        next = move(s, -1, 0);
        break;
      case 'right':
        next = move(s, 1, 0);
        break;
      case 'down':
        next = softDrop(s);
        break;
      case 'up':
      case 'rotateCw':
        next = rotate(s, 'cw');
        break;
      case 'rotateCcw':
        next = rotate(s, 'ccw');
        break;
      case 'hardDrop':
        next = hardDrop(s);
        break;
      case 'hold':
        next = holdPiece(s);
        break;
      default:
        return;
    }
    if (next === null) return; // illegal move — keep state
    setState(s.status === 'idle' ? startGame(next) : next);
  };

  // Ref so the stable subscription above always calls the latest handler.
  const handleActionRef = useRef(handleAction);
  handleActionRef.current = handleAction;

  /** Virtual D-pad → tetris actions (up = rotate). */
  const handleDirection = (dir: Direction) => {
    if (dir === 'UP') handleAction('rotateCw');
    else handleAction(dir.toLowerCase());
  };

  // --- Gravity loop, cadence follows the level. ---
  const playing = state.status === 'playing';
  useGameLoop({
    tick: () => {
      const s = stateRef.current;
      if (s.status !== 'playing' || paused) return;
      setState(tickGravity(s));
    },
    fpsLimit: intervalForLevel(state.level),
    enabled: playing,
    paused,
  });

  // --- Persist the score once per finished game. ---
  useEffect(() => {
    if (state.status !== 'gameover' || reportedRef.current) return;
    reportedRef.current = true;
    const entry: ScoreEntry = {
      player: 'Você',
      score: state.score,
      date: new Date().toISOString().split('T')[0],
    };
    void recordGame('tetris', entry);
  }, [state.status, state.score, recordGame]);

  // --- Draw board + side panel whenever state changes. ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle grid lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * CELL, 0);
      ctx.lineTo(c * CELL, ROWS * CELL);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL);
      ctx.lineTo(COLS * CELL, r * CELL);
      ctx.stroke();
    }

    // Locked cells.
    state.board.forEach((row, r) => {
      row.forEach((type, c) => {
        if (type) fillCell(ctx, c * CELL, r * CELL, CELL, type);
      });
    });

    const { current } = state;

    // Ghost piece (landing preview).
    const dy = ghostOffset(state);
    ctx.globalAlpha = 0.28;
    for (const [r, c] of pieceCells(current)) {
      const row = current.row + r + dy;
      const col = current.col + c;
      if (row >= 0) fillCell(ctx, col * CELL, row * CELL, CELL, current.type);
    }
    ctx.globalAlpha = 1;

    // Current piece.
    for (const [r, c] of pieceCells(current)) {
      const row = current.row + r;
      const col = current.col + c;
      if (row >= 0) fillCell(ctx, col * CELL, row * CELL, CELL, current.type);
    }

    // Side panel: hold + next.
    panelBox(ctx, PANEL_X, 10, PANEL_W, 110);
    drawMini(ctx, state.hold, PANEL_X, 10, PANEL_W, 110);
    ctx.fillStyle = 'var(--text-muted, #6b6b80)';
    ctx.font = '12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOLD', PANEL_X + PANEL_W / 2, 138);

    ctx.fillText('PRÓXIMO', PANEL_X + PANEL_W / 2, 158);
    state.nextQueue.slice(0, 3).forEach((type, i) => {
      const y = 170 + i * 140;
      panelBox(ctx, PANEL_X, y, PANEL_W, 130);
      drawMini(ctx, type, PANEL_X, y, PANEL_W, 130);
    });
  }, [state]);

  const restart = () => {
    reportedRef.current = false;
    setPaused(false);
    setState(createTetrisGame());
  };

  const currentBest = Math.max(highScore, state.score);

  return (
    <GameShell
      title="Tetris"
      icon="🧱"
      score={state.score}
      highScore={currentBest}
      stats={[
        { label: 'Nível', value: state.level },
        { label: 'Linhas', value: state.lines },
      ]}
      onDirectionChange={handleDirection}
    >
      <div className="tetris-arena">
        <canvas
          ref={canvasRef}
          className="tetris-canvas"
          width={CANVAS_W}
          height={CANVAS_H}
          role="img"
          aria-label="Tabuleiro do Tetris"
        />

        {state.status === 'idle' && !paused && (
          <div className="tetris-overlay">
            <h2 className="tetris-overlay__title">Tetris</h2>
            <p className="tetris-overlay__text">
              ← → mover · ↑/Z girar · X girar p/ esq. · ↓ drop suave · Espaço drop duro · C hold · P
              pausar
            </p>
          </div>
        )}

        {paused && state.status === 'playing' && (
          <div className="tetris-overlay">
            <h2 className="tetris-overlay__title">Pausado</h2>
            <p className="tetris-overlay__text">Pressione P para continuar.</p>
          </div>
        )}

        {state.status === 'gameover' && (
          <div className="tetris-overlay">
            <h2 className="tetris-overlay__title">Fim de jogo!</h2>
            <p className="tetris-overlay__text">
              {state.score > 0 ? `🎉 ${state.score} pontos.` : 'Tente novamente!'}
            </p>
            <Button variant="primary" pill onClick={restart}>
              Jogar novamente
            </Button>
          </div>
        )}
      </div>

      <div className="tetris-actions" aria-label="Controles do Tetris">
        <button type="button" onClick={() => handleAction('rotateCw')} aria-label="Girar">
          ↻
        </button>
        <button type="button" onClick={() => handleAction('hardDrop')} aria-label="Queda rápida">
          ⤓
        </button>
        <button type="button" onClick={() => handleAction('hold')} aria-label="Guardar peça">
          ⇄
        </button>
        <button
          type="button"
          onClick={() => handleAction('pause')}
          aria-label={paused ? 'Continuar' : 'Pausar'}
        >
          {paused ? '▶' : '⏸'}
        </button>
      </div>
    </GameShell>
  );
};
