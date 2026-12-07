import React, { lazy, Suspense } from 'react';
import { useLocation } from 'react-router';
import { GAMES, getGameBySlug } from '@core/state/gameRegistry';
import type { ReactElement } from 'react';

/**
 * Game route wrappers. Each game is a lazy chunk so the hub shell loads
 * instantly and only the selected game's code is fetched on navigation
 * (code-splitting per the roadmap's "bundle initial <70%" goal).
 */
const SnakeGame = lazy(() => import('@games/snake/SnakeGame').then((m) => ({ default: m.SnakeGame })));

const COMING_SOON: Record<string, () => ReactElement> = {
  tetris: () => React.createElement(ComingSoon, { name: 'Tetris', icon: '🧱' }),
  sudoku: () => React.createElement(ComingSoon, { name: 'Sudoku', icon: '🔢' }),
  chess: () => React.createElement(ComingSoon, { name: 'Xadrez', icon: '♞' }),
};

function ComingSoon({ name, icon }: { name: string; icon: string }) {
  return (
    <div className="coming-soon" role="status">
      <span className="coming-soon__icon" aria-hidden="true">
        {icon}
      </span>
      <h2>{name} chega em breve</h2>
      <p>Este jogo está no roadmap — fiquem de olho! Enquanto isso, jogue Snake.</p>
    </div>
  );
}

/**
 * Dynamic game route: `/game/:slug`.
 *
 * - Resolves the slug against the catalog.
 * - Available games render their lazy component inside a Suspense fallback.
 * - Unknown slugs / not-yet-shipped games render a friendly placeholder.
 */
export const GamePage: React.FC = () => {
  const location = useLocation();
  const slug = location.pathname.split('/')[2] ?? '';
  const meta = getGameBySlug(slug);

  if (!meta || !GAMES.some((g) => g.slug === slug)) {
    return <NotFoundGame slug={slug} />;
  }

  if (COMING_SOON[meta.slug]) {
    return COMING_SOON[meta.slug]();
  }

  return (
    <Suspense fallback={<div className="game-loading" role="status">Carregando {meta.name}…</div>}>
      {meta.slug === 'snake' ? <SnakeGame /> : null}
    </Suspense>
  );
};

function NotFoundGame({ slug }: { slug: string }) {
  return (
    <div className="coming-soon" role="status">
      <span className="coming-soon__icon" aria-hidden="true">
        ❓
      </span>
      <h2>Jogo não encontrado</h2>
      <p>
        O slug <code>{slug}</code> não existe no hub ainda.
      </p>
    </div>
  );
}
