import type { CardProgress } from '../types';

const MINUTE = 60_000;
const DAY = 86_400_000;

/** "4 minutes": what a review of this many cards usually takes. */
export function reviewMinutes(cardCount: number): string {
  const minutes = Math.max(1, Math.ceil(cardCount * 0.35));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** "5 minutes" or "3 days" until the card is due again. */
export function timeUntilReview(state: CardProgress, now: number): string {
  const wait = Math.max(0, state.nextReview - now);
  // Round first, so 59.6 minutes doesn't read as "60 minutes".
  const minutes = Math.max(1, Math.round(wait / MINUTE));
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.round(wait / (60 * MINUTE));
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.round(wait / DAY);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}
