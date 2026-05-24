// ABOUT: Style-switching integration tests for Board3D — verifies usePieceStyle drives
// ABOUT: OrnatePiece vs TexturedPiece selection without a WebGL context.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import type { GameState } from '../../../src/shared/game/types';
import type { UIState } from '../../../src/client/hooks/useGame';

// ─── ResizeObserver — not available in jsdom ─────────────────

class MockResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}
vi.stubGlobal('ResizeObserver', MockResizeObserver);

// ─── Three.js — stub constructors and types ──────────────────

vi.mock('three', () => ({
  Color: class { set() { return this; } },
  Vector3: class { },
  ShaderMaterial: class { },
  MeshStandardMaterial: class { },
  Mesh: class { },
  Group: class { },
  TextureLoader: class { },
  DoubleSide: 2,
  default: {},
}));

// ─── @react-three/fiber — Canvas as passthrough, hooks stubbed ─

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="r3f-canvas">{children}</div>
  ),
  useFrame: vi.fn(),
  useLoader: vi.fn().mockReturnValue({}),
  useThree: vi.fn().mockReturnValue({
    gl: {
      domElement: { parentElement: null },
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
    },
    camera: { aspect: 1, updateProjectionMatrix: vi.fn() },
  }),
}));

// ─── @react-three/drei — OrbitControls stubbed ───────────────

vi.mock('@react-three/drei', () => ({
  OrbitControls: () => null,
}));

// ─── usePieceStyle — controlled by each test ─────────────────

vi.mock('../../../src/client/hooks/usePieceStyle', () => ({
  usePieceStyle: vi.fn().mockReturnValue({ style: 'ornate', setStyle: vi.fn() }),
}));

// ─── OrnatePiece — renders a testid keyed on piece.id ────────

vi.mock('../../../src/client/components/game/OrnatePiece', () => ({
  default: ({ piece }: { piece: { id: string } }) => (
    <div data-testid={`ornate-piece-${piece.id}`} />
  ),
  OrnatePieceBody: () => <div data-testid="ornate-piece-body" />,
}));

// ─── TexturedPiece — renders a testid keyed on piece.id ──────

vi.mock('../../../src/client/components/game/TexturedPiece', () => ({
  default: ({ piece }: { piece: { id: string } }) => (
    <div data-testid={`textured-piece-${piece.id}`} />
  ),
  TexturedPieceBody: () => <div data-testid="textured-piece-body" />,
  PieceErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  getTextureUrl: vi.fn().mockReturnValue('/mock.png'),
}));

import { usePieceStyle } from '../../../src/client/hooks/usePieceStyle';
import Board3D from '../../../src/client/components/game/Board3D';

const mockUsePieceStyle = vi.mocked(usePieceStyle);

// ─── Minimal fixture data ─────────────────────────────────────

const emptyBoard = Array.from({ length: 11 }, () => Array(11).fill(null));

const minimalGameState: GameState = {
  board: emptyBoard,
  pieces: [
    { id: 'p1', type: 'defender', side: 'defenders', position: { row: 5, col: 5 } },
    { id: 'p2', type: 'attacker', side: 'attackers', position: { row: 0, col: 0 } },
  ],
  currentTurn: 'defenders',
  moveHistory: [],
  capturedByAttackers: [],
  capturedByDefenders: [],
  gameOver: false,
  winner: null,
  winReason: null,
  moveCount: 0,
  startTime: 0,
};

const minimalUiState: UIState = {
  selectedPiece: null,
  validMoves: [],
};

function renderBoard(style: 'ornate' | 'textured') {
  mockUsePieceStyle.mockReturnValue({ style, setStyle: vi.fn() });
  return render(
    <Board3D
      gameState={minimalGameState}
      uiState={minimalUiState}
      onSquareClick={vi.fn()}
      onPieceClick={vi.fn()}
      playerSide="defenders"
    />,
  );
}

// ─── Tests ────────────────────────────────────────────────────

describe('Board3D style-switching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls usePieceStyle to determine which piece component to render', () => {
    renderBoard('ornate');
    expect(mockUsePieceStyle).toHaveBeenCalled();
  });

  it('renders OrnatePiece for each piece when style is ornate', () => {
    renderBoard('ornate');
    expect(screen.getByTestId('ornate-piece-p1')).toBeInTheDocument();
    expect(screen.getByTestId('ornate-piece-p2')).toBeInTheDocument();
    expect(screen.queryByTestId('textured-piece-p1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('textured-piece-p2')).not.toBeInTheDocument();
  });

  it('renders TexturedPiece for each piece when style is textured', () => {
    renderBoard('textured');
    expect(screen.getByTestId('textured-piece-p1')).toBeInTheDocument();
    expect(screen.getByTestId('textured-piece-p2')).toBeInTheDocument();
    expect(screen.queryByTestId('ornate-piece-p1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ornate-piece-p2')).not.toBeInTheDocument();
  });
});
