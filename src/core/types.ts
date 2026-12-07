/*
 * Shared types for RetroArcade Hub.
 *
 * Design principle: game logic is 100% framework-agnostic. These types are
 * consumed by pure functions (no React/DOM) so they can be unit-tested in
 * isolation and ported to other runtimes in the future.
 */

// ---- Direction (used by Snake, Tetris, generic input) ----

export type Direction = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';

export const DIRECTIONS = {
  UP: 'UP',
  RIGHT: 'RIGHT',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
} as const satisfies Record<string, Direction>;

// ---- Coordinates ----

export interface Coords {
  row: number;
  col: number;
}

// ---- Theme ----

export type Theme = 'dark' | 'light';

// ---- Game categories (real-time vs turn-based) ----

export type GameCategory = 'realtime' | 'turnbased';

// ---- Generic game status ----

export type GameStatus = 'idle' | 'playing' | 'paused' | 'gameover';

// ---- Score records (per-game, persisted) ----

export interface ScoreEntry {
  player: string;
  score: number;
  date: string; // ISO date (yyyy-mm-dd)
}

// ---- Settings (persisted, global) ----

export interface Settings {
  theme: 'dark' | 'light';
  sound: boolean;
  reducedMotion: boolean;
  language: 'pt' | 'en';
}

// ---- Game registry (drives the hub menu + dynamic routes) ----

export interface GameMeta {
  slug: string;
  name: string;
  icon: string; // emoji or image key
  category: GameCategory;
  tagline: string;
  /**
   * Availability drives the card CTA in the hub menu. `available` games
   * link to a route; `comingSoon` ones are disabled with a "em breve" tag.
   */
  availability: 'available' | 'comingSoon';
}
