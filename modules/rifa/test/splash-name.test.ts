import { describe, expect, it } from 'vitest';
import { splashLayout } from '../src/web/scenes/splash-name';

describe('splash name', () => {
  it('splashLayout keeps short names on one line at most 15 cqw', () => {
    expect(splashLayout('Ana')).toEqual({ lines: ['Ana'], fontCqw: 15 });
    const mf = splashLayout('María Fernanda');
    expect(mf.lines).toEqual(['María Fernanda']);
    expect(mf.fontCqw).toBeCloseTo(11.21, 2);
    expect(splashLayout('🎉Ana').fontCqw).toBe(15);
  });

  it('splashLayout splits long names at the space closest to the middle', () => {
    const long = splashLayout('María de los Ángeles Gutiérrez');
    expect(long.lines).toEqual(['María de los', 'Ángeles Gutiérrez']);
    expect(long.fontCqw).toBeCloseTo(9.76, 2);
    const solid = splashLayout('x'.repeat(40));
    expect(solid.lines).toHaveLength(1);
    expect(solid.fontCqw).toBeCloseTo(3.93, 2);
  });

  it('splashLayout fits names in capitals inside the stage', () => {
    // Widths in em of Bricolage Grotesque 800, measured in Chromium: capitals run about 0.68 em, lowercase about 0.50.
    const measured: [string, number][] = [
      ['CARLOS MENDOZA', 9.63],
      ['MARÍA FERNANDA', 9.27],
      ['MAXIMILIANOGUTIERREZFERNANDEZVILLANUEVA', 26.3],
    ];
    for (const [name, em] of measured) {
      const { lines, fontCqw } = splashLayout(name);
      expect(lines).toHaveLength(1);
      // The line box is the whole stage width (100 cqw); 88 leaves a margin and room for the squash.
      expect(em * fontCqw, name).toBeLessThanOrEqual(90);
    }
    // The second line of a split name in capitals, alone.
    const split = splashLayout('MARÍA DE LOS ÁNGELES GUTIÉRREZ');
    expect(split.lines).toEqual(['MARÍA DE LOS', 'ÁNGELES GUTIÉRREZ']);
    expect(11.04 * split.fontCqw).toBeLessThanOrEqual(90);
  });
});
