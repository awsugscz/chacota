import { describe, expect, it } from 'vitest';
import { splashLayout } from '../src/web/scenes/splash-name';

describe('splash name', () => {
  it('splashLayout keeps short names on one line at most 15 cqw', () => {
    expect(splashLayout('Ana')).toEqual({ lines: ['Ana'], fontCqw: 15 });
    const mf = splashLayout('María Fernanda');
    expect(mf.lines).toEqual(['María Fernanda']);
    expect(mf.fontCqw).toBeCloseTo(11.22, 2);
    // Characters, not UTF-16 units: an emoji counts once.
    expect(splashLayout('🎉Ana').fontCqw).toBe(15);
  });

  it('splashLayout splits long names at the space closest to the middle', () => {
    const long = splashLayout('María de los Ángeles Gutiérrez');
    expect(long.lines).toEqual(['María de los', 'Ángeles Gutiérrez']);
    expect(long.fontCqw).toBeCloseTo(9.24, 2);
    const solid = splashLayout('x'.repeat(40));
    expect(solid.lines).toHaveLength(1);
    expect(solid.fontCqw).toBeCloseTo(3.93, 2);
  });
});
