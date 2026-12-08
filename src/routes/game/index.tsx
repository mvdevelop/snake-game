import React, { lazy, Suspense } from 'react';
import { useLocation } from 'react-router';
import { GAMES, getGameBySlug } from '@core/state/gameRegistry';

// Lazy chunks: the hub shell loads instantly, each game's code is fetched
// only when its route is visited (code-splitting per the roadmap goal).
const SnakeGame = lazy(() =>
  import('@games/snake/SnakeGame').then((m) => ({ default: m.SnakeGame })),
);
const TetrisGame = lazy(() =>
  import('@games/tetris/TetrisGame').then((m) => ({ default: m.TetrisGame })),
);
const SudokuGame = lazy(() =>
  import('@games/sudoku/SudokuGame').then((m) => ({ default: m.SudokuGame })),
);
const ChessGame = lazy(() =>
  import('@games/chess/ChessGame').then((m) => ({ default: m.ChessGame })),
);

const GAME_COMPONENTS: Record<string, React.LazyExoticComponent<React.FC>> = {
  snake: SnakeGame,
  tetris: TetrisGame,
  sudoku: SudokuGame,
  chess: ChessGame,
};

/**
 * Dynamic game route: `/game/:slug`.
 *
 * - Resolves the slug against the catalog.
 * - Shipped games render their lazy component inside a Suspense fallback.
 * - Unknown slugs / not-yet-shipped games render a friendly placeholder.
 */
export const GamePage: React.FC = () => {
  const location = useLocation();
  const slug = location.pathname.split('/')[2] ?? '';
  const meta = getGameBySlug(slug);

  if (!meta || !GAMES.some((g) => g.slug === slug)) {
    return <NotFoundGame slug={slug} />;
  }

  const Component = GAME_COMPONENTS[meta.slug];
  if (!Component) {
    // Shipped? No — show the coming-soon placeholder.
    return (
      <div className="coming-soon" role="status">
        <span className="coming-soon__icon" aria-hidden="true">
          {meta.icon}
        </span>
        <h2>{meta.name} chega em breve</h2>
        <p>Este jogo está no roadmap — fiquem de olho!</p>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="game-loading" role="status">
          Carregando {meta.name}…
        </div>
      }
    >
      <Component />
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
