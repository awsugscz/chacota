import { describe, expect, it } from 'vitest';
import type { OnOverboard, OutStep, RifaEvent, Round, WinnerStep } from '../src/model';
import { applyPhoneEvent, initialPhoneData, phoneView, revealedWins } from '../src/web/phone-state';

// P1 (globazo) and P3 (micro72) go overboard, then P0 wins.
const a: OutStep = { entryId: 'P1', name: 'Beto', scene: 'globazo', startsAt: 2_500 }; // revealed at 9 500
const b: OutStep = { entryId: 'P3', name: 'Dani', scene: 'micro72', startsAt: 20_000 }; // revealed at 29 000
const w: WinnerStep = { entryId: 'P0', name: 'Ana', startsAt: 40_000 }; // ends at 46 000
const full: Round = { n: 1, k: 2, onOverboard: 'discard', out: [a, b], winner: w };
const holding: Round = { ...full, out: [a], winner: null };
const as = (r: Round, onOverboard: OnOverboard): Round => ({ ...r, onOverboard });
const step = (round: Round): RifaEvent => ({ type: 'rifa.step', round });

describe('phoneView while a round plays', () => {
  it('a spectator sees the scene, from the wait to the winner', () => {
    for (const now of [1_000, 2_500, 20_100, 40_000, 45_999]) expect(phoneView('P2', 'bag', full, now)).toEqual({ kind: 'scene' });
    // Discarded earlier, or a winner of an earlier round: still a spectator.
    expect(phoneView('P4', 'out', full, 2_500)).toEqual({ kind: 'scene' });
    expect(phoneView('P5', 'won', full, 40_000)).toEqual({ kind: 'scene' });
  });

  it('a spectator watches the scene while the presenter holds', () => {
    expect(phoneView('P2', 'bag', holding, 69_500)).toEqual({ kind: 'scene' });
  });

  it('one who goes overboard floods from their reveal, while the presenter holds and through the winner', () => {
    expect(phoneView('P1', 'out', holding, 9_499)).toEqual({ kind: 'scene' });
    expect(phoneView('P1', 'out', holding, 9_500)).toEqual({ kind: 'flood', onOverboard: 'discard' });
    expect(phoneView('P1', 'out', holding, 69_500)).toEqual({ kind: 'flood', onOverboard: 'discard' });
    expect(phoneView('P1', 'out', full, 40_010)).toEqual({ kind: 'flood', onOverboard: 'discard' });
    expect(phoneView('P3', 'out', full, 28_999)).toEqual({ kind: 'scene' });
    expect(phoneView('P3', 'out', full, 29_000)).toEqual({ kind: 'flood', onOverboard: 'discard' });
  });

  it('the flood says they are back in the bag when the round returns them, or a change made by hand', () => {
    expect(phoneView('P1', 'bag', as(holding, 'return'), 9_500)).toEqual({ kind: 'flood', onOverboard: 'return' });
    // Discarded by the presenter while the round played, although the round returns them.
    expect(phoneView('P1', 'out', as(holding, 'return'), 9_500)).toEqual({ kind: 'flood', onOverboard: 'discard' });
  });

  it('the winner sees their win from the start of the winner step', () => {
    expect(phoneView('P0', 'won', full, 39_999)).toEqual({ kind: 'scene' });
    expect(phoneView('P0', 'won', full, 40_000)).toEqual({ kind: 'won', round: 1 });
    expect(phoneView('P0', 'won', full, 45_999)).toEqual({ kind: 'won', round: 1 });
  });
});

