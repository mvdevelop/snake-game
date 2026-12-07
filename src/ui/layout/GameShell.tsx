import React from 'react';
import { Link } from 'react-router';
import type { ScoreBoardProps } from '../elements/ScoreBoard';
import { ScoreBoard } from '../elements/ScoreBoard';
import { VirtualPad } from '../elements/VirtualPad';
import type { Direction } from '@core/types';
import './gameshell.css';

export interface GameShellProps extends Omit<ScoreBoardProps, 'stats'> {
  /** Game title shown in the back bar. */
  title: string;
  /** Icon (emoji) next to the title. */
  icon?: string;
  /** Extra stats chips (level, lines, time, ...). */
  stats?: ScoreBoardProps['stats'];
  /**
   * Rendered inside the main content area (the board/canvas + overlays).
   */
  children: React.ReactNode;
  /**
   * When provided, a touch D-pad is rendered below the board and forwards
   * directions to this callback (same values as keyboard input).
   */
  onDirectionChange?: (dir: Direction) => void;
  /** Hide the virtual pad even on touch devices. */
  showVirtualPad?: boolean;
}

/**
 * Standard layout for every game page:
 *
 *   [← Jogos]  <title>            [pause hint]
 *   [Score | Recorde | stats]
 *   +-----------------------+
 *   |   children (board)    |
 *   +-----------------------+
 *   [ virtual pad (mobile) ]
 *
 * Games own their board, overlays and game logic; the shell provides the
 * chrome (back navigation, scoreboard, virtual controls) so all games share
 * one consistent frame.
 */
export const GameShell: React.FC<GameShellProps> = ({
  title,
  icon,
  score,
  highScore,
  stats,
  children,
  onDirectionChange,
  showVirtualPad = true,
}) => (
  <div className="game-shell">
    <header className="game-shell__bar">
      <Link to="/" className="game-shell__back">
        ← Jogos
      </Link>
      <h1 className="game-shell__title">
        {icon ? <span aria-hidden="true">{icon}</span> : null}
        {title}
      </h1>
    </header>

    <ScoreBoard score={score} highScore={highScore} stats={stats} />

    <div className="game-shell__content">{children}</div>

    {onDirectionChange && showVirtualPad && <VirtualPad onDirectionChange={onDirectionChange} />}
  </div>
);
