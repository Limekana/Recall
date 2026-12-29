import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BrainCircuit,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Gamepad2,
  Grid3X3,
  Import,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Volume2
} from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { CardEditor } from '../components/CardEditor';
import { MasteryBar } from '../components/MasteryBar';
import { Menu } from '../components/Menu';
import { SetEditor } from '../components/SetEditor';
import { getDueCards } from '../engine/learningEngine';
import { speechSupported } from '../lib/speech';
import { useNow } from '../lib/useNow';
import { useRecallStore } from '../store/useRecallStore';
import type { Card } from '../types';

const studyModes = [
  { key: 'learn', title: 'Learn', description: 'Questions that start with your weakest cards', icon: BrainCircuit, path: 'study', className: ' mode-card--main mode-card--featured' },
  { key: 'flashcards', title: 'Flashcards', description: 'Flip through and grade yourself', icon: BookOpen, path: 'study', className: ' mode-card--main' },
  { key: 'test', title: 'Test', description: 'Get a score', icon: ClipboardCheck, path: 'test', className: '' },
  { key: 'match', title: 'Match', description: 'Race the clock', icon: Gamepad2, path: 'match', className: '' },
  { key: 'blast', title: 'Block Blast', description: 'Answer to earn blocks', icon: Grid3X3, path: 'blast', className: '' },
  ...(speechSupported ? [{ key: 'spell', title: 'Spell', description: 'Type what you hear', icon: Volume2, path: 'study', className: '' }] : [])
];

