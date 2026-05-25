// ABOUT: Context and hook for piece style preference — single shared state across all consumers.
// ABOUT: PieceStyleProvider must wrap the app; usePieceStyle reads from the nearest provider.

import { createContext, useContext, useState, useCallback } from 'react';
import type { ReactNode } from 'react';

export type PieceStyle = 'ornate' | 'textured';

const STORAGE_KEY = 'hnefatafl-piece-style';
const VALID_STYLES = new Set<string>(['ornate', 'textured']);

function readStorage(): PieceStyle {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && VALID_STYLES.has(stored)) return stored as PieceStyle;
  } catch { /* localStorage unavailable */ }
  return 'ornate';
}

interface PieceStyleContextValue {
  style: PieceStyle;
  setStyle: (style: PieceStyle) => void;
}

const PieceStyleContext = createContext<PieceStyleContextValue | null>(null);

export function PieceStyleProvider({ children }: { children: ReactNode }) {
  const [style, setStyleState] = useState<PieceStyle>(readStorage);

  const setStyle = useCallback((newStyle: PieceStyle) => {
    setStyleState(newStyle);
    try {
      localStorage.setItem(STORAGE_KEY, newStyle);
    } catch { /* localStorage unavailable */ }
  }, []);

  return (
    <PieceStyleContext.Provider value={{ style, setStyle }}>
      {children}
    </PieceStyleContext.Provider>
  );
}

export function usePieceStyle(): PieceStyleContextValue {
  const ctx = useContext(PieceStyleContext);
  if (!ctx) throw new Error('usePieceStyle must be used within PieceStyleProvider');
  return ctx;
}
