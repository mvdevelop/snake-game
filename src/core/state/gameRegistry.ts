import type { GameMeta } from '../types';

/**
 * The hub's game catalog. Drives:
 *  - the home menu cards (icon, name, CTA, "em breve" badge)
 *  - which slugs are valid for the `/game/:slug` route
 *
 * New games are added here + registered as lazy routes in `routes/index.tsx`.
 */
export const GAMES: readonly GameMeta[] = [
  {
    slug: 'snake',
    name: 'Snake',
    icon: '🐍',
    category: 'realtime',
    tagline: 'O clássico da cobrinha — coma, cresça e não bata.',
    availability: 'available',
  },
  {
    slug: 'tetris',
    name: 'Tetris',
    icon: '🧱',
    category: 'realtime',
    tagline: 'Encaixe as peças e limpe as linhas.',
    availability: 'comingSoon',
  },
  {
    slug: 'sudoku',
    name: 'Sudoku',
    icon: '🔢',
    category: 'turnbased',
    tagline: 'Puzzles 9×9 gerados em tempo real.',
    availability: 'comingSoon',
  },
  {
    slug: 'chess',
    name: 'Xadrez',
    icon: '♞',
    category: 'turnbased',
    tagline: 'Jogue contra a IA ou um amigo no mesmo aparelho.',
    availability: 'comingSoon',
  },
] as const;

/** Look up a game by slug (undefined when the slug is not in the catalog). */
export function getGameBySlug(slug: string): GameMeta | undefined {
  return GAMES.find((g) => g.slug === slug);
}
