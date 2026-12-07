import type { Direction, GameCategory } from '../types';
import { oppositeDirection } from '../utils/grid';

/**
 * A normalised direction event emitted by the InputManager.
 */
export interface InputEvent {
  direction: Direction;
  /** Which source produced the event — useful for analytics/debug. */
  source: 'keyboard' | 'touch' | 'virtualpad';
  /** Normalised timestamp (ms). */
  at: number;
}

export type InputListener = (event: InputEvent) => void;

/**
 * Key bindings normalised to a `Direction`.
 * - Arrow keys (primary)
 * - WASD (common alternate layout)
 */
const KEY_MAP: Record<string, Direction> = {
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  w: 'UP',
  a: 'LEFT',
  s: 'DOWN',
  d: 'RIGHT',
  W: 'UP',
  A: 'LEFT',
  S: 'DOWN',
  D: 'RIGHT',
};

/** Minimum swipe displacement (px) before a touch counts as a direction. */
const MIN_SWIPE_DISTANCE = 24;

/**
 * Centralised input abstraction.
 *
 * Normalises keyboard, swipe gestures and a virtual D-pad into a single
 * `Direction` event stream, and (for real-time games) suppresses the
 * classic "reverse into your own neck" 180° turn.
 *
 * Usage:
 *   const input = new InputManager({ lastDirection: 'RIGHT', mode: 'realtime' });
 *   const unsubscribe = input.subscribe(({ direction }) => setDirection(direction));
 *   // ... mount a swipe handler or virtual pad that calls input.direction('UP')
 *   // cleanup:
 *   unsubscribe();
 *   input.destroy();
 */
export class InputManager {
  private listeners = new Set<InputListener>();
  private lastDirection: Direction;
  private mode: GameCategory;
  private boundKeyDown: (e: KeyboardEvent) => void;

  // Swipe tracking (per-element)
  private swipeStart: { x: number; y: number } | null = null;

  constructor(options?: {
    lastDirection?: Direction;
    mode?: GameCategory;
    enableKeyboard?: boolean;
  }) {
    this.lastDirection = options?.lastDirection ?? 'RIGHT';
    this.mode = options?.mode ?? 'realtime';
    this.boundKeyDown = (e) => this.handleKeyDown(e);

    if (options?.enableKeyboard !== false) {
      window.addEventListener('keydown', this.boundKeyDown, { passive: true });
    }
  }

  /** Subscribe to normalised direction events. Returns an unsubscribe fn. */
  subscribe(listener: InputListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Emit a direction (from a virtual pad or your own control surface).
   * Routes through the same 180° guard as keyboard input.
   */
  direction(direction: Direction, source: InputEvent['source'] = 'virtualpad'): void {
    this.emit(direction, source);
  }

  /** Set the current "last direction" so the reverse guard stays accurate. */
  setLastDirection(direction: Direction): void {
    this.lastDirection = direction;
  }

  /** Switch between real-time (with 180° guard) and turn-based modes. */
  setGameCategory(category: GameCategory): void {
    this.mode = category;
  }

  getGameCategory(): GameCategory {
    return this.mode;
  }

  // --- Swipe handling (attach these to your game surface) ---

  /** Attach to a `touchstart` event on the game surface. */
  onSwipeStart(e: TouchEvent): void {
    const t = e.touches[0];
    this.swipeStart = { x: t.clientX, y: t.clientY };
  }

  /** Attach to a `touchend` event on the game surface. */
  onSwipeEnd(e: TouchEvent): void {
    if (!this.swipeStart) return;
    const t = e.changedTouches[0];
    const deltaX = t.clientX - this.swipeStart.x;
    const deltaY = t.clientY - this.swipeStart.y;
    this.swipeStart = null;

    if (Math.abs(deltaX) < MIN_SWIPE_DISTANCE && Math.abs(deltaY) < MIN_SWIPE_DISTANCE) {
      return; // likely a tap, not a swipe
    }

    let dir: Direction;
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      dir = deltaX > 0 ? 'RIGHT' : 'LEFT';
    } else {
      dir = deltaY > 0 ? 'DOWN' : 'UP';
    }
    this.emit(dir, 'touch');
  }

  /** Remove all listeners and the global keydown handler. */
  destroy(): void {
    this.listeners.clear();
    window.removeEventListener('keydown', this.boundKeyDown);
  }

  // --- internal ---

  private handleKeyDown(e: KeyboardEvent): void {
    const direction = KEY_MAP[e.key];
    if (!direction) return;
    // Prevent the browser from scrolling on arrow / space keys.
    if (direction === 'UP' || direction === 'DOWN') e.preventDefault();
    this.emit(direction, 'keyboard');
  }

  private emit(direction: Direction, source: InputEvent['source']): void {
    // Real-time games: block the 180° reversal into the snake's neck.
    if (this.mode === 'realtime' && direction === oppositeDirection(this.lastDirection)) {
      return;
    }
    this.lastDirection = direction;
    const event: InputEvent = { direction, source, at: performance.now() };
    this.listeners.forEach((listener) => listener(event));
  }
}
