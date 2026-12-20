/** Names up to this many characters fit on one line of the chapuzón. */
export const SPLASH_ONE_LINE = 16;
/** Largest letter, in `cqw` of the stage: one line, two lines. */
const MAX_ONE = 15;
const MAX_TWO = 12;
/** Usable width of a line, in `cqw`; the display font averages about 0.56 em per glyph. */
const LINE_CQW = 88;
const GLYPH_EM = 0.56;

/**
 * How a name floats in the chapuzón: one line up to 16 characters; longer names split in two at the
 * space closest to the middle (no space: one line), as large as fits.
 */
export function splashLayout(name: string): { lines: string[]; fontCqw: number } {
  const chars = Array.from(name);
  let lines = [name];
  if (chars.length > SPLASH_ONE_LINE) {
    let best = -1;
    chars.forEach((c, i) => {
      if (c === ' ' && (best < 0 || Math.abs(i - chars.length / 2) < Math.abs(best - chars.length / 2))) best = i;
    });
    if (best >= 0) lines = [chars.slice(0, best).join(''), chars.slice(best + 1).join('')];
  }
  const longest = Math.max(...lines.map((l) => Array.from(l).length));
  return { lines, fontCqw: Math.min(lines.length > 1 ? MAX_TWO : MAX_ONE, LINE_CQW / (longest * GLYPH_EM)) };
}
