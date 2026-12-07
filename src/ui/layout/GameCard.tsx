import React from 'react';
import { Link } from 'react-router';
import type { GameMeta } from '@core/types';
import { Card } from '../elements/Card';
import './gamecard.css';

export interface GameCardProps {
  game: GameMeta;
  /** Personal best for this game (0 when unknown). */
  highScore: number;
  /** Label for the CTA when the game is available. */
  playLabel?: string;
}

/**
 * A hub-menu card. Available games link to `/game/:slug`; coming-soon
 * games are rendered as a disabled card with an "Em breve" badge.
 */
export const GameCard: React.FC<GameCardProps> = ({
  game,
  highScore,
  playLabel = 'Jogar',
}) => {
  const isAvailable = game.availability === 'available';

  const inner = (
    <>
      <div className="game-card__top">
        <span className="game-card__icon" aria-hidden="true">
          {game.icon}
        </span>
        {isAvailable ? (
          <span className="game-card__badge game-card__badge--live">Jogável</span>
        ) : (
          <span className="game-card__badge game-card__badge--soon">Em breve</span>
        )}
      </div>

      <h3 className="game-card__name">{game.name}</h3>
      <p className="game-card__tagline">{game.tagline}</p>

      <div className="game-card__foot">
        {isAvailable ? (
          <span className="game-card__cta">
            {playLabel} <span aria-hidden="true">→</span>
          </span>
        ) : (
          <span className="game-card__cta game-card__cta--muted">Fiquem atentos</span>
        )}
        <span className="game-card__best">
          Recorde <strong>{highScore > 0 ? highScore : '—'}</strong>
        </span>
      </div>
    </>
  );

  if (!isAvailable) {
    return <Card className="game-card game-card--locked">{inner}</Card>;
  }

  return (
    <Link to={`/game/${game.slug}`} className="game-card-link" aria-label={`${game.name} — ${playLabel}`}>
      <Card interactive className="game-card">
        {inner}
      </Card>
    </Link>
  );
};
