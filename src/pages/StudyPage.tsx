import { Navigate, useParams } from 'react-router-dom';
import { useStudyCards } from '../lib/useStudyCards';
import { FlashcardsSession } from './study/FlashcardsSession';
import { LearnSession } from './study/LearnSession';
import { SpellSession } from './study/SpellSession';

const sessions = { flashcards: FlashcardsSession, learn: LearnSession, spell: SpellSession };

export function StudyPage() {
  const { setId = '', mode = 'flashcards' } = useParams();
  const { studySet, cards, selectionKey } = useStudyCards(setId);
  if (!studySet) return <Navigate to="/library" replace />;
  if (!cards.length || !(mode in sessions)) return <Navigate to={`/sets/${setId}`} replace />;
  const Session = sessions[mode as keyof typeof sessions];
  return <Session key={`${mode}:${selectionKey}`} studySet={studySet} />;
}
