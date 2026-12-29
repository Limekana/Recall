import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Top row of every study screen. `exit` is a path to go to, or what to do. */
export function SessionHeader({ mode, title, exit, exitLabel, children }: {
  mode: string;
  title: string;
  exit: string | (() => void);
  exitLabel: string;
  children?: ReactNode;
}) {
  return (
    <header className="session-header">
      {typeof exit === 'string'
        ? <Link to={exit} className="icon-button icon-button--bordered" aria-label={exitLabel}><X size={20} /></Link>
        : <button className="icon-button icon-button--bordered" onClick={exit} aria-label={exitLabel}><X size={20} /></button>}
      <div className="session-header__title"><span>{mode}</span><h1>{title}</h1></div>
      {children}
    </header>
  );
}

export function SessionProgress({ position, total }: { position: number; total: number }) {
  const percent = Math.min(100, Math.round((position / Math.max(1, total)) * 100));
  return (
    <div className="session-progress">
      <div className="session-progress__track"><span style={{ width: `${percent}%` }} /></div>
      <span className="session-progress__count">{position + 1} of {total}</span>
    </div>
  );
}
