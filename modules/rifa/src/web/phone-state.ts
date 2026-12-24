import type { EntryStatus, OnOverboard, PlayerSnapshot, RifaEvent, Round } from '../model';
import { isAhead, newSteps, progressOf, revealOf, roundOver, type Progress } from '../timeline';

export type PhoneView =
  | { kind: 'idle'; status: EntryStatus }
  | { kind: 'scene' }
  | { kind: 'flood'; onOverboard: OnOverboard }
  | { kind: 'won'; round: number };

/** What the phone keeps: its entry's status as the server has it, the last round and its wins. */
export interface PhoneData {
  status: EntryStatus;
  /** The round to play or to stay on; null before the first one and after a reset. */
  round: Round | null;
  wins: number[];
  /** How far it followed the rounds, so a step replayed late is not applied twice (also after a reset). */
  seen: Progress;
}

// The line under the flood follows the status: it is the round's choice unless the presenter
// changed it by hand.
const flood = (status: EntryStatus): PhoneView => ({ kind: 'flood', onOverboard: status === 'out' ? 'discard' : 'return' });

/**
 * What the phone shows. The server marks each step when it draws it, a moment before its scene, so
 * while the round plays the status may already say it: the round's timeline decides instead. One
 * who goes overboard floods once their own scene ends, the winner sees the win from the winner
 * step, everyone else watches the stage (also while the presenter holds a name afloat). After the
 * round the flood and the win stay until the next one.
 */
export function phoneView(playerId: string, status: EntryStatus, round: Round | null, now: number): PhoneView {
  if (!round) return { kind: 'idle', status };
  const out = round.out.find((o) => o.entryId === playerId);
  const isWinner = round.winner?.entryId === playerId;
  if (!roundOver(round, now)) {
    if (out && now >= revealOf(out)) return flood(status);
    if (isWinner && now >= round.winner!.startsAt) return { kind: 'won', round: round.n };
    return { kind: 'scene' };
  }
  if (out && status !== 'won') return flood(status);
  // A winner back in the bag was reset (a phone that reloaded still has the last round).
  if (isWinner && status === 'won') return { kind: 'won', round: round.n };
  return { kind: 'idle', status };
}

/** The wins the phone may show: the one of the round playing counts from its winner step. */
export function revealedWins(wins: number[], round: Round | null, now: number): number[] {
  if (!round?.winner || now >= round.winner.startsAt) return wins;
  return wins.filter((n) => n !== round.n);
}

export function initialPhoneData(s: Partial<PlayerSnapshot>): PhoneData {
  const round = s.round ?? null;
  return { status: s.status ?? 'bag', round, wins: s.wins ?? [], seen: progressOf(round) };
}

export function applyPhoneEvent(d: PhoneData, playerId: string, e: RifaEvent): PhoneData {
  if (e.type === 'rifa.step') {
    const { round } = e;
    // A snapshot read after this step already has it.
    if (!isAhead(round, d.seen)) return d;
    // What the server marked at each step this phone has not seen: the winner won and, if so
    // chosen, the out ones are discarded.
    const added = newSteps(round, d.seen);
    const won = added.winner?.entryId === playerId;
    const discarded = round.onOverboard === 'discard' && added.out.some((o) => o.entryId === playerId);
    return {
      status: won ? 'won' : discarded ? 'out' : d.status,
      round,
      wins: won ? [...d.wins, round.n] : d.wins,
      seen: progressOf(round),
    };
  }
  // A reset puts everyone back in the bag, and the phone stops showing the last round.
  const after = e.reset ? { ...d, status: 'bag' as const, round: null } : d;
  const to = e.changes?.[playerId];
  return to === undefined || to === after.status ? after : { ...after, status: to };
}