describe('phoneView with no round playing', () => {
  it('shows the status when there was no round yet', () => {
    expect(phoneView('P0', 'bag', null, 0)).toEqual({ kind: 'idle', status: 'bag' });
    expect(phoneView('P0', 'out', null, 0)).toEqual({ kind: 'idle', status: 'out' });
    expect(phoneView('P0', 'won', null, 0)).toEqual({ kind: 'idle', status: 'won' });
  });

  it('after the round the flood and the win stay until another one', () => {
    expect(phoneView('P1', 'out', full, 46_000)).toEqual({ kind: 'flood', onOverboard: 'discard' });
    expect(phoneView('P3', 'out', full, 106_000)).toEqual({ kind: 'flood', onOverboard: 'discard' });
    expect(phoneView('P0', 'won', full, 46_000)).toEqual({ kind: 'won', round: 1 });
    expect(phoneView('P2', 'bag', full, 46_000)).toEqual({ kind: 'idle', status: 'bag' });
    expect(phoneView('P4', 'out', full, 46_000)).toEqual({ kind: 'idle', status: 'out' });
    expect(phoneView('P5', 'won', full, 46_000)).toEqual({ kind: 'idle', status: 'won' });
  });

  it('follows the status once it changed after the round', () => {
    // Put back in the bag by hand, or after a reset (the phone reloaded and still has the last round).
    expect(phoneView('P1', 'bag', full, 46_000)).toEqual({ kind: 'flood', onOverboard: 'return' });
    expect(phoneView('P0', 'bag', full, 46_000)).toEqual({ kind: 'idle', status: 'bag' });
  });
});

describe('revealedWins', () => {
  it("revealedWins hides the round's win until the winner starts", () => {
    const r: Round = { ...full, n: 3 };
    expect(revealedWins([1, 3], r, 39_999)).toEqual([1]);
    expect(revealedWins([1, 3], r, 40_000)).toEqual([1, 3]);
    expect(revealedWins([1, 3], r, 46_000)).toEqual([1, 3]);
    expect(revealedWins([1], { ...holding, n: 3 }, 9_500)).toEqual([1]);
    expect(revealedWins([2], null, 0)).toEqual([2]);
  });
});

describe('phone data', () => {
  const blank = initialPhoneData({});

  it('starts in the bag with no round when the snapshot is empty', () => {
    expect(blank).toEqual({ status: 'bag', round: null, wins: [], seen: { n: 0, steps: 0 } });
    expect(initialPhoneData({ status: 'won', round: full, wins: [1] })).toEqual({ status: 'won', round: full, wins: [1], seen: { n: 1, steps: 3 } });
  });

  it("the winner's mark and win come with the winner step", () => {
    const d1 = applyPhoneEvent(blank, 'P0', step(holding));
    expect(d1).toEqual({ status: 'bag', round: holding, wins: [], seen: { n: 1, steps: 1 } });
    expect(applyPhoneEvent(d1, 'P0', step(full))).toEqual({ status: 'won', round: full, wins: [1], seen: { n: 1, steps: 3 } });
  });

  it('a step marks what the server marked at its pick, for this phone only', () => {
    expect(applyPhoneEvent(blank, 'P1', step(holding))).toMatchObject({ status: 'out', wins: [] });
    expect(applyPhoneEvent(blank, 'P1', step(as(holding, 'return')))).toMatchObject({ status: 'bag' });
    expect(applyPhoneEvent(blank, 'P2', step(holding))).toMatchObject({ status: 'bag', round: holding });
    // A phone that missed a step marks it too.
    expect(applyPhoneEvent(blank, 'P3', step(full))).toMatchObject({ status: 'out' });
  });

  it('a step it has seen is not applied again; a reset keeps what it saw', () => {
    const played = applyPhoneEvent(applyPhoneEvent(blank, 'P1', step(holding)), 'P1', step(full));
    const restored = applyPhoneEvent(played, 'P1', { type: 'rifa.bag', changes: { P1: 'bag' } });
    expect(applyPhoneEvent(restored, 'P1', step(full))).toBe(restored);
    expect(applyPhoneEvent(restored, 'P1', step(holding))).toBe(restored);
    const reset = applyPhoneEvent(played, 'P1', { type: 'rifa.bag', reset: true });
    expect(reset).toEqual({ status: 'bag', round: null, wins: [], seen: { n: 1, steps: 3 } });
    expect(applyPhoneEvent(reset, 'P1', step(full))).toBe(reset);
  });

  it('bag changes set its own status only', () => {
    expect(applyPhoneEvent(blank, 'P0', { type: 'rifa.bag', changes: { P0: 'out', P1: 'bag' } }).status).toBe('out');
    expect(applyPhoneEvent(blank, 'P0', { type: 'rifa.bag', changes: { P1: 'out' } })).toBe(blank);
  });
});
