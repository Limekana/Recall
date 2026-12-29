import { BookOpen, BrainCircuit, ClipboardCheck, Flame, Gamepad2, Grid3X3, RefreshCw, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MasteryBar } from '../components/MasteryBar';
import { PageHeader } from '../components/PageHeader';
import { cardsInActiveSets, getDueCards } from '../engine/learningEngine';
import { formatRelativeDate } from '../lib/utils';
import { useRecallStore } from '../store/useRecallStore';

const modeNames = {
  flashcards: 'Flashcards',
  learn: 'Learn',
  review: 'Review',
  test: 'Test',
  match: 'Match',
  rapid: 'Rapid Fire',
  blast: 'Block Blast',
  spell: 'Spell'
};

const modeIcons = {
  flashcards: BookOpen,
  learn: BrainCircuit,
  review: RefreshCw,
  test: ClipboardCheck,
  match: Gamepad2,
  rapid: Flame,
  blast: Grid3X3,
  spell: Volume2
};

export function ProgressPage() {
  const sets = useRecallStore((state) => state.sets);
  const cards = useRecallStore((state) => state.cards);
  const progress = useRecallStore((state) => state.progress);
  const sessions = useRecallStore((state) => state.sessions);
  const states = Object.values(progress);
  const studied = states.filter((item) => item.timesSeen > 0);
  // Unstudied cards count as 0, matching the per-set bars below.
  const averageMastery = cards.length ? Math.round(states.reduce((sum, item) => sum + item.mastery, 0) / cards.length) : 0;
  const due = getDueCards(cardsInActiveSets(cards, sets), progress).length;
  const correct = states.reduce((sum, item) => sum + item.correctCount, 0);
  const answers = states.reduce((sum, item) => sum + item.timesSeen, 0);
  const accuracy = answers ? Math.round((correct / answers) * 100) : 0;
  const strong = states.filter((item) => item.mastery >= 85).length;
  const building = states.filter((item) => item.mastery >= 55 && item.mastery < 85).length;
  const learning = states.filter((item) => item.mastery > 0 && item.mastery < 55).length;
  const fresh = Math.max(0, cards.length - strong - building - learning);
  const activeSets = sets.filter((item) => !item.archived);
  const groups = [
    { tone: 'strong', label: 'Strong', count: strong },
    { tone: 'building', label: 'Building', count: building },
    { tone: 'learning', label: 'Learning', count: learning },
    { tone: 'new', label: 'New', count: fresh }
  ];

  return (
    <div className="page">
      <PageHeader title="Progress" description="A card’s score goes up when you get it right and down when you miss it." />

      <section className="progress-overview" aria-label="Overview">
        <div className="mastery-dial" style={{ '--mastery': `${averageMastery * 3.6}deg` } as React.CSSProperties}>
          <span><strong>{averageMastery}%</strong><small>overall mastery</small></span>
        </div>
        <dl className="progress-metrics">
          <div><dt>{studied.length === 1 ? 'card' : 'cards'} studied</dt><dd>{studied.length}</dd></div>
          <div><dt>answers correct</dt><dd>{accuracy}%</dd></div>
          <div><dt>due now</dt><dd>{due}</dd></div>
          <div><dt>{sessions.length === 1 ? 'session' : 'sessions'}</dt><dd>{sessions.length}</dd></div>
        </dl>
      </section>

      <section className="section">
        <div className="section-heading"><h2>Where your cards stand</h2></div>
        <div className="distribution-bar" aria-hidden="true">
          {groups.filter((group) => group.count > 0).map((group) => <span key={group.tone} className={`is-${group.tone}`} style={{ flex: group.count }} />)}
        </div>
        <ul className="distribution-legend">
          {groups.map((group) => <li key={group.tone}><i className={`is-${group.tone}`} /> {group.label} <strong>{group.count}</strong></li>)}
        </ul>
      </section>

      <div className="progress-columns">
        <section className="section">
          <div className="section-heading"><h2>By set</h2></div>
          {activeSets.map((studySet) => {
            const setCards = cards.filter((card) => card.setId === studySet.id);
            const mastery = setCards.length ? Math.round(setCards.reduce((sum, card) => sum + (progress[card.id]?.mastery ?? 0), 0) / setCards.length) : 0;
            return (
              <Link to={`/sets/${studySet.id}`} key={studySet.id} className="set-progress-row">
                <div><strong>{studySet.title}</strong><small>{setCards.length} {setCards.length === 1 ? 'card' : 'cards'}</small></div>
                <MasteryBar value={mastery} />
              </Link>
            );
          })}
          {!activeSets.length && <p className="empty-inline">Your sets show up here.</p>}
        </section>

        <section className="section">
          <div className="section-heading"><h2>Recent sessions</h2></div>
          {sessions.slice().sort((a, b) => b.finishedAt - a.finishedAt).slice(0, 8).map((session) => {
            const studySet = sets.find((item) => item.id === session.setId);
            const SessionIcon = modeIcons[session.mode];
            const result = session.mode === 'match'
              ? `${session.metadata?.seconds ?? '—'}s`
              : session.mode === 'blast'
                ? Number(session.metadata?.score ?? 0).toLocaleString()
                : session.total ? `${Math.round((session.score / session.total) * 100)}%` : '—';
            const from = studySet?.title ?? (session.mode === 'review' ? 'Mixed sets' : 'Deleted set');
            return (
              <div className="session-row" key={session.id}>
                <div className={`session-row__icon session-row__icon--${session.mode}`}><SessionIcon size={18} /></div>
                <div><strong>{modeNames[session.mode]}</strong><span>{formatRelativeDate(session.finishedAt)} · {from}</span></div>
                <em>{result}</em>
              </div>
            );
          })}
          {!sessions.length && <p className="empty-inline">Finish a study session to see it here.</p>}
        </section>
      </div>
    </div>
  );
}
