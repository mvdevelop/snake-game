import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router';
import { Navbar } from '@ui/layout/Navbar';
import { Footer } from '@ui/layout/Footer';
import { useTheme } from '@core/hooks/useTheme';
import { Home } from './routes/home';
import { GamePage } from './routes/game';
import { Scores } from './routes/scores';
import { Settings } from './routes/settings';
import { NotFound } from './routes/not-found';
import { ErrorBoundary, GameErrorBoundary } from './ErrorBoundary';
import './routes/home.css';
import './routes/game.css';
import './routes/scores.css';
import './routes/settings.css';

/** Sets a document title per route (basic SEO). */
function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/**
 * Renders Navbar + the active page + Footer. Game pages get slimmer
 * chrome (no footer) via the shell's own back bar.
 */
function AppLayout() {
  useTheme();
  const location = useLocation();
  const inGame = location.pathname.startsWith('/game/');

  const title = inGame
    ? 'Jogando — RetroArcade Hub'
    : location.pathname === '/scores'
      ? 'Recorde — RetroArcade Hub'
      : location.pathname === '/settings'
        ? 'Ajustes — RetroArcade Hub'
        : 'RetroArcade Hub | MvDev';
  useDocumentTitle(title);

  return (
    <div className="app-shell">
      <Navbar />
      <main className="app-shell__main">
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route
              path="/game/:slug"
              element={
                <GameErrorBoundary>
                  <GamePage />
                </GameErrorBoundary>
              }
            />
            <Route path="/scores" element={<Scores />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </main>
      {!inGame && <Footer />}
    </div>
  );
}

/**
 * App entry point (rendered by main.tsx).
 */
export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
