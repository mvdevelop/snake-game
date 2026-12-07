import { useEffect } from 'react';
import { useGameStore, hydrateGlobalState } from '../state/gameStore';

/**
 * Applies the current theme + accessibility preferences to the document
 * root so CSS variables can react to `[data-theme]` /
 * `[data-reduced-motion]` attributes.
 *
 * - Hydrates persisted settings once on first call.
 * - Re-applies whenever theme or `settings.reducedMotion` change.
 *
 * Call it at the app root (above the Router) so the whole tree is themed.
 */
export function useTheme(): void {
  const theme = useGameStore((s) => s.theme);
  const reducedMotion = useGameStore((s) => s.settings.reducedMotion);

  // One-time hydration (idempotent).
  useEffect(() => {
    void hydrateGlobalState();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);

    if (reducedMotion) {
      root.setAttribute('data-reduced-motion', 'true');
    } else {
      root.removeAttribute('data-reduced-motion');
    }
  }, [theme, reducedMotion]);
}
