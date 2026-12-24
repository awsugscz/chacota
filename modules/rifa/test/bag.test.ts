import { describe, expect, it } from 'vitest';
import { applyStep, drawStep, isPlaying, poolOf, resetBag, setStatus, winOf, withResetMark } from '../src/bag';
import type { BagEntry, OutStep, RifaState, Round, WinnerStep } from '../src/model';

const seq = (...xs: number[]) => { let i = 0; return (max: number) => xs[i++ % xs.length]! % max; };
const bag = (out: string[] = [], won: string[] = []): BagEntry[] =>
  ['Ana', 'Beto', 'Cata', 'Dani'].map((name, i) => {
    const id = `L${i}`;
    return { id, name, status: won.includes(id) ? 'won' : out.includes(id) ? 'out' : 'bag' };
  });
const base: RifaState = { mode: 'list', overboard: 2, onOverboard: 'return', opened: true, discarded: [], won: [], winners: [], rounds: 0, round: null };

const a: OutStep = { entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 };
const b: OutStep = { entryId: 'L3', name: 'Dani', scene: 'micro72', startsAt: 20_000 };
const w: WinnerStep = { entryId: 'L0', name: 'Ana', startsAt: 40_000 };
const full: Round = { n: 1, k: 2, onOverboard: 'return', out: [a, b], winner: w };
const holding: Round = { ...full, out: [a], winner: null };

describe('bag', () => {
  it('a new round starts with its first step, LEAD_MS from now', () => {
    expect(drawStep(bag(), base, 1_000, seq(1, 1))).toEqual({
      n: 1,
      k: 2,
      onOverboard: 'return',
      winner: null,
      out: [{ entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 }],
    });
  });

  it('k is min(X, pool − 1); with one in the bag the first step is the winner', () => {
    expect(drawStep(bag(['L2', 'L3']), base, 0, seq(0))!.k).toBe(1);
    expect(drawStep(bag(['L1', 'L2', 'L3']), base, 0, seq(0))).toEqual({
      n: 1,
      k: 0,
      onOverboard: 'return',
      out: [],
      winner: { entryId: 'L0', name: 'Ana', startsAt: 1_500 },
    });
  });

  it("the next step draws from the bag minus this round's overboard ones", () => {
    const r = drawStep(bag(), { ...base, rounds: 1, round: holding }, 30_000, seq(1, 3))!;
    expect(r.out[1]).toEqual({ entryId: 'L2', name: 'Cata', scene: 'micro72', startsAt: 31_500 });
    expect(r).toMatchObject({ n: 1, k: 2, winner: null });
  });

  it('after k overboard steps comes the winner', () => {
    const two: Round = { ...holding, out: [a, { ...b, entryId: 'L2', name: 'Cata' }] };
    expect(drawStep(bag(), { ...base, rounds: 1, round: two }, 30_000, seq(1))!.winner).toEqual({ entryId: 'L3', name: 'Dani', startsAt: 31_500 });
  });

  it('fewer than two in the pool: the winner comes early', () => {
    const r = drawStep(bag(['L0', 'L2']), { ...base, rounds: 1, round: holding }, 30_000, seq(0))!;
    expect(r.out).toHaveLength(1);
    expect(r.winner).toEqual({ entryId: 'L3', name: 'Dani', startsAt: 31_500 });
  });

  it('a round that is over starts the next one; an empty pool draws nothing', () => {
    const r = drawStep(bag([], ['L0']), { ...base, rounds: 1, round: full }, 46_000, seq(0, 0))!;
    expect(r).toMatchObject({ n: 2, out: [{ entryId: 'L1', startsAt: 47_500 }], winner: null });
    expect(drawStep(bag(['L0', 'L1', 'L2', 'L3']), base, 0, seq(0))).toBeNull();
    expect(drawStep(bag(['L0', 'L2', 'L3']), { ...base, rounds: 1, round: holding }, 30_000, seq(0))).toBeNull();
  });

  it('applyStep marks only the new steps', () => {
    expect(applyStep(base, holding)).toMatchObject({ discarded: [], won: [], winners: [], rounds: 1, round: holding });
    const d: RifaState = { ...base, onOverboard: 'discard' };
    expect(applyStep(d, { ...holding, onOverboard: 'discard' }).discarded).toEqual(['L1']);
    const won = applyStep(applyStep(base, holding), full);
    expect(won.won).toEqual(['L0']);
    expect(won.winners).toEqual([{ kind: 'win', round: 1, entryId: 'L0', name: 'Ana' }]);
    // A state that skipped a step applies both.
    expect(applyStep(d, { ...full, onOverboard: 'discard' })).toMatchObject({ discarded: ['L1', 'L3'], won: ['L0'] });
  });

  it('isPlaying until the winner scene ends; a round without its winner is always playing', () => {
    expect(isPlaying({ round: holding }, 1e12)).toBe(true);
    expect(isPlaying({ round: full }, 45_999)).toBe(true);
    expect(isPlaying({ round: full }, 46_000)).toBe(false);
    expect(isPlaying({ round: null }, 0)).toBe(false);
  });

  it("poolOf leaves out the round's overboard ones and who is not in the bag", () => {
    expect(poolOf(bag(['L2']), holding)).toEqual([
      { id: 'L0', name: 'Ana' },
      { id: 'L3', name: 'Dani' },
    ]);
    expect(poolOf(bag(['L2']), null)).toHaveLength(3);
  });

  it('winners never toggle and reset brings everyone back with one marker', () => {
    const s = applyStep(applyStep(base, holding), full);
    expect(setStatus(s, 'L0', 'out')).toEqual(s);
    expect(setStatus(s, 'L3', 'out').discarded).toEqual(['L3']);
    expect(setStatus(setStatus(s, 'L3', 'out'), 'L3', 'bag').discarded).toEqual([]);
    const z = resetBag(s);
    expect(z.discarded).toEqual([]);
    expect(z.won).toEqual([]);
    expect(z.winners.at(-1)).toEqual({ kind: 'reset' });
    expect(resetBag(z).winners).toEqual(z.winners);
    expect(resetBag(base).winners).toEqual([]);
  });

  it('winOf and withResetMark are the rules the screens share', () => {
    expect(winOf(1, w)).toEqual({ kind: 'win', round: 1, entryId: 'L0', name: 'Ana' });
    expect(withResetMark([])).toEqual([]);
    expect(withResetMark([winOf(1, w)])).toEqual([winOf(1, w), { kind: 'reset' }]);
    const marked = withResetMark([winOf(1, w)]);
    expect(withResetMark(marked)).toBe(marked);
  });
});
