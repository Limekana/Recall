import { useMemo, useState } from 'react';
import { Archive, Plus, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { SetCard } from '../components/SetCard';
import { SetEditor } from '../components/SetEditor';
import { useRecallStore } from '../store/useRecallStore';
import { sortByRecentActivity } from '../lib/activity';

export function LibraryPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const sets = useRecallStore((state) => state.sets);
  const cards = useRecallStore((state) => state.cards);
  const progress = useRecallStore((state) => state.progress);
  const sessions = useRecallStore((state) => state.sessions);
  const createSet = useRecallStore((state) => state.createSet);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const matching = sets
      .filter((item) => item.archived === showArchived)
      .filter((item) => !needle || `${item.title} ${item.subject} ${item.tags.join(' ')}`.toLocaleLowerCase().includes(needle));
    return sortByRecentActivity(matching, cards, progress, sessions);
  }, [cards, progress, query, sessions, sets, showArchived]);

  return (
    <div className="page">
      <PageHeader
        title="Library"
        action={<button className="button button--primary button--compact" onClick={() => setEditorOpen(true)}><Plus size={18} /> New set</button>}
      />

      <div className="library-toolbar">
        <label className="search-field">
          <Search size={19} />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search sets" placeholder="Search titles, subjects or tags" />
        </label>
        <button className="button button--secondary filter-button" aria-pressed={showArchived} onClick={() => setShowArchived((value) => !value)}>
          <Archive size={18} /> Archived
        </button>
      </div>

      {filtered.length ? (
        <div className="set-grid">
          {filtered.map((studySet) => (
            <SetCard key={studySet.id} studySet={studySet} cards={cards.filter((card) => card.setId === studySet.id)} progress={progress} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          {query ? <Search size={28} /> : <Archive size={28} />}
          <h2>{query ? 'No matches' : showArchived ? 'No archived sets' : 'No sets yet'}</h2>
          <p>{query ? 'Try another title, subject or tag.' : showArchived ? 'Sets you archive move here and leave Review.' : 'Create a set, then type cards or paste them from a spreadsheet.'}</p>
          {!query && !showArchived && <button className="button button--accent" onClick={() => setEditorOpen(true)}><Plus size={18} /> Create a set</button>}
        </div>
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
