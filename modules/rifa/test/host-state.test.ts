import { describe, expect, it } from 'vitest';
import type { BagEntry, OnOverboard, OutStep, RifaEvent, Round, WinnerStep, WinnersItem } from '../src/model';
import {
  advanceState,
  applyBagEvent,
  applyBagReply,
  applyEntriesEvent,
  applyHostEvent,
  chipScale,
  visibleEntries,
  visibleWinners,
  type HostData,
} from '../src/web/host-state';

const names = ['Ana', 'Beto', 'Cata', 'Dani', 'Eli', 'Fer'];
const bag = (): BagEntry[] => names.map((name, i) => ({ id: `L${i}`, name, status: 'bag' }));
const statusOf = (entries: BagEntry[]) => Object.fromEntries(entries.map((e) => [e.id, e.status]));
// Beto (L1) and Dani (L3) go overboard, then Ana (L0) wins.
const a: OutStep = { entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 }; // revealed at 9 500
const b: OutStep = { entryId: 'L3', name: 'Dani', scene: 'micro72', startsAt: 20_000 }; // revealed at 29 000
const w: WinnerStep = { entryId: 'L0', name: 'Ana', startsAt: 40_000 }; // ends at 46 000
const full: Round = { n: 1, k: 2, onOverboard: 'return', out: [a, b], winner: w };
const holding: Round = { ...full, out: [a], winner: null };
const two: Round = { ...full, winner: null };
const as = (r: Round, onOverboard: OnOverboard): Round => ({ ...r, onOverboard });
const step = (round: Round): RifaEvent => ({ type: 'rifa.step', round });
const empty: HostData = { entries: bag(), winners: [], rounds: 0, round: null };

describe('advanceState', () => {
  it('advanceState walks open, draw, the overboard steps, the champion and back', () => {
    expect(advanceState({ opened: false, round: null, inBag: 6, pool: 6 }, 0)).toEqual({ label: 'open', disabled: false });
    expect(advanceState({ opened: true, round: null, inBag: 6, pool: 6 }, 0)).toEqual({ label: 'draw', disabled: false });
    expect(advanceState({ opened: true, round: null, inBag: 0, pool: 0 }, 0)).toEqual({ label: 'draw', disabled: true });
    expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 5 }, 1_000)).toEqual({ label: 'outPlaying', disabled: true, n: 1, total: 2 });
    expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 5 }, 9_499)).toEqual({ label: 'outPlaying', disabled: true, n: 1, total: 2 });
    expect(advanceState({ opened: true, round: two, inBag: 6, pool: 4 }, 19_000)).toEqual({ label: 'outPlaying', disabled: true, n: 2, total: 2 });
    expect(advanceState({ opened: true, round: full, inBag: 6, pool: 4 }, 39_000)).toEqual({ label: 'winnerPlaying', disabled: true });
    expect(advanceState({ opened: true, round: full, inBag: 6, pool: 4 }, 45_999)).toEqual({ label: 'winnerPlaying', disabled: true });
    expect(advanceState({ opened: true, round: full, inBag: 5, pool: 5 }, 46_000)).toEqual({ label: 'draw', disabled: false });
  });

  it('advanceState offers the next step once the scene ended', () => {
    expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 2 }, 9_500)).toEqual({ label: 'next', disabled: false, n: 2, total: 2 });
    expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 1 }, 9_500)).toEqual({ label: 'champion', disabled: false });
    expect(advanceState({ opened: true, round: { ...holding, k: 1 }, inBag: 6, pool: 5 }, 69_500)).toEqual({ label: 'champion', disabled: false });
    expect(advanceState({ opened: true, round: two, inBag: 6, pool: 4 }, 29_000)).toEqual({ label: 'champion', disabled: false });
  });
});

describe('applyBagEvent', () => {
  it('applies the changed statuses', () => {
    const next = applyBagEvent(bag(), { type: 'rifa.bag', changes: { L1: 'out', L9: 'out' } });
    expect(statusOf(next)).toMatchObject({ L0: 'bag', L1: 'out', L2: 'bag' });
    expect(next).toHaveLength(names.length);
    expect(statusOf(applyBagEvent(next, { type: 'rifa.bag', changes: { L1: 'bag' } })).L1).toBe('bag');
  });
  it('reset puts winners and discarded back in the bag', () => {
    const mixed = bag().map((e, i) => ({ ...e, status: i === 0 ? 'won' : i === 1 ? 'out' : 'bag' }) as BagEntry);
    expect(applyBagEvent(mixed, { type: 'rifa.bag', reset: true }).every((e) => e.status === 'bag')).toBe(true);
  });
});

