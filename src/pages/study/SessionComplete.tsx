import type { ReactNode } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';

export function SessionComplete({ setId, mode, correct, answered, children, onAgain }: {
  setId: string; mode: string; correct: number; answered: number; children: ReactNode; onAgain: () => void;
}) {
  return (
    <div className="focus-page">
      <section className="completion">
        <div className="completion__icon"><Check size={34} /></div>
        <p className="eyebrow">{mode} finished</p>
        <h1 className="completion__score">{Math.round((correct / Math.max(1, answered)) * 100)}%<small>{correct} of {answered} {answered === 1 ? 'answer' : 'answers'} correct</small></h1>
        <p>{children}</p>
        <div className="button-row button-row--center">
          <button className="button button--secondary" onClick={onAgain}><RotateCcw size={18} /> Again</button>
          <Link className="button button--accent" to={`/sets/${setId}`}>Back to set <ArrowRight size={18} /></Link>
        </div>
      </section>
    </div>
  );
}
