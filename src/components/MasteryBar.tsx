import { masteryLabel, masteryTone } from '../engine/learningEngine';

export function MasteryBar({ value }: { value: number }) {
  return (
    <div className="mastery">
      <div className="mastery__meta">
        <span>{masteryLabel(value)}</span>
        <span>{Math.round(value)}%</span>
      </div>
      <div className="mastery__track" aria-hidden="true">
        <span className={`mastery__fill mastery__fill--${masteryTone(value)}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
