import type { Card, CardProgress } from '../types';

const DAYS = 7;

/** Reviews per local day for the next week. Overdue cards count as today. */
function countByDay(cards: Card[], progress: Record<string, CardProgress>, now: number): { label: string; name: string; count: number }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const days = Array.from({ length: DAYS }, (_, index) => {
    // Date arithmetic, not 24-hour steps, so clock changes don't shift a day.
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const end = new Date(day);
    end.setDate(day.getDate() + 1);
    return {
      end: end.getTime(),
      label: index === 0 ? 'Today' : day.toLocaleDateString('en-GB', { weekday: 'short' }),
      name: index === 0 ? 'Today' : day.toLocaleDateString('en-GB', { weekday: 'long' }),
      count: 0
    };
  });
  cards.forEach((card) => {
    const state = progress[card.id];
    if (!state || state.timesSeen === 0) return;
    const day = days.find((item) => state.nextReview < item.end);
    if (day) day.count += 1;
  });
  return days;
}

export function ReviewForecast({ cards, progress, now }: { cards: Card[]; progress: Record<string, CardProgress>; now: number }) {
  const days = countByDay(cards, progress, now);
  const most = Math.max(1, ...days.map((day) => day.count));
  return (
    <figure className="forecast">
      <figcaption>Reviews over the next 7 days</figcaption>
      <ol>
        {days.map((day, index) => (
          <li key={day.name} className={index === 0 ? 'is-now' : day.count ? '' : 'is-empty'} title={`${day.name}: ${day.count} ${day.count === 1 ? 'card' : 'cards'}`}>
            <div className="forecast__bar"><b>{day.count}</b>{day.count > 0 && <i style={{ height: `${(day.count / most) * 70}%` }} />}</div>
            <span className="forecast__day">{day.label}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
