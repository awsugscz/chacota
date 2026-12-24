import { describe, expect, it } from 'vitest';
import type { OutStep, Round, WinnerStep } from '../src/model';
import { isAhead, newSteps, nextBoundary, progressOf, revealedOut, roundEndsAt, roundOver, stepAt, stepDone } from '../src/timeline';

// Ana (L0) wins after Beto (L1, globazo) and Dani (L3, micro72); each step pressed some time after the last ended.
const a: OutStep = { entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 }; // revealed at 9 500
const b: OutStep = { entryId: 'L3', name: 'Dani', scene: 'micro72', startsAt: 20_000 }; // revealed at 29 000
const w: WinnerStep = { entryId: 'L0', name: 'Ana', startsAt: 40_000 }; // ends at 46 000
const full: Round = { n: 1, k: 2, onOverboard: 'return', out: [a, b], winner: w };
const holding: Round = { ...full, out: [a], winner: null };
const solo: Round = { n: 1, k: 0, onOverboard: 'return', out: [], winner: { ...w, startsAt: 2_500 } };

describe('timeline', () => {
  it('stepAt walks waiting, out, splash, winner and done', () => {
    expect(stepAt(holding, 1_000)).toEqual({ kind: 'waiting', inMs: 1_500 });
    expect(stepAt(holding, 3_700)).toEqual({ kind: 'out', index: 0, elapsed: 1_200 });
    expect(stepAt(holding, 9_500)).toEqual({ kind: 'splash', index: 0, elapsed: 0 });
    expect(stepAt(full, 20_000)).toEqual({ kind: 'out', index: 1, elapsed: 0 });
    expect(stepAt(full, 30_000)).toEqual({ kind: 'splash', index: 1, elapsed: 1_000 });
    expect(stepAt(full, 40_010)).toEqual({ kind: 'winner', elapsed: 10 });
    expect(stepAt(full, 46_000)).toEqual({ kind: 'done' });
    expect(stepAt(solo, 1_000)).toEqual({ kind: 'waiting', inMs: 1_500 });
    expect(stepAt(solo, 2_500)).toEqual({ kind: 'winner', elapsed: 0 });
  });

  it('stepAt holds the splash until the next step', () => {
    expect(stepAt(holding, 69_500)).toEqual({ kind: 'splash', index: 0, elapsed: 60_000 });
    // The lead of the next step still shows the last splash.
    expect(stepAt(full, 19_999)).toEqual({ kind: 'splash', index: 0, elapsed: 10_499 });
    expect(stepAt(full, 39_999)).toEqual({ kind: 'splash', index: 1, elapsed: 10_999 });
  });

  it('stepDone, roundEndsAt and roundOver', () => {
    expect(stepDone(holding, 9_499)).toBe(false);
    expect(stepDone(holding, 9_500)).toBe(true);
    expect(stepDone(full, 39_000)).toBe(false);
    expect(stepDone(full, 46_000)).toBe(true);
    expect(roundEndsAt(full)).toBe(46_000);
    expect(roundEndsAt(holding)).toBeNull();
    expect(roundOver(full, 45_999)).toBe(false);
    expect(roundOver(full, 46_000)).toBe(true);
    expect(roundOver(holding, 1e12)).toBe(false);
  });

  it('nextBoundary walks starts, reveals, the winner and the end, and stops while holding', () => {
    expect([1_000, 2_500, 9_500, 20_000, 29_000, 40_000, 46_000].map((t) => nextBoundary(full, t))).toEqual([
      2_500, 9_500, 20_000, 29_000, 40_000, 46_000, undefined,
    ]);
    expect(nextBoundary(holding, 9_500)).toBeUndefined();
    expect(nextBoundary(null, 0)).toBeUndefined();
  });

  it('revealedOut lists the overboard ones whose scene ended', () => {
    expect(revealedOut(full, 9_499)).toEqual([]);
    expect(revealedOut(full, 9_500)).toEqual([a]);
    expect(revealedOut(full, 29_000)).toEqual([a, b]);
    expect(revealedOut(null, 0)).toEqual([]);
  });

  it('progress: isAhead and newSteps', () => {
    expect(progressOf(null)).toEqual({ n: 0, steps: 0 });
    expect(progressOf(full)).toEqual({ n: 1, steps: 3 });
    expect(isAhead(full, { n: 1, steps: 2 })).toBe(true);
    expect(isAhead(holding, { n: 1, steps: 1 })).toBe(false);
    expect(isAhead({ ...holding, n: 2 }, { n: 1, steps: 3 })).toBe(true);
    expect(newSteps(full, { n: 1, steps: 1 })).toEqual({ out: [b], winner: w });
    expect(newSteps(full, { n: 0, steps: 0 })).toEqual({ out: [a, b], winner: w });
    expect(newSteps(holding, { n: 1, steps: 1 })).toEqual({ out: [], winner: null });
  });
});
