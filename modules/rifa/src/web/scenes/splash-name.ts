/** Names up to this many characters fit on one line of the chapuzón. */
export const SPLASH_ONE_LINE = 16;
/** Largest letter, in `cqw` of the stage: one line, two lines. */
const MAX_ONE = 15;
const MAX_TWO = 12;
/** Usable width of a line, in `cqw`. */
const LINE_CQW = 88;

/**
 * About how wide a glyph of the display font (Bricolage Grotesque 800) is, in em: capitals run
 * much wider than lowercase, so a name typed in capitals needs a smaller size to fit.
 */
function glyphEm(c: string): number {
  if (/\p{Extended_Pictographic}/u.test(c)) return 1;
  if (c === 'M' || c === 'W') return 0.95;
  if (c === 'm' || c === 'w') return 0.8;
  if (/[\sIiíìïîlj.,:;'’!|]/u.test(c)) return 0.3;
  if (/[\p{Lu}\p{N}]/u.test(c)) return 0.7;
  return 0.56;
}

const widthEm = (line: string) => Array.from(line).reduce((sum, c) => sum + glyphEm(c), 0);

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
  const widest = Math.max(...lines.map(widthEm));
  return { lines, fontCqw: Math.min(lines.length > 1 ? MAX_TWO : MAX_ONE, LINE_CQW / widest) };
}
