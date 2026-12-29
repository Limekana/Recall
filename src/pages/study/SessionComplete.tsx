import type { ReactNode } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';

export function SessionComplete({ setId, correct, answered, title, children, onAgain }: {
  setId: string; correct: number; answered: number; title: string; children: ReactNode; onAgain: () => void;
}) {
  return (
    <div className="focus-page completion-screen">
      <div className="completion-orbit"><CheckCircle2 /></div>
      <p className="eyebrow">Session complete</p>
      <h1>{title}</h1>
      <p>{children}</p>
      <div className="completion-score"><strong>{Math.round((correct / Math.max(1, answered)) * 100)}%</strong><span>accuracy</span></div>
      <div className="button-row button-row--center">
        <button className="button button--secondary" onClick={onAgain}><RotateCcw size={18} /> Again</button>
        <Link className="button button--primary" to={`/sets/${setId}`}>Back to set <ArrowRight size={18} /></Link>
      </div>
    </div>
  );
}
