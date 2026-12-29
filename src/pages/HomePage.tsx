import { useMemo, useState } from 'react';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { ReviewForecast } from '../components/ReviewForecast';
import { SetCard } from '../components/SetCard';
import { SetEditor } from '../components/SetEditor';
import { RecallMark } from '../components/RecallMark';
import { cardsInActiveSets, getDueCards } from '../engine/learningEngine';
import { sortByRecentActivity } from '../lib/activity';
import { reviewMinutes } from '../lib/reviewTime';
import { useNow } from '../lib/useNow';
import { useRecallStore } from '../store/useRecallStore';
import type { Card, StudySet } from '../types';

/** "5 from Cell biology and 4 from Swedish", at most two sets by name. */
function dueSummary(dueCards: Card[], sets: StudySet[]): string {
  const counts = new Map<string, number>();
  dueCards.forEach((card) => counts.set(card.setId, (counts.get(card.setId) ?? 0) + 1));
  const bySize = [...counts].sort((a, b) => b[1] - a[1]);
  const title = (setId: string) => sets.find((item) => item.id === setId)?.title ?? 'another set';
  if (bySize.length === 1) return `From ${title(bySize[0][0])}.`;
  const [first, second, ...others] = bySize.map(([setId, count]) => `${count} from ${title(setId)}`);
  const rest = bySize.slice(2).reduce((sum, [, count]) => sum + count, 0);
  return others.length
    ? `${first}, ${second} and ${rest} from ${others.length} other ${others.length === 1 ? 'set' : 'sets'}.`
    : `${first} and ${second}.`;
}

export function HomePage() {
  const navigate = useNavigate();
  const [editorOpen, setEditorOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const sets = useRecallStore((state) => state.sets);
  const cards = useRecallStore((state) => state.cards);
  const progress = useRecallStore((state) => state.progress);
  const sessions = useRecallStore((state) => state.sessions);
  const createSet = useRecallStore((state) => state.createSet);
  const createStarterSet = useRecallStore((state) => state.createStarterSet);
  const activeSets = useMemo(
    () => sortByRecentActivity(sets.filter((item) => !item.archived), cards, progress, sessions),
    [cards, progress, sessions, sets]
  );
  const now = useNow();
  const activeCards = useMemo(() => cardsInActiveSets(cards, sets), [cards, sets]);
  const dueCards = useMemo(() => getDueCards(activeCards, progress, Math.max(now, Date.now())), [activeCards, now, progress]);
  const strong = cards.filter((card) => (progress[card.id]?.mastery ?? 0) >= 85).length;
  const studied = Object.values(progress).some((item) => item.timesSeen > 0);
  const weekAgo = Date.now() - 7 * 86_400_000;
  const weekSessions = sessions.filter((session) => session.finishedAt >= weekAgo).length;

  async function addStarter() {
    if (starting) return;
    setStarting(true);
    const studySet = await createStarterSet();
    navigate(`/sets/${studySet.id}`);
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow={new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        title="Today"
        action={<button className="button button--secondary button--compact" onClick={() => setEditorOpen(true)}><Plus size={18} /> New set</button>}
      />

      {activeSets.length === 0 ? (
        <section className="first-run">
          <div className="first-run__orbit" aria-hidden="true"><RecallMark /></div>
          <div>
            <h2>Make your first set.</h2>
            <p>Type cards by hand or paste them from a spreadsheet. Everything is saved on this device. You don’t need an account.</p>
            <div className="button-row">
              <button className="button button--accent" onClick={() => setEditorOpen(true)}><Plus size={18} /> Create a set</button>
              <button className="button button--secondary" onClick={() => void addStarter()} disabled={starting}>
                <Sparkles size={18} /> {starting ? 'Preparing…' : 'Try an example set'}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="due-panel">
            <div className="due-panel__main">
              <p className="eyebrow">Review</p>
              {dueCards.length ? (
                <>
                  <h2 className="due-panel__count"><strong>{dueCards.length}</strong> {dueCards.length === 1 ? 'card' : 'cards'} due</h2>
                  <p>{dueSummary(dueCards, sets)} About {reviewMinutes(dueCards.length)}.</p>
                  <Link to="/review" className="button button--accent">Review now <ArrowRight size={18} /></Link>
                </>
              ) : (
                <>
                  <h2>Nothing due</h2>
                  <p>{studied ? 'You’re caught up. You can still study any set.' : 'Cards show up here after you’ve studied them once.'}</p>
                  <Link to={`/sets/${activeSets[0].id}`} className="button button--accent">Open latest set <ArrowRight size={18} /></Link>
                </>
              )}
            </div>
            <ReviewForecast cards={activeCards} progress={progress} now={now} />
          </section>

          <section className="section">
            <div className="section-heading">
              <h2>Recent sets</h2>
              <Link to="/library" className="text-link">Library <ArrowRight size={16} /></Link>
            </div>
            <div className="set-grid">
              {activeSets.slice(0, 3).map((studySet) => (
                <SetCard key={studySet.id} studySet={studySet} cards={cards.filter((card) => card.setId === studySet.id)} progress={progress} />
              ))}
            </div>
          </section>

          <section className="section" aria-label="Totals">
            <dl className="fact-strip">
              <div><dt>{weekSessions === 1 ? 'session' : 'sessions'} this week</dt><dd>{weekSessions}</dd></div>
              <div><dt>strong {strong === 1 ? 'card' : 'cards'}</dt><dd>{strong}</dd></div>
              <div><dt>{cards.length === 1 ? 'card' : 'cards'} in total</dt><dd>{cards.length}</dd></div>
            </dl>
          </section>
        </>
      )}

      <SetEditor
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSave={async (values) => {
          const studySet = await createSet(values);
          navigate(`/sets/${studySet.id}`);
        }}
      />
    </div>
  );
}
