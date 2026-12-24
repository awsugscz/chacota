import { LEAD_MS, SCENES, type BagEntry, type Entry, type Round, type RifaState, type WinnerStep, type WinnersItem } from './model';
import { newSteps, progressOf, roundOver } from './timeline';

/** Integer in [0, max). */
export type RandomInt = (max: number) => number;

export function bagEntries(entries: Entry[], state: Pick<RifaState, 'discarded' | 'won'>): BagEntry[] {
  const won = new Set(state.won);
  const out = new Set(state.discarded);
  return entries.map((e) => ({ ...e, status: won.has(e.id) ? 'won' : out.has(e.id) ? 'out' : 'bag' }));
}

/** Who a step may draw: in the bag now, minus those already overboard in `round` (the round in progress, or null). */
export function poolOf(entries: BagEntry[], round: Round | null): Entry[] {
  const out = new Set(round?.out.map((o) => o.entryId));
  return entries.filter((e) => e.status === 'bag' && !out.has(e.id)).map(({ id, name }) => ({ id, name }));
}

/**
 * The next step: of the round in progress, or the first of a new round with k = min(X, pool − 1).
 * Call it once the current step is over. It draws the entry first and then, for an overboard step,
 * its scene. null when nobody can be drawn.
 */
export function drawStep(entries: BagEntry[], state: RifaState, now: number, randomInt: RandomInt): Round | null {
  const current = state.round && !roundOver(state.round, now) ? state.round : null;
  const pool = poolOf(entries, current);
  if (pool.length === 0) return null;
  const round: Round = current ?? {
    n: state.rounds + 1,
    k: Math.min(state.overboard, pool.length - 1),
    onOverboard: state.onOverboard,
    out: [],
    winner: null,
  };
  const e = pool[randomInt(pool.length)]!;
  const startsAt = now + LEAD_MS;
  if (round.out.length < round.k && pool.length >= 2) {
    const scene = SCENES[randomInt(SCENES.length)]!;
    return { ...round, out: [...round.out, { entryId: e.id, name: e.name, scene, startsAt }] };
  }
  return { ...round, winner: { entryId: e.id, name: e.name, startsAt } };
}

/** The winners list's entry for a round's winner. */
export function winOf(n: number, winner: WinnerStep): WinnersItem {
  return { kind: 'win', round: n, entryId: winner.entryId, name: winner.name };
}

/** The winners list after a reset: a mark, unless the list is empty or already ends with one. */
export function withResetMark(winners: WinnersItem[]): WinnersItem[] {
  const last = winners[winners.length - 1];
  return last === undefined || last.kind === 'reset' ? winners : [...winners, { kind: 'reset' }];
}

/** The state once `round`, further along than `state.round`, is saved: the marks of its new steps. */
export function applyStep(state: RifaState, round: Round): RifaState {
  const added = newSteps(round, progressOf(state.round));
  const discarded = round.onOverboard === 'discard' ? [...state.discarded, ...added.out.map((o) => o.entryId)] : state.discarded;
  const { winner } = added;
  return {
    ...state,
    discarded,
    won: winner ? [...state.won, winner.entryId] : state.won,
    winners: winner ? [...state.winners, winOf(round.n, winner)] : state.winners,
    rounds: round.n,
    round,
  };
}

export function setStatus(state: RifaState, entryId: string, to: 'bag' | 'out'): RifaState {
  if (state.won.includes(entryId)) return state;
  const rest = state.discarded.filter((id) => id !== entryId);
  return { ...state, discarded: to === 'out' ? [...rest, entryId] : rest };
}

export function resetBag(state: RifaState): RifaState {
  return { ...state, discarded: [], won: [], winners: withResetMark(state.winners) };
}

/** A round plays from its first step until its winner scene ends; reset and a new round wait for it. */
export function isPlaying(state: Pick<RifaState, 'round'>, now: number): boolean {
  return state.round !== null && !roundOver(state.round, now);
}