export function SetDetailPage() {
  const { setId = '' } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [setEditorOpen, setSetEditorOpen] = useState(false);
  const [cardEditorOpen, setCardEditorOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const sets = useRecallStore((state) => state.sets);
  const allCards = useRecallStore((state) => state.cards);
  const progress = useRecallStore((state) => state.progress);
  const updateSet = useRecallStore((state) => state.updateSet);
  const duplicateSet = useRecallStore((state) => state.duplicateSet);
  const toggleArchiveSet = useRecallStore((state) => state.toggleArchiveSet);
  const deleteSet = useRecallStore((state) => state.deleteSet);
  const addCard = useRecallStore((state) => state.addCard);
  const updateCard = useRecallStore((state) => state.updateCard);
  const toggleStar = useRecallStore((state) => state.toggleStar);
  const deleteCard = useRecallStore((state) => state.deleteCard);
  const studySet = sets.find((item) => item.id === setId);
  const cards = allCards.filter((card) => card.setId === setId);
  const visibleCards = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return cards.filter((card) => !needle || `${card.term} ${card.definition}`.toLocaleLowerCase().includes(needle));
  }, [cards, query]);
  const averageMastery = cards.length
    ? Math.round(cards.reduce((sum, card) => sum + (progress[card.id]?.mastery ?? 0), 0) / cards.length)
    : 0;

  const now = useNow();
  const due = getDueCards(cards, progress, Math.max(now, Date.now())).length;
  const starred = cards.filter((card) => card.starred).length;

  if (!studySet) return <Navigate to="/library" replace />;

  async function removeSet() {
    if (!window.confirm(`Delete “${studySet?.title}” and all of its cards? This cannot be undone.`)) return;
    await deleteSet(setId);
    navigate('/library');
  }

  function removeCard(card: Card) {
    if (!window.confirm(`Delete “${card.term}”? This cannot be undone.`)) return;
    void deleteCard(card.id);
    closeCardEditor();
  }

  async function copySet() {
    const copy = await duplicateSet(setId);
    if (copy) navigate(`/sets/${copy.id}`);
  }

  function closeCardEditor() {
    setCardEditorOpen(false);
    setEditingCard(null);
  }

  function openNewCard() {
    setEditingCard(null);
    setCardEditorOpen(true);
  }

  function openEditCard(card: Card) {
    setEditingCard(card);
    setCardEditorOpen(true);
  }

  return (
    <div className="page">
      <div className="page-top">
        <Link to="/library" className="back-link"><ArrowLeft size={18} /> Library</Link>
        <Menu
          label="Set options"
          icon={<MoreHorizontal size={20} />}
          items={[
            { label: 'Edit details', icon: <Pencil size={17} />, onSelect: () => setSetEditorOpen(true) },
            { label: 'Duplicate', icon: <Copy size={17} />, onSelect: () => void copySet() },
            { label: studySet.archived ? 'Unarchive' : 'Archive', icon: <Archive size={17} />, onSelect: () => void toggleArchiveSet(setId) },
            { label: 'Delete set', icon: <Trash2 size={17} />, danger: true, onSelect: () => void removeSet() }
          ]}
        />
      </div>

      <section className="set-hero">
        <p className="eyebrow">{studySet.subject || 'No subject'}{studySet.archived && ' · Archived'}</p>
        <h1 className={studySet.title.length > 28 ? 'is-long' : undefined}>{studySet.title}</h1>
        <div className="set-hero__facts">
          <span><strong>{cards.length}</strong> {cards.length === 1 ? 'card' : 'cards'}</span>
          {due > 0 && <span className="is-due"><strong>{due}</strong> due</span>}
          {starred > 0 && <span><strong>{starred}</strong> starred</span>}
          {studySet.tags.length > 0 && <span>{studySet.tags.map((tag) => `#${tag}`).join(' ')}</span>}
        </div>
        {cards.length > 0 && <div className="set-hero__mastery"><MasteryBar value={averageMastery} /></div>}
      </section>

      {cards.length > 0 && (
        <section className="section">
          <div className="section-heading"><h2>Study</h2></div>
          <div className={`mode-grid${studyModes.length % 2 ? '' : ' mode-grid--even'}`}>
            {studyModes.map(({ key, title, description, icon: Icon, path, className }) => (
              <Link key={key} to={path === 'study' ? `/study/${setId}/${key}` : `/${path}/${setId}`} className={`mode-card${className}`}>
                <Icon size={className ? 26 : 22} />
                <div><h3>{title}</h3><p>{description}</p></div>
                <ChevronRight size={19} />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        {cards.length === 0 ? (
          <div className="empty-state">
            <BookOpen size={28} />
            <h2>No cards yet</h2>
            <p>Type them one by one, or paste rows from Excel, Sheets or another flashcard app.</p>
            <div className="button-row button-row--center">
              <button className="button button--accent" onClick={openNewCard}><Plus size={18} /> Add a card</button>
              <Link to={`/sets/${setId}/import`} className="button button--secondary"><Import size={18} /> Paste a list</Link>
            </div>
          </div>
        ) : (
          <>
            <div className="section-heading">
              <h2>Cards <span>{cards.length}</span></h2>
              <div className="button-row">
                <Link to={`/sets/${setId}/import`} className="button button--secondary button--compact"><Import size={18} /> Import</Link>
                <button className="button button--primary button--compact" onClick={openNewCard}><Plus size={18} /> Add card</button>
              </div>
            </div>

            {cards.length > 4 && (
              <label className="search-field search-field--cards"><Search size={18} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Find a card" placeholder="Find a card" /></label>
            )}

            <div className="card-list">
              {visibleCards.map((card) => (
                <article key={card.id} className="card-row">
                  <button className={`star-button${card.starred ? ' is-starred' : ''}`} onClick={() => void toggleStar(card.id)} aria-pressed={card.starred} aria-label={`Star ${card.term}`}>
                    <Star size={19} fill={card.starred ? 'currentColor' : 'none'} />
                  </button>
                  <button className="card-row__content" onClick={() => openEditCard(card)}>
                    <strong>{card.term}</strong><span>{card.definition}</span>
                  </button>
                  <MasteryBar value={progress[card.id]?.mastery ?? 0} />
                  <button className="icon-button" onClick={() => openEditCard(card)} aria-label={`Edit ${card.term}`}><Pencil size={18} /></button>
                  <button className="icon-button icon-button--danger" onClick={() => removeCard(card)} aria-label={`Delete ${card.term}`}><Trash2 size={18} /></button>
                </article>
              ))}
              {!visibleCards.length && <p className="empty-inline">No cards match “{query.trim()}”.</p>}
            </div>
          </>
        )}
      </section>

      <SetEditor
        open={setEditorOpen}
        initial={studySet}
        onClose={() => setSetEditorOpen(false)}
        onSave={(values) => updateSet(setId, values)}
      />
      <CardEditor
        open={cardEditorOpen}
        initial={editingCard}
        onClose={closeCardEditor}
        onDelete={editingCard ? () => removeCard(editingCard) : undefined}
        onSave={async (values) => {
          if (editingCard) await updateCard(editingCard.id, values);
          else await addCard(setId, values);
        }}
      />
    </div>
  );
}
