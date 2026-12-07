import React, { useEffect, useRef, useState } from 'react';
import { GameShell } from '@ui/layout/GameShell';
import { Button } from '@ui/elements/Button';
import { useGameLoop } from '@core/hooks/useGameLoop';
import { InputManager } from '@core/input/InputManager';
import { useGameStore } from '@core/state/gameStore';
import type { Direction, ScoreEntry } from '@core/types';
import {
  BASE_INTERVAL_MS,
  createInitialState,
  headIndex,
  intervalForScore,
  occupiedCells,
  SNAKE_SIZE,
  step,
  type SnakeState,
} from './snakeLogic';
import './snake.css';

/**
 * Snake, rendered on a `<canvas>` driven by the shared core:
 *  - `useGameLoop` for frame-rate-independent ticks (cadence = speed)
 *  - `InputManager` for keyboard + swipe + virtual pad (input is queued,
 *    the loop consumes it — one move per tick, never two)
 *  - the global store (→ StorageService) for high scores
 *
 * The board is a fixed SNAKE_SIZE (20×20) logical grid; the canvas is
 * scaled in CSS so it stays square and responsive without re-rendering.
 */
export const SnakeGame: React.FC = () => {
  const recordGame = useGameStore((s) => s.recordGame);
  const highScore = useGameStore((s) => s.highScores['snake'] ?? 0);

  const [state, setState] = useState<SnakeState>(() => createInitialState(SNAKE_SIZE));
  const stateRef = useRef(state);
  stateRef.current = state;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<InputManager | null>(null);
  /** Most recent direction queued by input, consumed by the loop. */
  const pendingDirRef = useRef<Direction | null>(null);
  const reportedRef = useRef(false);

  // --- One InputManager for keyboard, swipe and the virtual D-pad. ---
  // Keyboard and swipe events are normalised and subscribed to here; the
  // virtual pad (in GameShell) calls `handleDirection` directly.
  useEffect(() => {
    const input = new InputManager({ lastDirection: 'RIGHT', mode: 'realtime' });
    inputRef.current = input;
    const unsubscribe = input.subscribe(({ direction }) => {
      if (direction) handleDirectionRef.current(direction);
    });
    return () => {
      unsubscribe();
      input.destroy();
    };
  }, []);

  const handleDirection = (dir: Direction) => {
    const s = stateRef.current;
    if (s.status === 'gameover') return;
    // Start the game on the first input; otherwise just queue the turn.
    if (s.status === 'idle') {
      pendingDirRef.current = dir;
      const result = step({ ...s, status: 'playing' }, dir);
      setState(result.state);
    } else {
      pendingDirRef.current = dir;
    }
  };

  // Ref so the (stable) subscription above always calls the latest handler.
  const handleDirectionRef = useRef(handleDirection);
  handleDirectionRef.current = handleDirection;

  // --- Game loop: one tick per game step, cadence follows the score. ---
  const interval = intervalForScore(state.score);
  useGameLoop({
    tick: () => {
      const s = stateRef.current;
      if (s.status !== 'playing') return;
      const dir = pendingDirRef.current; // Direction | null
      pendingDirRef.current = null;
      const result = step(s, dir ?? undefined);
      setState(result.state);
    },
    fpsLimit: interval,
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
    void recordGame('snake', entry);
  }, [state.status, state.score, recordGame]);

  // --- Draw the board to the canvas whenever state changes. ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cell = canvas.width / SNAKE_SIZE;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Food.
    const fx = (state.food.col * cell) | 0;
    const fy = (state.food.row * cell) | 0;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(fx, fy, cell, cell);

    // Body.
    ctx.fillStyle = '#22c55e';
    occupiedCells(state).forEach((idx) => {
      const x = (idx % SNAKE_SIZE) * cell;
      const y = Math.floor(idx / SNAKE_SIZE) * cell;
      ctx.fillRect(x, y, cell, cell);
    });

    // Head (brighter).
    const head = headIndex(state);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect((head % SNAKE_SIZE) * cell, Math.floor(head / SNAKE_SIZE) * cell, cell, cell);
  }, [state]);

  const restart = () => {
    reportedRef.current = false;
    pendingDirRef.current = null;
    inputRef.current?.setLastDirection('RIGHT');
    setState(createInitialState(SNAKE_SIZE));
  };

  const currentBest = Math.max(highScore, state.score);

  return (
    <GameShell
      title="Snake"
      icon="🐍"
      score={state.score}
      highScore={currentBest}
      onDirectionChange={handleDirection}
    >
      <div className="snake-arena">
        <canvas
          ref={canvasRef}
          className="snake-canvas"
          width={400}
          height={400}
          onTouchStart={(e) => inputRef.current?.onSwipeStart(e.nativeEvent)}
          onTouchEnd={(e) => inputRef.current?.onSwipeEnd(e.nativeEvent)}
          role="img"
          aria-label="Tabuleiro do Snake, 20 por 20"
        />

        {state.status === 'idle' && (
          <div className="snake-overlay">
            <h2 className="snake-overlay__title">Pronto para jogar?</h2>
            <p className="snake-overlay__text">
              Use as <strong>setas</strong>, <strong>WASD</strong> ou deslize para começar.
            </p>
          </div>
        )}

        {state.status === 'gameover' && (
          <div className="snake-overlay">
            <h2 className="snake-overlay__title">Fim de jogo!</h2>
            <p className="snake-overlay__text">
              {state.score > 0 ? `🎉 Você fez ${state.score} pontos.` : 'Tente novamente!'}
            </p>
            <Button variant="primary" pill onClick={restart}>
              Jogar novamente
            </Button>
          </div>
        )}
      </div>

      <p className="snake-hint">
        Velocidade atual: {Math.round(1000 / interval)} passos/s (base{' '}
        {Math.round(1000 / BASE_INTERVAL_MS)}/s)
      </p>
    </GameShell>
  );
};
