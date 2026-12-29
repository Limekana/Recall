import type { Card, CardProgress } from '../types';
import { seededShuffle } from '../lib/utils';
import { orderForLearning } from './learningEngine';

/**
 * Learn works in short rounds. An unfamiliar card is first recognised (multiple choice), then has to
 * be recalled (typed or self-graded) in a later round before it is done. Missed cards come back first.
 */
export const ROUND_SIZE = 7;
/** From this mastery on, a card skips multiple choice and starts with recall. */
const RECALL_MASTERY = 35;
/** With this few cards in a round, a miss is asked again right away instead of in a round of its own. */
const SMALL_ROUND = 3;

export type LearnStage = 'recognize' | 'recall' | 'done';

export interface LearnState {
  version: 1;
  order: string[];
  stage: Record<string, LearnStage>;
  /** Cards asked at least once in this session. */
  seen: string[];
  queue: string[];
  position: number;
  round: number;
  missedThisRound: string[];
  weak: string[];
  answered: number;
  correct: number;
  startedAt: number;
}

function firstStage(card: Card, progress: Record<string, CardProgress>, canRecognize: boolean): LearnStage {
  return !canRecognize || (progress[card.id]?.mastery ?? 0) >= RECALL_MASTERY ? 'recall' : 'recognize';
}

function pickRound(state: LearnState): string[] {
  const open = state.order.filter((id) => state.stage[id] !== 'done');
  const seen = new Set(state.seen);
  const missed = new Set(state.missedThisRound);
  const priority = (id: string) => (missed.has(id) ? 0 : seen.has(id) ? 1 : 2);
  const picked = open
    .map((id, index) => ({ id, index }))
    .sort((a, b) => priority(a.id) - priority(b.id) || a.index - b.index)
    .slice(0, ROUND_SIZE)
    .map(({ id }) => id);
  // The first round keeps weakest-first order; later ones are mixed so the order gives nothing away.
  return state.round > 1 ? seededShuffle(picked, `${state.startedAt}:${state.round}`) : picked;
}

export function createLearnState(cards: Card[], progress: Record<string, CardProgress>, canRecognize: boolean, now = Date.now()): LearnState {
  const state: LearnState = {
    version: 1,
    order: orderForLearning(cards, progress).map((card) => card.id),
    stage: Object.fromEntries(cards.map((card) => [card.id, firstStage(card, progress, canRecognize)])),
    seen: [],
    queue: [],
    position: 0,
    round: 1,
    missedThisRound: [],
    weak: [],
    answered: 0,
    correct: 0,
    startedAt: now
  };
  return { ...state, queue: pickRound(state) };
}

export const currentLearnCard = (state: LearnState): string | undefined => state.queue[state.position];
export const isRoundOver = (state: LearnState): boolean => state.position >= state.queue.length;
export const isLearnFinished = (state: LearnState): boolean => state.order.every((id) => state.stage[id] === 'done');

/** `recalled` is true for typed and self-graded answers, the only ones that can finish a card. */
export function answerLearn(state: LearnState, correct: boolean, recalled: boolean): LearnState {
  const id = currentLearnCard(state);
  if (!id) return state;
  const next: LearnState = {
    ...state,
    seen: state.seen.includes(id) ? state.seen : [...state.seen, id],
    answered: state.answered + 1,
    correct: state.correct + (correct ? 1 : 0)
  };
  if (correct) {
    next.stage = { ...state.stage, [id]: recalled ? 'done' : 'recall' };
    next.missedThisRound = state.missedThisRound.filter((item) => item !== id);
    return next;
  }
  next.weak = state.weak.includes(id) ? state.weak : [...state.weak, id];
  next.missedThisRound = state.missedThisRound.includes(id) ? state.missedThisRound : [...state.missedThisRound, id];
  if (new Set(state.queue).size <= SMALL_ROUND) next.queue = [...state.queue, id];
  return next;
}

export function advanceLearn(state: LearnState): LearnState {
  return { ...state, position: state.position + 1 };
}

export function startNextRound(state: LearnState): LearnState {
  const next = { ...state, round: state.round + 1 };
  return { ...next, queue: pickRound(next), position: 0, missedThisRound: [] };
}

/** Matches a saved or running session to the cards that exist now: deleted ones go, new ones join. */
export function reconcileLearn(state: LearnState, cards: Card[], progress: Record<string, CardProgress>, canRecognize: boolean): LearnState {
  const live = new Set(cards.map((card) => card.id));
  const known = new Set(state.order);
  const added = cards.filter((card) => !known.has(card.id));
  if (!added.length && state.order.every((id) => live.has(id))) return state;
  const keep = (ids: string[]) => ids.filter((id) => live.has(id));
  const stage = Object.fromEntries(Object.entries(state.stage).filter(([id]) => live.has(id)));
  added.forEach((card) => { stage[card.id] = firstStage(card, progress, canRecognize); });
  return {
    ...state,
    stage,
    order: [...keep(state.order), ...added.map((card) => card.id)],
    seen: keep(state.seen),
    weak: keep(state.weak),
    missedThisRound: keep(state.missedThisRound),
    queue: keep(state.queue),
    position: keep(state.queue.slice(0, state.position)).length
  };
}

export function shuffleLearn(state: LearnState, seed: string): LearnState {
  return {
    ...state,
    order: seededShuffle(state.order, seed),
    queue: [...state.queue.slice(0, state.position), ...seededShuffle(state.queue.slice(state.position), `${seed}:queue`)]
  };
}

/** 0–1. Recognising a card is half the way. */
export function learnProgress(state: LearnState): number {
  if (!state.order.length) return 0;
  const seen = new Set(state.seen);
  const points = state.order.reduce((sum, id) => sum + (state.stage[id] === 'done' ? 1 : state.stage[id] === 'recall' && seen.has(id) ? 0.5 : 0), 0);
  return points / state.order.length;
}
