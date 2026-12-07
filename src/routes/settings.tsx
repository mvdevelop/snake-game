import React, { useEffect, useState } from 'react';
import { storageService } from '@core/storage/StorageService';
import { useGameStore } from '@core/state/gameStore';
import { hydrateGlobalState } from '@core/state/gameStore';
import './settings.css';

/**
 * Global settings page: theme, motion, data management, about.
 * Settings live in the Zustand store and are persisted to StorageService
 * (the store actions already fire-and-forget the write).
 */
export const Settings: React.FC = () => {
  const theme = useGameStore((s) => s.theme);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const resetProgress = useGameStore((s) => s.resetProgress);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate persisted settings on mount so toggles reflect saved values.
  useEffect(() => {
    void hydrateGlobalState().then(() => setHydrated(true));
  }, []);

  const handleClearAll = async () => {
    if (confirm('Apagar todas as pontuações e ajustes salvos neste navegador?')) {
      await resetProgress();
    }
  };

  return (
    <div className="settings">
      <h1>Ajustes</h1>

      <section className="settings__section">
        <h2>Aparência</h2>
        <div className="settings__row">
          <div>
            <p className="settings__row-title">Tema</p>
            <p className="settings__row-desc">Escolha entre o modo escuro e o claro.</p>
          </div>
          <div className="settings__segmented" role="group" aria-label="Tema">
            <button
              type="button"
              aria-pressed={theme === 'dark'}
              className={theme === 'dark' ? 'settings__seg settings__seg--active' : 'settings__seg'}
              onClick={() => useGameStore.getState().setTheme('dark')}
            >
              Escuro
            </button>
            <button
              type="button"
              aria-pressed={theme === 'light'}
              className={theme === 'light' ? 'settings__seg settings__seg--active' : 'settings__seg'}
              onClick={() => useGameStore.getState().setTheme('light')}
            >
              Claro
            </button>
          </div>
        </div>

        <div className="settings__row">
          <div>
            <p className="settings__row-title">Movimento reduzido</p>
            <p className="settings__row-desc">Desativa animações decorativas.</p>
          </div>
          <Toggle
            label={settings.reducedMotion ? 'Ativado' : 'Desativado'}
            pressed={settings.reducedMotion}
            onPress={() => updateSettings({ reducedMotion: !settings.reducedMotion })}
          />
        </div>
      </section>

      <section className="settings__section">
        <h2>Dados</h2>
        <div className="settings__row">
          <div>
            <p className="settings__row-title">Exportar dados</p>
            <p className="settings__row-desc">Baixa seus recorde e ajustes em JSON.</p>
          </div>
          <a className="settings__btn" href="#" onClick={handleExport}>
            Exportar
          </a>
        </div>

        <div className="settings__row">
          <div>
            <p className="settings__row-title">Limpar dados</p>
            <p className="settings__row-desc">Apaga pontuações e ajustes neste navegador.</p>
          </div>
          <button type="button" className="settings__btn settings__btn--danger" onClick={handleClearAll}>
            Limpar
          </button>
        </div>
      </section>

      <section className="settings__section">
        <h2>Sobre</h2>
        <p className="settings__about">
          RetroArcade Hub v2.0.0 — Vite + React 19 + TypeScript.
          {hydrated ? '' : ' (carregando preferências…)'}
        </p>
      </section>

      <span className="visually-hidden" aria-live="polite">
        {hydrated ? 'Ajustes carregados.' : ''}
      </span>
    </div>
  );

  async function handleExport(e: React.MouseEvent) {
    e.preventDefault();
    const json = await storageService.exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `retroarcade-dados-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
};

function Toggle({
  label,
  pressed,
  onPress,
}: {
  label: string;
  pressed: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={pressed}
      onClick={onPress}
      className={pressed ? 'toggle toggle--on' : 'toggle'}
    >
      <span className="toggle__thumb" />
      <span className="toggle__label">{label}</span>
    </button>
  );
}
