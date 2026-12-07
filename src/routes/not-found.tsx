import React from 'react';
import { Link } from 'react-router';

/**
 * 404 fallback for unknown routes.
 */
export const NotFound: React.FC = () => (
  <div className="scores" role="status" style={{ alignItems: 'center', textAlign: 'center' }}>
    <span style={{ fontSize: '3.5rem' }} aria-hidden="true">
      🕹️
    </span>
    <h1 style={{ margin: '8px 0' }}>Página não encontrada</h1>
    <p style={{ color: 'var(--text-secondary)', margin: '0 0 24px' }}>
      Esse endereço não existe no hub.
    </p>
    <Link to="/" className="ui-btn ui-btn--primary ui-btn--pill" style={{ display: 'inline-flex' }}>
      ← Voltar ao início
    </Link>
  </div>
);
