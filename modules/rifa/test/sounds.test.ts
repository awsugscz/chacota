import { describe, expect, it } from 'vitest';
import type { OutStep, Round, WinnerStep } from '../src/model';
import { dueCues, soundCues } from '../src/web/sounds';

const a: OutStep = { entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 }; // revealed at 9 500
const b: OutStep = { entryId: 'L3', name: 'Dani', scene: 'micro72', startsAt: 20_000 }; // revealed at 29 000
const w: WinnerStep = { entryId: 'L0', name: 'Ana', startsAt: 40_000 }; // the crown lands at 41 800
const full: Round = { n: 1, k: 2, onOverboard: 'return', out: [a, b], winner: w };

describe('sounds', () => {
  it('soundCues: each overboard one at its reveal, the winner when the crown lands', () => {
    expect(soundCues(full)).toEqual([
      { key: '1:out:0', sound: 'alAgua', at: 9_500 },
      { key: '1:out:1', sound: 'alAgua', at: 29_000 },
      { key: '1:win', sound: 'ganador', at: 41_800 },
    ]);
    expect(soundCues({ ...full, out: [a], winner: null }).map((c) => c.key)).toEqual(['1:out:0']);
  });

  it('dueCues schedules what is ahead and what is barely late', () => {
    expect(dueCues(full, 9_000, new Set()).map((c) => c.inMs)).toEqual([500, 20_000, 32_800]);
    expect(dueCues(full, 9_999, new Set())[0]).toEqual({ key: '1:out:0', sound: 'alAgua', inMs: 0 });
  });

  it('dueCues skips what is more than LATE_MS late and what already played', () => {
    expect(dueCues(full, 10_001, new Set()).map((c) => c.key)).toEqual(['1:out:1', '1:win']);
    expect(dueCues(full, 9_000, new Set(['1:out:0'])).map((c) => c.key)).toEqual(['1:out:1', '1:win']);
    expect(dueCues(null, 0, new Set())).toEqual([]);
  });
});