describe('applyHostEvent', () => {
  it('a step marks what the server marked at its pick', () => {
    const d1 = applyHostEvent(empty, step(as(holding, 'discard')));
    expect(statusOf(d1.entries)).toMatchObject({ L0: 'bag', L1: 'out', L3: 'bag' });
    expect(d1.winners).toEqual([]);
    expect(d1.rounds).toBe(1);
    const d2 = applyHostEvent(applyHostEvent(d1, step(as(two, 'discard'))), step(as(full, 'discard')));
    expect(statusOf(d2.entries)).toMatchObject({ L0: 'won', L1: 'out', L3: 'out', L2: 'bag' });
    expect(d2.winners).toEqual([{ kind: 'win', round: 1, entryId: 'L0', name: 'Ana' }]);
    expect(d2.round).toEqual(as(full, 'discard'));
    const kept = applyHostEvent(applyHostEvent(empty, step(holding)), step(full));
    expect(statusOf(kept.entries)).toMatchObject({ L0: 'won', L1: 'bag', L3: 'bag' });
  });

  it('a step the screen already has is not applied twice', () => {
    const d = applyHostEvent(applyHostEvent(empty, step(holding)), step(full));
    expect(applyHostEvent(d, step(full))).toBe(d);
    expect(applyHostEvent(d, step(holding))).toBe(d);
  });

  it('a screen that missed a step marks it too', () => {
    const d = applyHostEvent(empty, step(as(full, 'discard')));
    expect(statusOf(d.entries)).toMatchObject({ L0: 'won', L1: 'out', L3: 'out' });
    expect(d.winners).toHaveLength(1);
  });

  it('a hand restore after a step is not undone by the next step', () => {
    const d1 = applyHostEvent(empty, step(as(holding, 'discard')));
    const restored = applyHostEvent(d1, { type: 'rifa.bag', changes: { L1: 'bag' } });
    const d2 = applyHostEvent(restored, step(as(two, 'discard')));
    expect(statusOf(d2.entries)).toMatchObject({ L1: 'bag', L3: 'out' });
  });

  it('a reset leaves a mark in the winners, once', () => {
    const played = applyHostEvent(empty, step(full));
    const reset = applyHostEvent(played, { type: 'rifa.bag', reset: true });
    expect(reset.winners.at(-1)).toEqual({ kind: 'reset' });
    expect(reset.entries.every((e) => e.status === 'bag')).toBe(true);
    expect(applyHostEvent(reset, { type: 'rifa.bag', reset: true }).winners).toEqual(reset.winners);
    expect(applyHostEvent(empty, { type: 'rifa.bag', reset: true }).winners).toEqual([]);
  });
});

describe('applyEntriesEvent', () => {
  it('applyEntriesEvent marks only the newest step of the event', () => {
    const restored = applyBagEvent(applyEntriesEvent(bag(), step(as(holding, 'discard'))), { type: 'rifa.bag', changes: { L1: 'bag' } });
    const after = applyEntriesEvent(restored, step(as(two, 'discard')));
    expect(statusOf(after)).toMatchObject({ L1: 'bag', L3: 'out', L0: 'bag' });
    expect(statusOf(applyEntriesEvent(after, step(as(full, 'discard'))))).toMatchObject({ L1: 'bag', L3: 'out', L0: 'won' });
  });

  it('replays what arrived while the bag was being fetched', () => {
    const events: RifaEvent[] = [step(as(holding, 'discard')), { type: 'rifa.bag', changes: { L1: 'bag' } }];
    // The fetch read the bag before the step, or after both events: the replay ends the same.
    const before = events.reduce(applyEntriesEvent, bag());
    const after = events.reduce(applyEntriesEvent, applyBagEvent(applyEntriesEvent(bag(), events[0]!), { type: 'rifa.bag', changes: { L1: 'bag' } }));
    expect(statusOf(before)).toEqual(statusOf(after));
    expect(statusOf(before).L1).toBe('bag');
  });
});

