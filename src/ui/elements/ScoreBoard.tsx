import React from 'react';
import './scoreboard.css';

export interface ScoreBoardProps {
  /** The live score of the current run. */
  score: number;
  /** The persisted personal best for this game. */
  highScore: number;
  /** Extra stats (e.g. lines, level, time) rendered as small chips. */
  stats?: readonly { label: string; value: string | number }[];
}

/**
 * Displays the current score, the personal best and optional extra stats.
 * Used by all games inside `GameShell`.
 */
export const ScoreBoard: React.FC<ScoreBoardProps> = ({ score, highScore, stats }) => {
  return (
    <div className="scoreboard" aria-label="Pontuação">
      <div className="scoreboard__item">
        <span className="scoreboard__label">Pontuação</span>
        <span className="scoreboard__value">{score}</span>
      </div>
      <div className="scoreboard__item scoreboard__item--best">
        <span className="scoreboard__label">Recorde</span>
        <span className="scoreboard__value">{highScore}</span>
      </div>
      {stats?.map((stat) => (
        <div key={stat.label} className="scoreboard__item scoreboard__item--stat">
          <span className="scoreboard__label">{stat.label}</span>
          <span className="scoreboard__value">{stat.value}</span>
        </div>
      ))}
    </div>
  );
};
