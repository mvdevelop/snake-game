import React, { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Catches render errors and shows a friendly fallback with a retry action.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Log for monitoring (placeholder for Sentry in the roadmap).
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" style={{ padding: 24, textAlign: 'center' }}>
          <h2 style={{ color: 'var(--text-primary)' }}>Algo deu errado</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{this.state.message}</p>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            style={{
              padding: '10px 20px',
              marginTop: 12,
              background: 'var(--primary)',
              color: '#fff',
              border: 'none',
              borderRadius: 999,
              cursor: 'pointer',
            }}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Specialised boundary for individual games: resets *only* that game's
 * subtree so a crashing game doesn't take down the whole shell.
 */
export class GameErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" style={{ padding: 48, textAlign: 'center' }}>
          <p style={{ fontSize: '2.5rem' }} aria-hidden="true">
            💥
          </p>
          <h2 style={{ color: 'var(--text-primary)' }}>Este jogo travou</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{this.state.message}</p>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            style={{
              padding: '10px 24px',
              marginTop: 12,
              background: 'var(--primary)',
              color: '#fff',
              border: 'none',
              borderRadius: 999,
              cursor: 'pointer',
            }}
            type="button"
          >
            Reiniciar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
