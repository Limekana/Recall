import type { Card, CardProgress, GradingRules, QuestionKind, StudySet, TestQuestion } from '../types';
import { chooseQuestionKind } from './learningEngine';
import { getCardSide, seededNumber, seededShuffle } from '../lib/utils';

export type AnswerSettings = Pick<StudySet, 'answerRule' | 'grading'>;

/** `seed` must change between questions: fixed options teach the position instead of the answer. */
export function buildOptions(card: Card, cards: Card[], reverse: boolean, seed: string, count = 4): string[] {
  const { prompt, answer } = getCardSide(card, reverse);
  const distractors = cards
    .map((candidate) => getCardSide(candidate, reverse))
    // Another card with the same prompt has an answer that is also right, so it can't be a wrong option.
    .filter((side) => side.prompt !== prompt && side.answer !== answer)
    .map((side) => side.answer)
    .filter((value, index, list) => list.indexOf(value) === index);
  const selected = seededShuffle(distractors, `${seed}:options`).slice(0, Math.max(0, count - 1));
  return seededShuffle([answer, ...selected], `${seed}:answer-position`);
}

/**
 * Recall questions run the opposite way to multiple choice: by default you see the definition
 * and type the term, because typing a whole definition word-for-word is rarely a fair test.
 * The reverse toggle flips both.
 */
export function writtenReverse(reverse: boolean): boolean {
  return !reverse;
}

/** Past this, typing tests patience rather than memory, so you grade yourself instead. */
export function isTooLongToType(answer: string): boolean {
  return answer.length > 60 || answer.trim().split(/\s+/).length > 8;
}

function rulesFor(card: Card, cards: Card[], reverse: boolean, settings: AnswerSettings): GradingRules {
  const own = getCardSide(card, reverse);
  const others = cards.map((candidate) => getCardSide(candidate, reverse)).filter((side) => side.answer !== own.answer);
  return {
    alsoAccepted: others.filter((side) => side.prompt === own.prompt).map((side) => side.answer),
    otherAnswers: others.filter((side) => side.prompt !== own.prompt).map((side) => side.answer),
    acceptAny: settings.answerRule !== 'all',
    strict: settings.grading === 'strict'
  };
}

interface QuestionInput {
  id: string;
  card: Card;
  cards: Card[];
  kind: 'choice' | 'typed' | 'self';
  reverse: boolean;
  settings?: AnswerSettings;
}

/** Builds one question. Multiple choice needs a wrong option to offer; without one it becomes typed. */
export function buildQuestion({ id, card, cards, kind, reverse, settings = {} }: QuestionInput): TestQuestion {
  const options = kind === 'choice' ? buildOptions(card, cards, reverse, id) : [];
  const actual = kind === 'choice' && options.length < 2 ? 'typed' : kind;
  const flipped = actual === 'choice' ? reverse : writtenReverse(reverse);
  const side = getCardSide(card, flipped);
  return {
    id,
    cardId: card.id,
    kind: actual,
    prompt: side.prompt,
    answer: side.answer,
    promptSide: flipped ? 'definition' : 'term',
    ...(actual === 'choice' ? { options } : { rules: rulesFor(card, cards, flipped, settings) })
  };
}

/** The recall format for a card: typed, or self-graded when the answer is too long to type. */
export function recallKind(card: Card, reverse: boolean): 'typed' | 'self' {
  return isTooLongToType(getCardSide(card, writtenReverse(reverse)).answer) ? 'self' : 'typed';
}

/** Question for Review and the games, where the format follows the card's mastery. */
export function buildLearnQuestion(
  card: Card,
  cards: Card[],
  progress: CardProgress,
  reverse: boolean,
  settings: AnswerSettings = {},
  /**
   * Block Blast has no self-graded view, so it asks long answers as multiple choice. It also
   * has to fit four options on a phone screen, so choices ask the other way round when that
   * makes the options shorter.
   */
  longAnswer: 'self' | 'choice' = 'self'
): TestQuestion {
  let kind: 'choice' | 'typed' | 'self' = cards.length >= 3 && chooseQuestionKind(progress, card.id) === 'choice' ? 'choice' : 'typed';
  if (kind === 'typed' && recallKind(card, reverse) === 'self') kind = longAnswer;
  const input = { id: `${card.id}:${progress.timesSeen}`, card, cards, kind, reverse, settings };
  const question = buildQuestion(input);
  if (longAnswer !== 'choice' || question.kind !== 'choice' || longestOption(question) <= LONG_OPTION) return question;
  const flipped = buildQuestion({ ...input, reverse: !reverse });
  return flipped.kind === 'choice' && longestOption(flipped) < longestOption(question) ? flipped : question;
}

/** Option text past this is laid out one per row, which needs more height than a phone has to spare. */
export const LONG_OPTION = 60;

function longestOption(question: TestQuestion): number {
  return Math.max(0, ...(question.options ?? []).map((option) => option.length));
}

export function buildTest(
  cards: Card[],
  amount: number,
  enabledKinds: QuestionKind[],
  reverse: boolean,
  seed = String(Date.now()),
  settings: AnswerSettings = {},
  /** Wrong options may come from the whole set even when only some cards are tested. */
  allCards: Card[] = cards
): TestQuestion[] {
  const pool = seededShuffle(cards, seed).slice(0, Math.min(amount, cards.length));
  return pool.map((card, index) => {
    const id = `${seed}:${card.id}`;
    const kind = enabledKinds[index % enabledKinds.length] ?? 'typed';
    if (kind !== 'true-false') {
      return buildQuestion({ id, card, cards: allCards, kind: kind === 'choice' && allCards.length >= 3 ? 'choice' : 'typed', reverse, settings });
    }
    const side = getCardSide(card, reverse);
    const alternates = allCards.map((candidate) => getCardSide(candidate, reverse))
      .filter((candidate) => candidate.prompt !== side.prompt && candidate.answer !== side.answer);
    const alternate = alternates[seededNumber(`${id}:alternate`) % Math.max(1, alternates.length)];
    // Without a genuinely different answer to show, the statement can only be true.
    const shouldBeTrue = !alternate || seededNumber(id) % 2 === 0;
    return {
      id,
      cardId: card.id,
      kind,
      prompt: side.prompt,
      answer: side.answer,
      promptSide: reverse ? 'definition' : 'term',
      shownStatement: shouldBeTrue ? side.answer : alternate.answer,
      expectedBoolean: shouldBeTrue
    };
  });
}
