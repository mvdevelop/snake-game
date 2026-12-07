import React, { useEffect, useMemo, useState } from 'react';
import { GAMES } from '@core/state/gameRegistry';
import { storageService } from '@core/storage/StorageService';
import type { ScoreEntry } from '@core/types';
import './scores.css';

/**
 * Global leaderboard page: top 10 per game (filterable), plus export/reset.
 * Data is read from StorageService (localforage → IndexedDB).
 */
export const Scores: React.FC = () => {
  const [boards, setBoards] = useState<Record<string, ScoreEntry[]>>({});
  const [filter, setFilter] = useState<string>('all');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const next: Record<string, ScoreEntry[]> = {};
      for (const game of GAMES) {
        if (game.availability !== 'available') continue;
        next[game.slug] = await storageService.getLeaderboard(game.slug, 10);
      }
      if (!cancelled) setBoards(next);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleGames = useMemo(
    () => GAMES.filter((g) => filter === 'all' || g.slug === filter),
    [filter],
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      const json = await storageService.exportData();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `retroarcade-scores-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleReset = async () => {
    if (filter === 'all') {
      if (confirm('Apagar todas as pontuações e ajustes?')) {
        await storageService.clearAll();
        setBoards({});
      }
    } else if (filter !== 'all') {
      if (confirm(`Apagar o leaderboard de ${filter}?`)) {
        await storageService.clearScores(filter);
        setBoards((prev) => ({ ...prev, [filter]: [] }));
      }
    }
  };

  return (
    <div className="scores">
      <header className="scores__header">
        <h1>Leaderboard</h1>
        <p>Os melhores resultados salvos neste navegador.</p>
      </header>

      <div className="scores__controls" role="tablist" aria-label="Filtrar por jogo">
        <button
          role="tab"
          aria-selected={filter === 'all'}
          className={filter === 'all' ? 'scores__filter scores__filter--active' : 'scores__filter'}
          onClick={() => setFilter('all')}
          type="button"
        >
          Todos
        </button>
        {GAMES.filter((g) => g.availability === 'available').map((g) => (
          <button
            key={g.slug}
            role="tab"
            aria-selected={filter === g.slug}
            className={filter === g.slug ? 'scores__filter scores__filter--active' : 'scores__filter'}
            onClick={() => setFilter(g.slug)}
            type="button"
          >
            {g.icon} {g.name}
          </button>
        ))}
      </div>

      {visibleGames.map((game) => {
        const rows = boards[game.slug] ?? [];
        return (
          <section key={game.slug} className="scores__board">
            <h2>
              {game.icon} {game.name}
            </h2>
            {rows.length === 0 ? (
              <p className="scores__empty">Nenhuma pontuação ainda. Seja o primeiro a jogar!</p>
            ) : (
              <ol className="scores__list">
                {rows.map((entry, index) => (
                  <li key={`${entry.player}-${entry.date}-${index}`}>
                    <span className="scores__rank">{index + 1}</span>
                    <span className="scores__player">{entry.player}</span>
                    <span className="scores__date">{entry.date}</span>
                    <span className="scores__score">{entry.score}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}

      <div className="scores__actions">
        <button onClick={handleExport} disabled={exporting} type="button">
          {exporting ? 'Exportando…' : 'Exportar (JSON)'}
        </button>
        {filter !== 'all' ? (
          <button onClick={handleReset} type="button" className="scores__action-danger">
            Resetar {filter}
          </button>
        ) : (
          <button onClick={handleReset} type="button" className="scores__action-danger">
            Resetar tudo
          </button>
        )}
      </div>
    </div>
  );
};
