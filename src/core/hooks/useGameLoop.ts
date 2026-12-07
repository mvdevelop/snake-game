import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Options for {@link useGameLoop}.
 */
export interface GameLoopOptions {
  /**
   * Called on every tick with the time elapsed since the previous tick,
   * in **milliseconds**. Implementations should use `deltaTime` for
   * movement so behaviour is independent of frame rate.
   */
  tick: (deltaTime: number) => void;
  /** When true the loop is suspended (but not cancelled). Default: false. */
  paused?: boolean;
  /** Target frame budget in ms. Default: ~16.7 (60 fps). */
  fpsLimit?: number;
  /** When false, the loop never starts. Default: true. */
  enabled?: boolean;
}

/**
 * Result of {@link useGameLoop}.
 */
export interface GameLoopState {
  isRunning: boolean;
  isPaused: boolean;
  fps: number;
}

/**
 * Generic, framework-level game loop built on `requestAnimationFrame`.
 *
 * - Provides **delta time** so game speed is frame-rate independent.
 * - Respects an optional `fpsLimit` (throttles high-refresh displays down to
 *   the requested budget).
 * - Supports pause/resume without re-subscribing.
 * - Cleans up the animation frame on unmount automatically.
 *
 * The `tick` callback is always the latest closure (kept in a ref), so you
 * do not need to re-create the loop when the callback changes.
 *
 * @example
 * useGameLoop({
 *   tick: (dt) => update(dt),
 *   paused: status === 'paused',
 *   fpsLimit: 16.7,
 * });
 */
export function useGameLoop(options: GameLoopOptions): GameLoopState {
  const { tick, paused = false, fpsLimit, enabled = true } = options;

  const [isRunning, setIsRunning] = useState(false);
  const [fps, setFps] = useState(fpsLimit ? 1000 / fpsLimit : 60);

  const tickRef = useRef(tick);
  tickRef.current = tick;

  const frameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const fpsCounterRef = useRef({ frames: 0, windowStart: 0 });

  const limitMs = fpsLimit ?? 0;

  const cancel = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let mounted = true;
    setIsRunning(true);

    const loop = (now: number) => {
      if (!mounted) return;

      const elapsed = now - lastTimeRef.current;

      // Throttle to the requested fps budget (avoids 120/144hz overshoot).
      if (limitMs > 0 && elapsed < limitMs) {
        frameRef.current = requestAnimationFrame(loop);
        return;
      }

      lastTimeRef.current = now;

      // Sample FPS over a rolling 500ms window so the readout is stable.
      const counter = fpsCounterRef.current;
      counter.frames += 1;
      if (counter.windowStart === 0) counter.windowStart = now;
      if (now - counter.windowStart >= 500) {
        const measured = (counter.frames * 1000) / (now - counter.windowStart);
        setFps(Math.round(measured));
        counter.frames = 0;
        counter.windowStart = now;
      }

      tickRef.current(Math.min(elapsed, 100)); // cap huge jumps (tab-switch)
      frameRef.current = requestAnimationFrame(loop);
    };

    lastTimeRef.current = performance.now();
    frameRef.current = requestAnimationFrame(loop);

    return () => {
      mounted = false;
      cancel();
      setIsRunning(false);
    };
  }, [enabled, limitMs, cancel]);

  // Pause/resume without cancelling the underlying rAF subscription.
  useEffect(() => {
    setIsRunning(!paused);
  }, [paused]);

  return { isRunning: isRunning && !paused, isPaused: paused, fps };
}