describe('applyBagReply', () => {
  it('a bag reply further along is taken as it is; one behind keeps the screen and replays what it missed', () => {
    const d = applyHostEvent(empty, step(as(holding, 'discard')));
    // The server already drew the winner; its event is still on the way.
    const server = applyHostEvent(d, step(as(full, 'discard')));
    const ahead = applyBagReply(d, { entries: server.entries, rounds: 1, round: as(full, 'discard'), winners: server.winners }, []);
    expect(ahead).toEqual(server);
    expect(applyHostEvent(ahead, step(as(full, 'discard')))).toBe(ahead);

    // A reply read before the first step, which arrived meanwhile.
    const joined: BagEntry[] = [...bag(), { id: 'L6', name: 'Gabo', status: 'bag' }];
    const behind = applyBagReply(d, { entries: joined, rounds: 0, round: null, winners: [] }, [step(as(holding, 'discard'))]);
    expect(behind.round).toBe(d.round);
    expect(behind.winners).toBe(d.winners);
    expect(statusOf(behind.entries)).toMatchObject({ L1: 'out', L6: 'bag' });
  });

  it('a reply at the same step brings a reset whose event this screen missed, and keeps one it saw', () => {
    const won = applyHostEvent(empty, step(full));
    const reset: WinnersItem[] = [...won.winners, { kind: 'reset' }];
    const missedReset = applyBagReply(won, { entries: bag(), rounds: 1, round: full, winners: reset }, []);
    expect(missedReset.winners).toEqual(reset);
    expect(missedReset.round).toBe(won.round);
    expect(statusOf(missedReset.entries).L0).toBe('bag');

    // Read before a reset that arrived meanwhile.
    const resetEvent: RifaEvent = { type: 'rifa.bag', reset: true };
    const older = applyBagReply(applyHostEvent(won, resetEvent), { entries: won.entries, rounds: 1, round: full, winners: won.winners }, [resetEvent]);
    expect(older.winners).toEqual(reset);
    expect(statusOf(older.entries).L0).toBe('bag');
  });
});

describe('visibleEntries (no spoilers)', () => {
  const r = as(full, 'discard');
  const after = applyHostEvent(empty, step(r)).entries;

  it('visibleEntries hides each overboard one until its reveal and the winner until its start', () => {
    expect(statusOf(visibleEntries(after, r, 9_499))).toMatchObject({ L1: 'bag', L3: 'bag', L0: 'bag' });
    expect(statusOf(visibleEntries(after, r, 9_500))).toMatchObject({ L1: 'out', L3: 'bag', L0: 'bag' });
    expect(statusOf(visibleEntries(after, r, 39_999))).toMatchObject({ L1: 'out', L3: 'out', L0: 'bag' });
    expect(statusOf(visibleEntries(after, r, 40_000))).toMatchObject({ L0: 'won' });
    expect(visibleEntries(after, r, 46_000)).toBe(after);
    expect(visibleEntries(after, null, 0)).toBe(after);
  });

  it('leaves alone what the round did not change', () => {
    const keptAfter = applyHostEvent(empty, step(holding)).entries;
    // Discarded by hand during the round: shown at once, it was not the round's doing.
    const byHand = applyBagEvent(keptAfter, { type: 'rifa.bag', changes: { L1: 'out' } });
    expect(statusOf(visibleEntries(byHand, holding, 1_000)).L1).toBe('out');
  });
});

describe('visibleWinners (no spoilers)', () => {
  const before: WinnersItem[] = [{ kind: 'win', round: 1, entryId: 'L5', name: 'Fer' }, { kind: 'reset' }];
  const r: Round = { ...full, n: 2 };
  const winners = applyHostEvent({ entries: bag(), winners: before, rounds: 1, round: null }, step(r)).winners;

  it('visibleWinners adds the winner from its start and has nothing to hide before it is drawn', () => {
    expect(visibleWinners(before, { ...holding, n: 2 }, 9_500)).toEqual(before);
    expect(visibleWinners(winners, r, 39_999)).toEqual(before);
    expect(visibleWinners(winners, r, 40_000)).toEqual(winners);
    expect(visibleWinners(winners, null, 0)).toEqual(winners);
  });
});

describe('chipScale', () => {
  it('shrinks the chips as the bag grows, down to the smallest size', () => {
    expect(chipScale(6)).toBe(0);
    expect(chipScale(60)).toBeGreaterThan(chipScale(6));
    expect(chipScale(300)).toBeGreaterThan(chipScale(60));
    expect(chipScale(1000)).toBe(chipScale(300));
  });
});
