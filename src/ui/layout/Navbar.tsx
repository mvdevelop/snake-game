import React from 'react';
import { Link, useLocation } from 'react-router';
import { useGameStore } from '@core/state/gameStore';
import snakeGif from '../../assets/snake.gif';
import './navbar.css';

/**
 * Persistent top bar: brand, section links, theme toggle.
 * Shown on the hub menu; in-game the `GameShell` renders a slimmer back bar.
 */
export const Navbar: React.FC = () => {
  const location = useLocation();
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);

  const isOnGame = location.pathname.startsWith('/game/');

  return (
    <nav className="navbar">
      <div className="navbar__left">
        <Link to="/" className="navbar__brand" aria-label="RetroArcade Hub — início">
          <img className="navbar__gif" src={snakeGif} alt="" aria-hidden="true" />
          <span className="navbar__title">
            RetroArcade<span className="navbar__title-accent"> Hub</span>
          </span>
        </Link>

        {!isOnGame && (
          <div className="navbar__links" aria-label="Navegação">
            <Link to="/" className={location.pathname === '/' ? 'navbar__link navbar__link--active' : 'navbar__link'}>
              Jogos
            </Link>
            <Link
              to="/scores"
              className={location.pathname === '/scores' ? 'navbar__link navbar__link--active' : 'navbar__link'}
            >
              Recorde
            </Link>
            <Link
              to="/settings"
              className={location.pathname === '/settings' ? 'navbar__link navbar__link--active' : 'navbar__link'}
            >
              Ajustes
            </Link>
          </div>
        )}
      </div>

      <div className="navbar__right">
        <button
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
          title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
          type="button"
        >
          <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
        </button>
      </div>
    </nav>
  );
};
