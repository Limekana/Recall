import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, orderForLearning } from './learningEngine';
import { buildLearnQuestion, buildTest, buildOptions, buildQuestion, recallKind, LONG_OPTION } from './questions';
import type { Card } from '../types';

const card = (id: string, term: string, definition: string, starred = false): Card => ({
  id, setId: 's', term, definition, starred, createdAt: 0, updatedAt: 0
});
const cards = [card('a', 'hej', 'hello'), card('b', 'tack', 'thank you'), card('c', 'katt', 'cat')];

describe('question direction', () => {
  it('asks written questions for the term and choice questions for the definition', () => {
    // Fewer than three cards forces written questions.
    const written = buildLearnQuestion(cards[0], cards.slice(0, 2), EMPTY_PROGRESS('a'), false);
    expect(written.kind).toBe('typed');
    expect(written.prompt).toBe('hello');
    expect(written.answer).toBe('hej');

    const test = buildTest(cards, 3, ['choice'], false, 'seed');
    expect(test.every((question) => question.answer === cards.find((item) => item.id === question.cardId)!.definition)).toBe(true);
  });

  it('flips both directions with reverse', () => {
    const written = buildLearnQuestion(cards[0], cards.slice(0, 2), EMPTY_PROGRESS('a'), true);
    expect(written.prompt).toBe('hej');
    expect(written.answer).toBe('hello');
  });

  it('never shows a true statement as the false option', () => {
    const duplicates = [card('a', 'one', 'same'), card('b', 'two', 'same'), card('c', 'three', 'other')];
    for (let seed = 0; seed < 30; seed += 1) {
      for (const question of buildTest(duplicates, 3, ['true-false'], false, String(seed))) {
        const isTrue = question.shownStatement === question.answer;
        expect(isTrue).toBe(question.expectedBoolean);
      }
    }
  });
});

describe('multiple choice options', () => {
  it('moves the answer and changes the distractors between askings', () => {
    const set = Array.from({ length: 12 }, (_, index) => card(`c${index}`, `t${index}`, `d${index}`));
    const layouts = new Set<string>();
    const positions = new Set<number>();
    for (let timesSeen = 0; timesSeen < 40; timesSeen += 1) {
      const question = buildLearnQuestion(set[0], set, { ...EMPTY_PROGRESS('c0'), timesSeen }, false);
      if (question.kind !== 'choice') continue;
      expect(question.options).toContain('d0');
      layouts.add(question.options!.join());
      positions.add(question.options!.indexOf('d0'));
    }
    expect(positions.size).toBe(4);
    expect(layouts.size).toBeGreaterThan(10);
  });
});

describe('Block Blast choice questions', () => {
  const long = (n: number) => `${'a long definition that fills the line '.repeat(3)}${n}`;
  const set = Array.from({ length: 6 }, (_, index) => card(`c${index}`, `term ${index}`, long(index)));

  it('asks for the term when the definitions are too long to list four of them', () => {
    let choices = 0;
    for (let timesSeen = 0; timesSeen < 40; timesSeen += 1) {
      const question = buildLearnQuestion(set[0], set, { ...EMPTY_PROGRESS('c0'), timesSeen }, false, {}, 'choice');
      if (question.kind !== 'choice') continue;
      choices += 1;
      expect(question.options!.every((option) => option.length <= LONG_OPTION)).toBe(true);
      expect(question.prompt).toBe(long(0));
      expect(question.answer).toBe('term 0');
      expect(question.promptSide).toBe('definition');
    }
    expect(choices).toBeGreaterThan(0);
  });

  it('keeps the usual direction when the definitions are short', () => {
    const short = Array.from({ length: 6 }, (_, index) => card(`s${index}`, `term ${index}`, `def ${index}`));
    for (let timesSeen = 0; timesSeen < 40; timesSeen += 1) {
      const question = buildLearnQuestion(short[0], short, { ...EMPTY_PROGRESS('s0'), timesSeen }, false, {}, 'choice');
      if (question.kind === 'choice') expect(question.answer).toBe('def 0');
    }
  });

  it('keeps the usual direction when the terms are just as long', () => {
    const both = Array.from({ length: 6 }, (_, index) => card(`b${index}`, long(index + 10), long(index)));
    for (let timesSeen = 0; timesSeen < 40; timesSeen += 1) {
      const question = buildLearnQuestion(both[0], both, { ...EMPTY_PROGRESS('b0'), timesSeen }, false, {}, 'choice');
      if (question.kind === 'choice') expect(question.answer).toBe(long(0));
    }
  });
});

describe('learn order', () => {
  it('puts new, weak and difficult cards first, keeping set order on ties', () => {
    const set = [card('a', 'a', 'a'), card('b', 'b', 'b'), card('c', 'c', 'c', true), card('d', 'd', 'd')];
    const progress = {
      a: { ...EMPTY_PROGRESS('a'), mastery: 80 },
      b: { ...EMPTY_PROGRESS('b'), mastery: 20 },
      c: { ...EMPTY_PROGRESS('c'), mastery: 20 }
    };
    expect(orderForLearning(set, progress).map((item) => item.id)).toEqual(['d', 'c', 'b', 'a']);
  });
});

describe('answers that are right for more than one card', () => {
  const twins: Card[] = [['bank', 'riverside'], ['bank', 'money place'], ['cat', 'pet'], ['dog', 'barks']]
    .map(([term, definition], index) => ({ id: `t${index}`, setId: 's', term, definition, starred: false, createdAt: index, updatedAt: index }));

  it('never offers another right answer as a wrong option', () => {
    for (let seed = 0; seed < 30; seed += 1) expect(buildOptions(twins[0], twins, false, `${seed}`)).not.toContain('money place');
  });

  it('accepts either answer when typed', () => {
    const question = buildQuestion({ id: 'q', card: twins[0], cards: twins, kind: 'typed', reverse: true });
    expect(question.prompt).toBe('bank');
    expect(question.rules?.alsoAccepted).toEqual(['money place']);
  });
});

describe('recallKind', () => {
  it('uses self-grading for answers too long to type', () => {
    const card: Card = { id: 'x', setId: 's', term: 'short', definition: 'a definition that goes on for far more than eight words in total', starred: false, createdAt: 0, updatedAt: 0 };
    expect(recallKind(card, false)).toBe('typed');
    expect(recallKind(card, true)).toBe('self');
  });
});
