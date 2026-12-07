import { create } from 'zustand';
import { storageService } from '../storage/StorageService';
import type { Settings, ScoreEntry, Theme } from '../types';

export type { Settings, ScoreEntry };

/**
 * Global, cross-game state (persisted via StorageService):
 *  - theme / settings
 *  - per-game high scores + leaderboards
 *  - the slug of the most recently played game
 *
 * Each concrete game keeps its own *run* state locally (the snake's body,
 * the tetris grid, ...) — this store only holds values that must survive
 * navigation and page reloads.
 *
 * Persistence model: mutating actions update the store synchronously AND
 * fire-and-forget the write to storage, so the store remains the single
 * source of truth for rendering while storage is the source of truth
 * across sessions.
 */
interface GlobalState {
  theme: Theme;
  settings: Settings;

  /** High score per game slug (loaded per game on mount). */
  highScores: Record<string, number>;

  /** Slug of the most recently played game (drives "continue" hints). */
  lastPlayed: string | null;

  // ---- actions ----
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<Settings>) => void;

  setHighScore: (game: string, score: number) => void;
  /** Load a game's leaderboard and refresh its high score. */
  loadLeaderboard: (game: string, limit?: number) => Promise<ScoreEntry[]>;
  /** Record a finished game and refresh its high score. */
  recordGame: (game: string, entry: ScoreEntry) => Promise<void>;

  setLastPlayed: (slug: string) => void;

  /** Clear all persisted data (scores + settings reset). */
  resetProgress: () => Promise<void>;
}

/** Coerce unknown values into a valid theme (guards corrupt storage). */
function coerceTheme(value: unknown): Theme {
  return value === 'light' ? 'light' : 'dark';
}

/** Persist the current settings fire-and-forget. */
function persistSettingsNow() {
  const { settings } = useGameStore.getState();
  void storageService.setSettings(settings);
}

export const useGameStore = create<GlobalState>((set, get) => ({
  theme: 'dark',
  settings: {
    theme: 'dark',
    sound: true,
    reducedMotion: false,
    language: 'pt',
  },

  highScores: {},
  lastPlayed: null,

  setTheme: (theme) => {
    const coerced = coerceTheme(theme);
    set((state) => ({ theme: coerced, settings: { ...state.settings, theme: coerced } }));
    persistSettingsNow();
  },

  toggleTheme: () => {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark');
  },

  updateSettings: (patch) => {
    set((state) => ({
      settings: { ...state.settings, ...patch },
      ...(patch.theme ? { theme: coerceTheme(patch.theme) } : {}),
    }));
    persistSettingsNow();
  },

  setHighScore: (game, score) =>
    set((state) => ({
      highScores: { ...state.highScores, [game]: Math.max(state.highScores[game] ?? 0, score) },
    })),

  loadLeaderboard: async (game, limit = 10) => {
    const board = await storageService.getLeaderboard(game, limit);
    const top = board[0]?.score ?? 0;
    set((state) => ({
      highScores: { ...state.highScores, [game]: Math.max(state.highScores[game] ?? 0, top) },
    }));
    return board;
  },

  recordGame: async (game, entry) => {
    await storageService.recordScore(game, entry);
    const board = await storageService.getLeaderboard(game, 1);
    const top = board[0]?.score ?? 0;
    set((state) => ({
      highScores: { ...state.highScores, [game]: Math.max(state.highScores[game] ?? 0, top) },
      lastPlayed: game,
    }));
  },

  setLastPlayed: (slug) => set({ lastPlayed: slug }),

  resetProgress: async () => {
    await storageService.clearAll();
    set({ highScores: {}, lastPlayed: null });
  },
}));

/**
 * One-time hydration of persisted settings/theme. Idempotent — safe to call
 * from the app root. Populates `theme` and `settings` from storage.
 */
let hydrating: Promise<void> | null = null;
export function hydrateGlobalState(): Promise<void> {
  if (hydrating) return hydrating;
  hydrating = (async () => {
    const settings = await storageService.getSettings();
    useGameStore.setState({
      settings,
      theme: coerceTheme(settings.theme),
    });
  })();
  return hydrating;
}
