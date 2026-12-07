import type { Direction, GameCategory } from '../types';
import { oppositeDirection } from '../utils/grid';

export type InputSource = 'keyboard' | 'touch' | 'virtualpad';

/**
 * A normalised input event emitted by the InputManager.
 *
 * - `action` is the logical action: one of `'up' | 'down' | 'left' | 'right'`
 *   or a custom string a game registered (e.g. `'rotateCw'`, `'hardDrop'`).
 * - `direction` is set whenever the action maps to a cardinal direction
 *   (kept for consumers that only care about movement, e.g. Snake).
 */
export interface InputEvent {
  action: string;
  direction: Direction | null;
  source: InputSource;
  /** Normalised timestamp (ms). */
  at: number;
}

export type InputListener = (event: InputEvent) => void;

/**
 * Built-in key bindings normalised to a direction action.
 * - Arrow keys (primary)
 * - WASD (common alternate layout)
 */
const KEY_TO_DIRECTION: Record<string, Direction> = {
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

const DIRECTION_ACTIONS = new Set(['up', 'down', 'left', 'right']);

/** Minimum swipe displacement (px) before a touch counts as a direction. */
const MIN_SWIPE_DISTANCE = 24;

export interface InputManagerOptions {
  lastDirection?: Direction;
  mode?: GameCategory;
  /** When false, no global keydown listener is installed. Default: true. */
  enableKeyboard?: boolean;
  /**
   * Extra / overriding key bindings. Values are action strings:
   * `'up' | 'down' | 'left' | 'right'` (directional) or any custom action
   * (`'rotateCw'`, `'hardDrop'`, `'hold'`, `'pause'`, ...).
   * Custom bindings take precedence over the built-in arrow/WASD map.
   */
  extraKeyMap?: Record<string, string>;
  /**
   * When true, a 180° reversal of the last direction is swallowed
   * (snake-style). Default: true for `realtime`, false for `turnbased`.
   */
  reverseGuard?: boolean;
}

/**
 * Centralised input abstraction.
 *
 * Normalises keyboard, swipe gestures and a virtual D-pad into a single
 * event stream. Real-time games get the 180° "reverse into your own neck"
 * guard; turn-based or non-directional games can disable it and register
 * arbitrary key → action bindings.
 *
 * Usage:
 * ```ts
 * const input = new InputManager({
 *   lastDirection: 'RIGHT',
 *   mode: 'realtime',
 *   extraKeyMap: { z: 'rotateCw', ' ': 'hardDrop' },
 * });
 * const unsubscribe = input.subscribe((ev) => handleAction(ev.action));
 * // virtual pad / own controls:
 * input.direction('UP');
 // ...
 * unsubscribe();
 * input.destroy();
 * ```
 */
export class InputManager {
  private listeners = new Set<InputListener>();
  private lastDirection: Direction;
  private mode: GameCategory;
  private reverseGuard: boolean;
  private extraKeyMap: Record<string, string>;
  private boundKeyDown: (e: KeyboardEvent) => void;

  // Swipe tracking
  private swipeStart: { x: number; y: number } | null = null;

  constructor(options?: InputManagerOptions) {
    this.lastDirection = options?.lastDirection ?? 'RIGHT';
    this.mode = options?.mode ?? 'realtime';
    this.extraKeyMap = options?.extraKeyMap ?? {};
    this.reverseGuard = options?.reverseGuard ?? this.mode === 'realtime';
    this.boundKeyDown = (e) => this.handleKeyDown(e);

    if (options?.enableKeyboard !== false) {
      window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    }
  }

  /** Subscribe to normalised input events. Returns an unsubscribe fn. */
  subscribe(listener: InputListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Emit a direction (from a virtual pad or your own control surface).
   * Routes through the same 180° guard as keyboard input.
   */
  direction(direction: Direction, source: InputSource = 'virtualpad'): void {
    this.emit({ action: direction.toLowerCase(), direction, source });
  }

  /** Set the current "last direction" so the reverse guard stays accurate. */
  setLastDirection(direction: Direction): void {
    this.lastDirection = direction;
  }

  /** Switch between real-time and turn-based modes. */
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

    const dir: Direction =
      Math.abs(deltaX) > Math.abs(deltaY)
        ? deltaX > 0
          ? 'RIGHT'
          : 'LEFT'
        : deltaY > 0
          ? 'DOWN'
          : 'UP';
    this.emit({ action: dir.toLowerCase(), direction: dir, source: 'touch' });
  }

  /** Remove all listeners and the global keydown handler. */
  destroy(): void {
    this.listeners.clear();
    window.removeEventListener('keydown', this.boundKeyDown);
  }

  // --- internal ---

  /** Resolve a key press to an action string, or null when unmapped. */
  private actionFor(e: KeyboardEvent): string | null {
    const custom = this.extraKeyMap[e.key];
    if (custom) return custom;
    const dir = KEY_TO_DIRECTION[e.key];
    return dir ? dir.toLowerCase() : null;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const action = this.actionFor(e);
    if (!action) return;

    if (DIRECTION_ACTIONS.has(action)) {
      const dir = action.toUpperCase() as Direction;
      // Real-time games: block the 180° reversal into the neck.
      if (this.reverseGuard && dir === oppositeDirection(this.lastDirection)) {
        return;
      }
      // Stop arrow keys / space from scrolling the page.
      if (dir === 'UP' || dir === 'DOWN') e.preventDefault();
      this.lastDirection = dir;
      this.emit({ action, direction: dir, source: 'keyboard' });
    } else {
      // Custom actions (rotate, hard drop, hold, pause, ...) — swallow keys
      // that would scroll the page.
      if (e.key === ' ' || e.key.startsWith('Arrow') || e.key === 'Escape') {
        e.preventDefault();
      }
      this.emit({ action, direction: null, source: 'keyboard' });
    }
  }

  private emit(event: Omit<InputEvent, 'at'>): void {
    const full: InputEvent = { ...event, at: performance.now() };
    this.listeners.forEach((listener) => listener(full));
  }
}
