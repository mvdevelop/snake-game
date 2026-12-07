import React, { useEffect } from 'react';
import { GAMES } from '@core/state/gameRegistry';
import { useGameStore } from '@core/state/gameStore';
import { GameCard } from '@ui/layout/GameCard';
import './home.css';

/**
 * Hub landing page: brand hero + the 4-game grid.
 *
 * Cards show each game's personal best (loaded lazily from StorageService)
 * and link available games to `/game/:slug`. Coming-soon titles render
 * locked, so the catalog stays stable as games ship over the roadmap.
 */
export const Home: React.FC = () => {
  const highScores = useGameStore((s) => s.highScores);
  const loadLeaderboard = useGameStore((s) => s.loadLeaderboard);

  // Load the top score for every available game once on mount.
  useEffect(() => {
    for (const game of GAMES) {
      if (game.availability === 'available') {
        void loadLeaderboard(game.slug, 1);
      }
    }
  }, [loadLeaderboard]);

  return (
    <div className="home">
      <section className="home__hero">
        <h1 className="home__title">
          RetroArcade<span className="home__title-accent"> Hub</span>
        </h1>
        <p className="home__subtitle">
          Reviva a nostalgia dos clássicos da sala de jogo. Escolha um jogo e
          mostre quem manda no leaderboard.
        </p>
      </section>

      <section className="home__grid" id="games" aria-label="Jogos disponíveis">
        {GAMES.map((game) => (
          <GameCard key={game.slug} game={game} highScore={highScores[game.slug] ?? 0} />
        ))}
      </section>
    </div>
  );
};
