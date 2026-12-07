import localForage from 'localforage';
import type { ScoreEntry, Settings } from '../types';

/**
 * Namespaced, typed persistence layer over localforage (IndexedDB) with a
 * localStorage fallback for environments without IndexedDB.
 *
 * All reads/writes are namespaced under `rahn:<key>` so the storage stays
 * isolated if other apps share the origin.
 */
const NS = 'rahn:';

type Key = string;

/**
 * Minimal wrapper API. Concrete methods delegate to the underlying
 * `StorageBackend` (localforage by default, localStorage in fallback).
 */
export interface StorageService {
  /** Get the per-game high score. */
  getHighScore(game: string): Promise<number>;
  /** Get the leaderboard (top N) for a game. */
  getLeaderboard(game: string, limit?: number): Promise<ScoreEntry[]>;
  /** Record a finished game (updates high score + leaderboard). */
  recordScore(game: string, entry: ScoreEntry): Promise<void>;
  /** Clear scores for a specific game or all games. */
  clearScores(game?: string): Promise<void>;

  /** Get persisted settings (theme, sound, ...). */
  getSettings(): Promise<Settings>;
  /** Persist settings. */
  setSettings(settings: Settings): Promise<void>;

  /** Export the whole hub state (scores + settings) as a JSON string. */
  exportData(): Promise<string>;
  /** Import previously exported data. Validates structure before applying. */
  importData(json: string): Promise<void>;

  /** Remove all persisted data. */
  clearAll(): Promise<void>;
}

/**
 * A thin key/value backend that both localforage and localStorage satisfy.
 */
interface StorageBackend {
  getItem(key: Key): Promise<unknown>;
  setItem(key: Key, value: unknown): Promise<void>;
  removeItem(key: Key): Promise<void>;
  keys(): Promise<string[]>;
}

/** localforage is already an async key/value store — use it directly. */
const localForageBackend: StorageBackend = {
  getItem: (key) => localForage.getItem(NS + key),
  setItem: async (key, value) => {
    await localForage.setItem(NS + key, value);
  },
  removeItem: async (key) => {
    await localForage.removeItem(NS + key);
  },
  keys: async () => (await localForage.keys()).map((k) => k.replace(NS, '')),
};

/** Synchronous localStorage adapter (fallback / no-IndexedDB). */
const localStorageBackend: StorageBackend = {
  getItem: (key) => Promise.resolve(localStorage.getItem(NS + key)),
  setItem: (key, value) =>
    Promise.resolve().then(() => localStorage.setItem(NS + key, JSON.stringify(value))),
  removeItem: (key) =>
    Promise.resolve().then(() => localStorage.removeItem(NS + key)),
  keys: () =>
    Promise.resolve(
      Object.keys(localStorage)
        .filter((k) => k.startsWith(NS))
        .map((k) => k.replace(NS, '')),
    ),
};

function json<T>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  return value as T;
}

/**
 * Create a StorageService.
 *
 * @param preferLocalStorage - Force the synchronous fallback (mainly for
 *   tests or environments that must avoid IndexedDB).
 */
export function createStorageService(preferLocalStorage = false): StorageService {
  const backend: StorageBackend = preferLocalStorage ? localStorageBackend : localForageBackend;

  const scoreKey = (game: string) => `score:${game}`;

  const DEFAULT_SETTINGS: Settings = {
    theme: 'dark',
    sound: true,
    reducedMotion: false,
    language: 'pt',
  };

  return {
    async getHighScore(game) {
      const board = await this.getLeaderboard(game, 1);
      return board[0]?.score ?? 0;
    },

    async getLeaderboard(game, limit = 10) {
      const entries = json<ScoreEntry[]>(await backend.getItem(scoreKey(game))) ?? [];
      const sorted = [...entries].sort((a, b) => b.score - a.score);
      return sorted.slice(0, limit);
    },

    async recordScore(game, entry) {
      const existing = json<ScoreEntry[]>(await backend.getItem(scoreKey(game))) ?? [];
      const next = [...existing, entry].sort((a, b) => b.score - a.score).slice(0, 10);
      await backend.setItem(scoreKey(game), next);
    },

    async clearScores(game) {
      if (game) {
        await backend.removeItem(scoreKey(game));
        return;
      }
      const keys = await backend.keys();
      for (const key of keys.filter((k) => k.startsWith('score:'))) {
        await backend.removeItem(key);
      }
    },

    async getSettings() {
      const stored = json<Settings>(await backend.getItem('settings'));
      return { ...DEFAULT_SETTINGS, ...stored };
    },

    async setSettings(settings) {
      const current = await this.getSettings();
      await backend.setItem('settings', { ...current, ...settings });
    },

    async exportData() {
      const keys = await backend.keys();
      const data: Record<string, unknown> = {};
      for (const key of keys) {
        data[key] = await backend.getItem(key);
      }
      return JSON.stringify(data);
    },

    async importData(jsonString) {
      // Validate structure before applying — never trust raw input.
      const parsed = json<Record<string, unknown>>(jsonString);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid import: expected a JSON object.');
      }
      for (const [key, value] of Object.entries(parsed)) {
        // Only allow known namespaces; ignore anything else.
        if (key.startsWith('score:') || key === 'settings') {
          await backend.setItem(key, value);
        }
      }
    },

    async clearAll() {
      const keys = await backend.keys();
      for (const key of keys) {
        await backend.removeItem(key);
      }
    },
  };
}

/** Singleton instance shared across the app. */
export const storageService = createStorageService();
