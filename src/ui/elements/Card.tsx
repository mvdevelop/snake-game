import React from 'react';
import './card.css';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  /** Adds hover elevation/outline (used by game cards in the hub menu). */
  interactive?: boolean;
}

/** Surface container with elevation — the base of the design system. */
export const Card: React.FC<CardProps> = ({ children, className = '', interactive = false }) => {
  return (
    <div className={['ui-card', interactive ? 'ui-card--interactive' : '', className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
};
