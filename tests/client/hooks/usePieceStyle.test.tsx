// ABOUT: Tests for usePieceStyle hook — localStorage persistence, default value, type union, shared context.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, render, screen, act } from '@testing-library/react';
import { usePieceStyle, PieceStyleProvider, type PieceStyle } from '../../../src/client/hooks/usePieceStyle';

const STORAGE_KEY = 'hnefatafl-piece-style';
const wrapper = PieceStyleProvider;

describe('usePieceStyle', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('defaults to ornate when localStorage is empty', () => {
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    expect(result.current.style).toBe('ornate');
  });

  it('reads an existing ornate value from localStorage', () => {
    localStorage.setItem(STORAGE_KEY, 'ornate');
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    expect(result.current.style).toBe('ornate');
  });

  it('reads an existing textured value from localStorage', () => {
    localStorage.setItem(STORAGE_KEY, 'textured');
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    expect(result.current.style).toBe('textured');
  });

  it('ignores unknown values in localStorage and falls back to ornate', () => {
    localStorage.setItem(STORAGE_KEY, 'classic');
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    expect(result.current.style).toBe('ornate');
  });

  it('setStyle updates the state', () => {
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    act(() => {
      result.current.setStyle('textured');
    });
    expect(result.current.style).toBe('textured');
  });

  it('setStyle persists the value to localStorage', () => {
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    act(() => {
      result.current.setStyle('textured');
    });
    expect(localStorage.getItem(STORAGE_KEY)).toBe('textured');
  });

  it('setStyle back to ornate persists ornate', () => {
    const { result } = renderHook(() => usePieceStyle(), { wrapper });
    act(() => { result.current.setStyle('textured'); });
    act(() => { result.current.setStyle('ornate'); });
    expect(result.current.style).toBe('ornate');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('ornate');
  });

  it('new hook instance picks up value written by previous setStyle', () => {
    const { result: a } = renderHook(() => usePieceStyle(), { wrapper });
    act(() => { a.current.setStyle('textured'); });

    const { result: b } = renderHook(() => usePieceStyle(), { wrapper });
    expect(b.current.style).toBe('textured');
  });

  it('two consumers under one provider share state', () => {
    let setStyleRef: ((s: PieceStyle) => void) | null = null;
    const Consumer1 = () => { const { setStyle } = usePieceStyle(); setStyleRef = setStyle; return null; };
    const Consumer2 = () => { const { style } = usePieceStyle(); return <span data-testid="style">{style}</span>; };
    render(<PieceStyleProvider><Consumer1 /><Consumer2 /></PieceStyleProvider>);
    act(() => setStyleRef!('textured'));
    expect(screen.getByTestId('style').textContent).toBe('textured');
  });
});
