import type { AnswerEvent, Card, CardProgress, QuestionKind, StudySet } from '../types';
import { clamp, seededNumber } from '../lib/utils';

export const EMPTY_PROGRESS = (cardId: string, now = Date.now()): CardProgress => ({
  cardId,
  mastery: 0,
  timesSeen: 0,
  correctCount: 0,
  incorrectCount: 0,
  streak: 0,
  lastSeen: null,
  nextReview: now
});

export function chooseQuestionKind(progress: CardProgress, cardId: string): QuestionKind {
  // Nobody can recall a card they have never seen.
  if (progress.timesSeen === 0) return 'choice';
  const roll = seededNumber(`${cardId}:${progress.timesSeen}`) % 100;
  if (progress.mastery < 35) return roll < 78 ? 'choice' : 'typed';
  if (progress.mastery < 72) return roll < 48 ? 'choice' : 'typed';
  return roll < 18 ? 'choice' : 'typed';
}

const DAY_MS = 86_400_000;
/** Quizlet and SuperMemo-style schedules both grow the gap by a little more than double. */
const MAX_INTERVAL_GROWTH = 2.5;

function reviewDelayMs(mastery: number, correct: boolean, kind: QuestionKind, streak: number): number {
  if (!correct) return mastery < 35 ? 5 * 60_000 : 15 * 60_000;
  const typedBonus = kind === 'typed' ? 1.35 : 1;
  const streakBonus = 1 + Math.min(streak, 5) * 0.08;
  const baseDays = mastery >= 90 ? 30 : mastery >= 75 ? 14 : mastery >= 55 ? 7 : mastery >= 35 ? 3 : 1;
  return Math.round(baseDays * typedBonus * streakBonus * DAY_MS);
}

/**
 * When to show the card next. Mastery sets how long the gap may be, but the gap can only grow from
 * time that really passed since the last answer: ten correct answers in one evening prove
 * short-term memory, so the card still returns tomorrow.
 */
function nextReviewAt(previous: CardProgress, mastery: number, event: AnswerEvent, streak: number): number {
  const delay = reviewDelayMs(mastery, event.correct, event.kind, streak);
  if (!event.correct) return event.answeredAt + delay;
  const elapsed = previous.lastSeen === null ? 0 : Math.max(0, event.answeredAt - previous.lastSeen);
  const earned = event.answeredAt + Math.min(delay, Math.max(DAY_MS, elapsed * MAX_INTERVAL_GROWTH));
  // Extra practice before the due date never pulls the review closer.
  return previous.timesSeen > 0 ? Math.max(earned, previous.nextReview) : earned;
}

export function applyAnswer(
  current: CardProgress | undefined,
  cardId: string,
  event: AnswerEvent
): CardProgress {
  const progress = current ?? EMPTY_PROGRESS(cardId, event.answeredAt);
  const nextStreak = event.correct ? progress.streak + 1 : 0;
  // Typing proves more than judging yourself, which proves more than picking from a list.
  const formatGain = event.kind === 'typed' ? 14 : event.kind === 'self' ? 11 : 8;
  const gain = formatGain + Math.min(nextStreak, 4);
  const penalty = event.kind === 'typed' ? 16 : 12;
  const mastery = clamp(progress.mastery + (event.correct ? gain : -penalty), 0, 100);

  return {
    ...progress,
    mastery,
    timesSeen: progress.timesSeen + 1,
    correctCount: progress.correctCount + (event.correct ? 1 : 0),
    incorrectCount: progress.incorrectCount + (event.correct ? 0 : 1),
    streak: nextStreak,
    lastSeen: event.answeredAt,
    nextReview: nextReviewAt(progress, mastery, event, nextStreak)
  };
}

/** Cards of sets that aren't archived. Archiving a finished course also ends its reviews. */
export function cardsInActiveSets(cards: Card[], sets: StudySet[]): Card[] {
  const active = new Set(sets.filter((item) => !item.archived).map((item) => item.id));
  return cards.filter((card) => active.has(card.setId));
}

export function getDueCards(cards: Card[], progress: Record<string, CardProgress>, now = Date.now()): Card[] {
  return cards.filter((card) => {
    const state = progress[card.id];
    return Boolean(state && state.timesSeen > 0 && state.nextReview <= now);
  });
}

export function masteryLabel(mastery: number): string {
  if (mastery >= 85) return 'Strong';
  if (mastery >= 55) return 'Building';
  if (mastery > 0) return 'Learning';
  return 'New';
}

export function masteryTone(mastery: number): 'strong' | 'building' | 'learning' | 'new' {
  if (mastery >= 85) return 'strong';
  if (mastery >= 55) return 'building';
  if (mastery > 0) return 'learning';
  return 'new';
}

/**
 * Learn-session order: weakest cards first (missed and low-mastery, with "difficult" stars
 * counting as a little weaker), well-known cards last. Ties keep the set order.
 */
export function orderForLearning<T extends Pick<Card, 'id' | 'starred'>>(cards: T[], progress: Record<string, CardProgress>): T[] {
  const weight = (card: T) => (progress[card.id]?.mastery ?? 0) - (card.starred ? 10 : 0);
  return cards
    .map((card, index) => ({ card, index, weight: weight(card) }))
    .sort((a, b) => a.weight - b.weight || a.index - b.index)
    .map(({ card }) => card);
}
