import { useTestDb } from '@chacota/db/testing';
import { channels, LiveError, LiveService, MemoryPublisher } from '@chacota/live';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAD_MS, type BagEntry, type RifaState, type Round, type WinnersItem } from '../src/model';
import { createRifaActivity } from '../src/server';
import { revealOf, roundEndsAt } from '../src/timeline';

const db = useTestDb();
let clock = 1_000_000;
let publisher: MemoryPublisher;
let live: LiveService;
// Always the first of the pool, and the retrete scene.
const rifa = createRifaActivity({ randomInt: () => 0 });
beforeEach(() => {
  clock = 1_000_000;
  publisher = new MemoryPublisher();
  live = new LiveService(db(), publisher, [rifa], { tokenSecret: 'test-secret', now: () => clock });
});

const listRifa = (names = ['Ana', 'Beto', 'Cata', 'Dani'], overboard = 2) =>
  live.createSession({ orgId: 'o', orgName: 'UG', hostUserId: 'h', module: 'rifa', content: { mode: 'list', overboard, names } });
const qrRifa = (overboard = 1) =>
  live.createSession({ orgId: 'o', orgName: 'UG', hostUserId: 'h', module: 'rifa', content: { mode: 'qr', overboard } });
const session_ = async (id: string) => (await live.getSession<RifaState>(id))!;
const state = async (id: string) => (await session_(id)).state;
const version = async (id: string) => (await session_(id)).version;
const action = <T>(id: string, name: string, args?: unknown) => live.hostAction(id, name, args) as Promise<T>;
const events = (id: string) => publisher.events.filter((p) => p.channel === channels.public(id)).map((p) => p.event as { type: string; [k: string]: unknown });
const steps = (id: string) => events(id).filter((e) => e.type === 'rifa.step').map((e) => e.round as Round);
const latest = (id: string) => steps(id).at(-1)!;
const bagEvents = (id: string) => events(id).filter((e) => e.type === 'rifa.bag');
/** Moves the clock to the end of the newest step: its reveal, or the end of the round. */
const finishStep = (id: string) => {
  const r = latest(id);
  clock = roundEndsAt(r) ?? revealOf(r.out.at(-1)!);
};
const bag = async (id: string) => (await action<{ entries: BagEntry[] }>(id, 'bag')).entries;
const statusOf = async (id: string, entryId: string) => (await bag(id)).find((e) => e.id === entryId)!.status;
const inBag = async (id: string) => (await bag(id)).filter((e) => e.status === 'bag').map((e) => e.id);

