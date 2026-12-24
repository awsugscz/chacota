import { winOf, withResetMark } from '../bag';
import type { BagEntry, BagReply, EntryStatus, OutStep, RifaEvent, Round, WinnerStep, WinnersItem } from '../model';
import { isAhead, newSteps, progressOf, revealOf, roundOver, stepCount } from '../timeline';

export type BagEvent = Extract<RifaEvent, { type: 'rifa.bag' }>;

/** What the presenter's screen keeps: the bag as the server has it, the winners and the last round. */
export interface HostData {
  entries: BagEntry[];
  winners: WinnersItem[];
  rounds: number;
  round: Round | null;
}

export type AdvanceLabel = 'open' | 'draw' | 'outPlaying' | 'next' | 'champion' | 'winnerPlaying';
export interface AdvanceState {
  label: AdvanceLabel;
  disabled: boolean;
  /** For the overboard labels: which step of how many. */
  n?: number;
  total?: number;
}

/**
 * The main button. Between rounds it draws; during one it follows the newest step: off while a
 * scene plays (so a double press can't skip it), and once an overboard scene ended it offers the
 * next overboard step or, when none is left to draw (`pool` is who the next step may draw), the champion.
 */
export function advanceState(s: { opened: boolean; round: Round | null; inBag: number; pool: number }, now: number): AdvanceState {
  const { round } = s;
  if (!s.opened) return { label: 'open', disabled: false };
  if (!round || roundOver(round, now)) return { label: 'draw', disabled: s.inBag === 0 };
  if (round.winner) return { label: 'winnerPlaying', disabled: true };
  const last = round.out[round.out.length - 1]!;
  if (now < revealOf(last)) return { label: 'outPlaying', disabled: true, n: round.out.length, total: round.k };
  if (round.out.length < round.k && s.pool >= 2) return { label: 'next', disabled: false, n: round.out.length + 1, total: round.k };
  return { label: 'champion', disabled: false };
}

export function applyBagEvent(entries: BagEntry[], e: BagEvent): BagEntry[] {
  // Every status is one of bag, out or won: a reset puts everyone back.
  const after = e.reset ? entries.map((x) => (x.status === 'bag' ? x : { ...x, status: 'bag' as const })) : entries;
  const changes = e.changes;
  if (!changes) return after;
  return after.map((x) => {
    const to = changes[x.id];
    return to === undefined || to === x.status ? x : { ...x, status: to };
  });
}

/** What the server marked when it drew these steps: the winner won and, if so chosen, the out ones are discarded. */
function markSteps(entries: BagEntry[], round: Round, steps: { out: OutStep[]; winner: WinnerStep | null }): BagEntry[] {
  const changes: Record<string, EntryStatus> = {};
  if (round.onOverboard === 'discard') for (const o of steps.out) changes[o.entryId] = 'out';
  if (steps.winner) changes[steps.winner.entryId] = 'won';
  return applyBagEvent(entries, { type: 'rifa.bag', changes });
}

/**
 * Bag statuses after any event. Each event only sets statuses, and a step event marks only its own
 * (newest) step, so replaying the events that arrived while a `bag()` fetch was in flight gives the
 * right bag whether the fetch read before or after them.
 */
export function applyEntriesEvent(entries: BagEntry[], e: RifaEvent): BagEntry[] {
  if (e.type === 'rifa.bag') return applyBagEvent(entries, e);
  const { round } = e;
  return markSteps(entries, round, newSteps(round, { n: round.n, steps: stepCount(round) - 1 }));
}

export function applyHostEvent(d: HostData, e: RifaEvent): HostData {
  if (e.type === 'rifa.step') {
    const { round } = e;
    // A snapshot or a bag reply read after this step already has it.
    if (!isAhead(round, progressOf(d.round))) return d;
    // Every step this screen has not seen, also one whose event it missed.
    const added = newSteps(round, progressOf(d.round));
    return {
      entries: markSteps(d.entries, round, added),
      winners: added.winner ? [...d.winners, winOf(round.n, added.winner)] : d.winners,
      rounds: round.n,
      round,
    };
  }
  return { ...d, entries: applyBagEvent(d.entries, e), winners: e.reset ? withResetMark(d.winners) : d.winners };
}

/**
 * Folds a `bag()` reply into the screen's data. The bag is the server's, plus the events that
 * arrived while the fetch was in flight (`missed`). A reply further along than this screen (a step
 * whose event is still on its way) was read after every event this screen has, so it is taken as
 * it is, with its round and winners: the result stays hidden until its step, and the late event is
 * skipped as already applied. Replaying older events over it would undo the round's marks. A hand
 * change made right after the step heals on the next fetch.
 * At the same step both have the same wins, so the reply's winners only add a reset whose event
 * this screen missed; the resets that arrived meanwhile are replayed over them.
 */
export function applyBagReply(d: HostData, reply: Pick<BagReply, 'entries' | 'rounds' | 'round' | 'winners'>, missed: RifaEvent[]): HostData {
  if (reply.round && isAhead(reply.round, progressOf(d.round))) {
    return { entries: reply.entries, winners: reply.winners, rounds: reply.rounds, round: reply.round };
  }
  const entries = missed.reduce(applyEntriesEvent, reply.entries);
  if (d.round && isAhead(d.round, progressOf(reply.round))) return { ...d, entries };
  const winners = missed.reduce((w, e) => (e.type === 'rifa.bag' && e.reset ? withResetMark(w) : w), reply.winners);
  return { ...d, entries, winners };
}

/**
 * The bag as the audience may see it. The server marks each step when it draws it, a moment before
 * its scene: an out one stays in the bag until its scene ends, the winner until its scene starts.
 */
export function visibleEntries(entries: BagEntry[], round: Round | null, now: number): BagEntry[] {
  if (!round || roundOver(round, now)) return entries;
  const hidden = new Map<string, EntryStatus>();
  if (round.winner && now < round.winner.startsAt) hidden.set(round.winner.entryId, 'won');
  if (round.onOverboard === 'discard') for (const o of round.out) if (now < revealOf(o)) hidden.set(o.entryId, 'out');
  if (hidden.size === 0) return entries;
  // Only what the round did is hidden; a change made by hand meanwhile shows at once.
  return entries.map((x) => (hidden.get(x.id) === x.status ? { ...x, status: 'bag' as const } : x));
}

/** The winners as the audience may see them: the round's winner appears from its start. */
export function visibleWinners(winners: WinnersItem[], round: Round | null, now: number): WinnersItem[] {
  if (!round?.winner || now >= round.winner.startsAt) return winners;
  return winners.filter((w) => !(w.kind === 'win' && w.round === round.n));
}

const CHIP_STEPS = [24, 60, 120, 250];

/** Size step of the bag's chips: 0 is the largest; more entries, smaller chips. */
export function chipScale(count: number): number {
  const i = CHIP_STEPS.findIndex((max) => count <= max);
  return i === -1 ? CHIP_STEPS.length : i;
}
