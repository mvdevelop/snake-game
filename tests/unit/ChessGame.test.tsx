import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ChessGame } from '@games/chess/ChessGame';

function renderChess() {
  return render(
    <MemoryRouter>
      <ChessGame />
    </MemoryRouter>,
  );
}

describe('ChessGame', () => {
  it('renders the 64-square board in the initial position', () => {
    const { container } = renderChess();
    expect(container.querySelectorAll('.chess-square')).toHaveLength(64);
    // a8 holds the black rook, d1 holds the white queen, e5 is empty.
    expect(screen.getByRole('button', { name: 'a8, preta, torre' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'd1, branca, rainha' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'e5, vazia' })).toBeDefined();
  });

  it('moves a piece and enables undo in two-player mode', async () => {
    const user = userEvent.setup();
    renderChess();
    // Two-player mode: undo becomes available after a single move (run > 1).
    await user.click(screen.getByRole('button', { name: '2 Jogadores' }));
    // Select the e2 pawn, then play e4 (the square now holds a white pawn).
    await user.click(screen.getByRole('button', { name: 'e2, branca, peão' }));
    await user.click(screen.getByRole('button', { name: 'e4, vazia' }));
    expect(screen.getByRole('button', { name: 'e4, branca, peão' })).toBeDefined();
    // Undo is enabled in two-player mode after the move.
    expect(screen.getByRole('button', { name: 'Desfazer lance' })).not.toBeDisabled();
  });

  it('exposes the mode / difficulty / colour controls', () => {
    renderChess();
    expect(screen.getByRole('button', { name: '2 Jogadores' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Difícil' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Pretas' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Nova partida' })).toBeDefined();
  });
});
