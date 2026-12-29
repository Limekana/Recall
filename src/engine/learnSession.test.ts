import { describe, expect, it } from 'vitest';
import type { Card, CardProgress } from '../types';
import {
  advanceLearn, answerLearn, createLearnState, currentLearnCard, isLearnFinished, isRoundOver, learnProgress,
  reconcileLearn, ROUND_SIZE, shuffleLearn, startNextRound, type LearnState
} from './learnSession';

const makeCards = (count: number): Card[] => Array.from({ length: count }, (_, index) => ({
  id: `c${index}`, setId: 's', term: `t${index}`, definition: `d${index}`, starred: false, createdAt: index, updatedAt: index
}));
const step = (state: LearnState, correct: boolean) => {
  const recalled = state.stage[currentLearnCard(state)!] === 'recall';
  return advanceLearn(answerLearn(state, correct, recalled));
};

describe('learn session', () => {
  it('needs recognition and then recall before a new card is done', () => {
    let state = createLearnState(makeCards(1), {}, true, 1);
    expect(state.stage.c0).toBe('recognize');
    state = step(state, true);
    expect(state.stage.c0).toBe('recall');
    expect(isLearnFinished(state)).toBe(false);
    state = step(startNextRound(state), true);
    expect(isLearnFinished(state)).toBe(true);
    expect(learnProgress(state)).toBe(1);
  });

  it('starts known cards, and sets too small for multiple choice, with recall', () => {
    const progress = { c0: { cardId: 'c0', mastery: 60, timesSeen: 5 } as CardProgress };
    const state = createLearnState(makeCards(2), progress, true, 1);
    expect(state.stage).toEqual({ c0: 'recall', c1: 'recognize' });
    expect(createLearnState(makeCards(2), {}, false, 1).stage).toEqual({ c0: 'recall', c1: 'recall' });
  });

  it('works in short rounds and brings misses back first', () => {
    let state = createLearnState(makeCards(20), {}, true, 1);
    expect(state.queue).toHaveLength(ROUND_SIZE);
    const missed = currentLearnCard(state)!;
    state = step(state, false);
    while (!isRoundOver(state)) state = step(state, true);
    expect(state.missedThisRound).toEqual([missed]);
    state = startNextRound(state);
    expect(state.queue).toContain(missed);
    expect(state.missedThisRound).toEqual([]);
  });

  it('always finishes, whatever is missed along the way', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      let state = createLearnState(makeCards((seed % 17) + 1), {}, seed % 2 === 0, seed);
      let turns = 0;
      while (!isLearnFinished(state)) {
        state = isRoundOver(state) ? startNextRound(state) : step(state, (turns * seed) % 3 !== 0 || turns > 200);
        turns += 1;
        expect(turns).toBeLessThan(1000);
      }
    }
  });

  it('asks a missed card again within a small round', () => {
    const state = step(createLearnState(makeCards(2), {}, true, 1), false);
    expect(state.queue).toHaveLength(3);
    expect(isRoundOver(state)).toBe(false);
  });

  it('drops deleted cards, adds new ones and keeps its place', () => {
    const cards = makeCards(5);
    let state = createLearnState(cards, {}, true, 1);
    state = step(step(state, true), true);
    const next = currentLearnCard(state)!;
    const gone = state.queue[0];
    const changed = reconcileLearn(state, [...cards.filter((card) => card.id !== gone), { ...cards[0], id: 'new' }], {}, true);
    expect(currentLearnCard(changed)).toBe(next);
    expect(changed.order).toContain('new');
    expect(changed.order).not.toContain(gone);
    expect(reconcileLearn(state, cards, {}, true)).toBe(state);
  });

  it('shuffles only what is still to come', () => {
    const state = step(createLearnState(makeCards(7), {}, true, 1), true);
    const shuffled = shuffleLearn(state, 'x');
    expect(shuffled.queue[0]).toBe(state.queue[0]);
    expect([...shuffled.queue].sort()).toEqual([...state.queue].sort());
  });
});