describe('Rifa activity', () => {
  it('list mode: each press draws one step, until the bag runs out', async () => {
    const session = await listRifa(['Ana', 'Beto', 'Cata', 'Dani'], 2);
    expect(session.status).toBe('running');
    expect(session.phones).toBe(false);
    await expect(live.join(session.pin, 'Eva')).rejects.toThrow(LiveError);

    await live.advance(session.id);
    expect(steps(session.id)).toHaveLength(1);
    const first = latest(session.id);
    expect(first.out).toHaveLength(1);
    expect(first.winner).toBeNull();
    expect(first.out[0]!.startsAt).toBe(clock + LEAD_MS);
    expect((await state(session.id)).won).toEqual([]);

    // 'return': rounds of 3, 3, 2 and 1 steps, until nobody is left in the bag.
    for (;;) {
      const before = steps(session.id).length;
      finishStep(session.id);
      await live.advance(session.id);
      if (steps(session.id).length === before) break;
    }
    expect(steps(session.id)).toHaveLength(9);
    const s = await state(session.id);
    expect(s.winners.flatMap((w) => (w.kind === 'win' ? [w.name] : []))).toEqual(['Cata', 'Dani', 'Beto', 'Ana']);
    expect(await inBag(session.id)).toEqual([]);

    const v = await version(session.id);
    await live.advance(session.id);
    expect(await version(session.id)).toBe(v);
  });

  it('a press while the step plays does nothing', async () => {
    const session = await listRifa();
    await live.advance(session.id);
    const v = await version(session.id);
    const again = await live.advance(session.id);
    expect(again.version).toBe(v);
    clock = revealOf(latest(session.id).out[0]!) - 1;
    await live.advance(session.id);
    expect(steps(session.id)).toHaveLength(1);
    expect(await version(session.id)).toBe(v);

    clock += 1;
    await live.advance(session.id);
    expect(steps(session.id)).toHaveLength(2);
  });

  it('discard mode discards each overboard one at its step', async () => {
    const session = await listRifa(['A', 'B', 'C', 'D', 'E', 'F'], 2);
    await action(session.id, 'setOnOverboard', { value: 'discard' });
    await live.advance(session.id);
    expect((await state(session.id)).discarded).toEqual(['L0']);
    expect(await statusOf(session.id, 'L0')).toBe('out');
  });

  it('empty bag does nothing until someone is restored', async () => {
    const session = await listRifa(['Ana', 'Beto']);
    for (const id of ['L0', 'L1']) await action(session.id, 'discard', { entryId: id });
    const v = await version(session.id);
    await live.advance(session.id);
    expect(await version(session.id)).toBe(v);
    expect(steps(session.id)).toHaveLength(0);

    await action(session.id, 'restore', { entryId: 'L1' });
    await live.advance(session.id);
    expect(latest(session.id)).toMatchObject({ k: 0, out: [], winner: { entryId: 'L1' } });
  });

  it('qr mode: first advance opens, then draws among players; late joiner enters the bag', async () => {
    const session = await qrRifa(1);
    expect(session.status).toBe('lobby');
    await live.join(session.pin, 'Ana');
    await live.join(session.pin, 'Beto');
    await live.join(session.pin, 'Cata');

    const opened = await live.advance(session.id);
    expect(opened.status).toBe('running');
    expect((opened.state as RifaState).opened).toBe(true);
    expect(steps(session.id)).toHaveLength(0);

    await live.advance(session.id);
    expect(steps(session.id)).toHaveLength(1);
    const eva = await live.join(session.pin, 'Eva');
    expect((await bag(session.id)).find((e) => e.id === eva.player.id)).toMatchObject({ name: 'Eva', status: 'bag' });
  });

  it('concurrent advances draw one step', async () => {
    const session = await listRifa();
    const v = await version(session.id);
    const results = await Promise.allSettled([live.advance(session.id, v), live.advance(session.id, v)]);
    expect(steps(session.id)).toHaveLength(1);
    const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(failed).toHaveLength(1);
    expect(failed[0]!.reason.code).toBe('invalid_transition');
  });

  it('a discard that would leave the round without a winner is ignored', async () => {
    const session = await listRifa(['Ana', 'Beto', 'Cata'], 1);
    await live.advance(session.id);
    expect(latest(session.id).out[0]!.entryId).toBe('L0');
    await action(session.id, 'discard', { entryId: 'L1' });
    expect(await statusOf(session.id, 'L1')).toBe('out');

    const v = await version(session.id);
    const sent = bagEvents(session.id).length;
    await action(session.id, 'discard', { entryId: 'L2' });
    expect(await version(session.id)).toBe(v);
    expect(await statusOf(session.id, 'L2')).toBe('bag');
    expect(bagEvents(session.id)).toHaveLength(sent);

    finishStep(session.id);
    await live.advance(session.id);
    expect(latest(session.id).winner!.entryId).toBe('L2');
  });

  it("someone restored mid-round can come out later; this round's overboard ones cannot", async () => {
    const session = await listRifa(['Ana', 'Beto', 'Cata', 'Dani'], 2);
    await action(session.id, 'setOnOverboard', { value: 'discard' });
    await action(session.id, 'discard', { entryId: 'L1' });
    await live.advance(session.id);
    expect(latest(session.id).out[0]!.entryId).toBe('L0');
    await action(session.id, 'restore', { entryId: 'L1' });
    await action(session.id, 'restore', { entryId: 'L0' });

    finishStep(session.id);
    await live.advance(session.id);
    expect(latest(session.id).out[1]!.entryId).toBe('L1');
  });

  it('reset is blocked from the first step until the winner scene ends', async () => {
    const session = await listRifa(['Ana', 'Beto', 'Cata'], 1);
    const blocked = async () => {
      const v = await version(session.id);
      await action(session.id, 'reset');
      expect(await version(session.id)).toBe(v);
    };
    await live.advance(session.id);
    await blocked();
    finishStep(session.id); // waiting for Siguiente
    await blocked();
    await live.advance(session.id);
    await blocked();
    finishStep(session.id);
    await action(session.id, 'reset');
    expect(bagEvents(session.id).at(-1)).toEqual({ type: 'rifa.bag', reset: true });
    expect(await inBag(session.id)).toHaveLength(3);
  });

  it('discard, restore and reset tell the phones', async () => {
    const session = await listRifa();
    await action(session.id, 'discard', { entryId: 'L2' });
    await action(session.id, 'restore', { entryId: 'L2' });
    await action(session.id, 'discard', { entryId: 'nope' });
    expect(bagEvents(session.id)).toEqual([
      { type: 'rifa.bag', changes: { L2: 'out' } },
      { type: 'rifa.bag', changes: { L2: 'bag' } },
    ]);
  });

  it('the winner is marked when drawn: won, in the winners list and a point in QR mode', async () => {
    const session = await qrRifa(0);
    const ana = await live.join(session.pin, 'Ana');
    await live.join(session.pin, 'Beto');
    await live.advance(session.id);
    await live.advance(session.id);
    const round = latest(session.id);
    expect(round.out).toEqual([]);
    const winner = round.winner!.entryId;
    expect((await state(session.id)).won).toEqual([winner]);
    expect((await state(session.id)).winners).toEqual([{ kind: 'win', round: 1, entryId: winner, name: round.winner!.name }]);
    const players = await live.listPlayers(session.id);
    expect(players.find((p) => p.id === winner)!.score).toBe(1);
    expect(ana.player.id).toBeDefined();

    // A winner can't be discarded.
    await action(session.id, 'discard', { entryId: winner });
    expect(await statusOf(session.id, winner)).toBe('won');

    finishStep(session.id);
    await live.end(session.id);
    const results = (await live.getResults((await live.getSession(session.id))!))!;
    expect(results.columns.at(-1)!.key).toBe('won');
    const entry = results.standings.find((e) => e.nickname === round.winner!.name);
    expect(entry?.extra.won).toBe('1');
    expect(results.standings.find((e) => e.nickname !== entry?.nickname)?.extra.won).toBeNull();
    expect(results.details).toEqual({ winners: (await state(session.id)).winners });
  });

  it('QR mode: the winner keeps the point even if publishing the step fails', async () => {
    const session = await qrRifa(0);
    await live.join(session.pin, 'Ana');
    await live.join(session.pin, 'Beto');
    await live.advance(session.id);
    vi.spyOn(publisher, 'publish').mockRejectedValueOnce(new Error('AppSync down'));
    await expect(live.advance(session.id)).rejects.toThrow('AppSync down');
    const [win] = (await state(session.id)).winners;
    expect(win).toMatchObject({ kind: 'win', round: 1 });
    const players = await live.listPlayers(session.id);
    expect(players.find((p) => p.id === (win as { entryId: string }).entryId)!.score).toBe(1);
  });

  it('bag() also says the rounds, the winners and the choice, so a presenter screen can catch up', async () => {
    const session = await listRifa(['Ana', 'Beto', 'Cata', 'Dani'], 1);
    await action(session.id, 'setOnOverboard', { value: 'discard' });
    await live.advance(session.id);
    type Reply = { version: number; entries: BagEntry[]; rounds: number; round: Round | null; winners: WinnersItem[]; onOverboard: string };
    const reply = await action<Reply>(session.id, 'bag');
    expect(reply).toMatchObject({ version: await version(session.id), rounds: 1, round: latest(session.id), onOverboard: 'discard', winners: [] });
    expect(reply.entries.find((e) => e.id === 'L0')!.status).toBe('out');
  });

  it('snapshot resumes mid-round and finalSnapshot keeps the winners', async () => {
    const list = await listRifa(['Ana', 'Beto', 'Cata'], 1);
    await live.advance(list.id);
    finishStep(list.id); // waiting for Siguiente
    const waiting = (await live.snapshot(list.id)).module as { round: Round };
    expect(waiting.round).toEqual(latest(list.id));
    expect(waiting.round.winner).toBeNull();

    const session = await qrRifa(0);
    const ana = await live.join(session.pin, 'Ana');
    await live.advance(session.id);
    await live.advance(session.id);
    const round = latest(session.id);

    const host = (await live.snapshot(session.id)).module as { round: Round; entries: BagEntry[]; mode: string };
    expect(host.round).toEqual(round);
    expect(host.mode).toBe('qr');
    const phone = (await live.snapshot(session.id, ana.player.id)).module as { status: string; wins: number[]; round: Round };
    expect(phone.status).toBe('won');
    expect(phone.wins).toEqual([1]);

    await live.end(session.id);
    const final = (await live.snapshot(session.id)).module as { winners: unknown[] };
    expect(final.winners).toEqual([{ kind: 'win', round: 1, entryId: ana.player.id, name: 'Ana' }]);
    const finalPhone = (await live.snapshot(session.id, ana.player.id)).module as { wins: number[] };
    expect(finalPhone.wins).toEqual([1]);
  });

  it('after a reset a phone gets no round to stay on, until the next one', async () => {
    const session = await qrRifa(1);
    const ana = await live.join(session.pin, 'Ana');
    await live.join(session.pin, 'Beto');
    await live.advance(session.id);
    await live.advance(session.id);
    finishStep(session.id);
    await live.advance(session.id);
    const r1 = latest(session.id);
    expect(r1.winner).not.toBeNull();
    finishStep(session.id);
    const phone = async () => (await live.snapshot(session.id, ana.player.id)).module as { status: string; round: Round | null };
    expect((await phone()).round).toEqual(r1);

    await action(session.id, 'reset');
    expect(await phone()).toMatchObject({ status: 'bag', round: null });
    // The presenter's screen keeps it: its own stage rule hides it after a reset.
    expect(((await live.snapshot(session.id)).module as { round: Round }).round).toEqual(r1);

    await live.advance(session.id);
    expect((await phone()).round).toEqual(latest(session.id));
    expect(latest(session.id).n).toBe(2);
  });
});
