// ABOUT: Smoke tests for TexturedPiece — getTextureUrl path correctness.
// ABOUT: Component rendering tests are excluded; WebGL is not available in jsdom.

import { describe, it, expect } from 'vitest';
import { getTextureUrl } from '../../../src/client/components/game/TexturedPiece';

describe('getTextureUrl', () => {
  it('returns correct path for king front', () => {
    expect(getTextureUrl('king', 'front')).toBe('/textures/king/front.png');
  });

  it('returns correct path for king back', () => {
    expect(getTextureUrl('king', 'back')).toBe('/textures/king/back.png');
  });

  it('returns correct path for king left', () => {
    expect(getTextureUrl('king', 'left')).toBe('/textures/king/left.png');
  });

  it('returns correct path for king right', () => {
    expect(getTextureUrl('king', 'right')).toBe('/textures/king/right.png');
  });

  it('returns correct path for warrior front', () => {
    expect(getTextureUrl('warrior', 'front')).toBe('/textures/warrior/front.png');
  });

  it('returns correct path for warrior back', () => {
    expect(getTextureUrl('warrior', 'back')).toBe('/textures/warrior/back.png');
  });

  it('returns correct path for warrior left', () => {
    expect(getTextureUrl('warrior', 'left')).toBe('/textures/warrior/left.png');
  });

  it('returns correct path for warrior right', () => {
    expect(getTextureUrl('warrior', 'right')).toBe('/textures/warrior/right.png');
  });
});
