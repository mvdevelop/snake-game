import React, { useCallback, useRef } from 'react';
import type { Direction } from '@core/types';
import './virtualpad.css';

export interface VirtualPadProps {
  /** Called when a direction is pressed (edge-triggered). */
  onDirectionChange: (dir: Direction) => void;
  /** Shows the pad only on touch devices. Default: true. */
  showOnTouchOnly?: boolean;
}

/**
 * Responsive D-pad for mobile / touch play. Emits the same `Direction`
 * values the keyboard produces, so games only need one input handler.
 * Touch targets are 56px (>= 44px accessibility minimum).
 */
export const VirtualPad: React.FC<VirtualPadProps> = ({ onDirectionChange, showOnTouchOnly = true }) => {
  const activeRef = useRef<Direction | null>(null);

  const press = useCallback(
    (dir: Direction) => (e: React.TouchEvent | React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeRef.current === dir) return; // ignore repeats while held
      activeRef.current = dir;
      onDirectionChange(dir);
    },
    [onDirectionChange],
  );

  const release = useCallback(() => {
    activeRef.current = null;
  }, []);

  const button = (dir: Direction, label: string, path: string) => (
    <button
      className={`vp-btn vp-btn--${dir.toLowerCase()}`}
      onTouchStart={press(dir)}
      onTouchEnd={release}
      onTouchCancel={release}
      onMouseDown={press(dir)}
      onMouseUp={release}
      onMouseLeave={release}
      aria-label={label}
      type="button"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d={path} fill="currentColor" />
      </svg>
    </button>
  );

  if (showOnTouchOnly) {
    return (
      <div className="virtual-pad virtual-pad--touch-only">
        <div className="virtual-pad__dpad">
          {button('UP', 'Cima', 'M12 5l-7 7h14l-7-7z')}
          {button('LEFT', 'Esquerda', 'M5 12l7-7v14l-7-7z')}
          <div className="vp-btn vp-btn--center" aria-hidden="true" />
          {button('RIGHT', 'Direita', 'M19 12l-7 7V5l7-7z')}
          {button('DOWN', 'Baixo', 'M12 19l7-7H5l7 7z')}
        </div>
      </div>
    );
  }

  return (
    <div className="virtual-pad">
      <div className="virtual-pad__dpad">
        {button('UP', 'Cima', 'M12 5l-7 7h14l-7-7z')}
        {button('LEFT', 'Esquerda', 'M5 12l7-7v14l-7-7z')}
        <div className="vp-btn vp-btn--center" aria-hidden="true" />
        {button('RIGHT', 'Direita', 'M19 12l-7 7V5l7-7z')}
        {button('DOWN', 'Baixo', 'M12 19l7-7H5l7 7z')}
      </div>
    </div>
  );
};
