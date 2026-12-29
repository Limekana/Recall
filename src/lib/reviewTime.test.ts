import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS } from '../engine/learningEngine';
import { reviewMinutes, timeUntilReview } from './reviewTime';

const now = 1_800_000_000_000;
const until = (ms: number) => timeUntilReview({ ...EMPTY_PROGRESS('card', now), nextReview: now + ms }, now);

describe('reviewMinutes', () => {
  it('never says zero minutes', () => {
    expect(reviewMinutes(1)).toBe('1 minute');
    expect(reviewMinutes(9)).toBe('4 minutes');
  });
});

describe('timeUntilReview', () => {
  it('uses the largest unit that fits', () => {
    expect(until(5 * 60_000)).toBe('5 minutes');
    expect(until(3 * 3_600_000)).toBe('3 hours');
    expect(until(86_400_000)).toBe('1 day');
    expect(until(7 * 86_400_000)).toBe('7 days');
  });

  it('rounds up to the next unit instead of saying 60 minutes or 24 hours', () => {
    expect(until(59.6 * 60_000)).toBe('1 hour');
    expect(until(23.7 * 3_600_000)).toBe('1 day');
  });

  it('says one minute for a card that is already due', () => {
    expect(until(-1)).toBe('1 minute');
  });
});
