import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, Shuffle, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SpeakButton } from '../../components/SpeakButton';
import { StudyMenu } from '../../components/StudyMenu';
import { speak } from '../../lib/speech';
import { useStudyCards } from '../../lib/useStudyCards';
import { getCardSide, seededShuffle } from '../../lib/utils';
import { useRecallStore } from '../../store/useRecallStore';
import { useStudyOptions } from '../../store/useStudyOptions';
import type { StudySet } from '../../types';
import { SessionComplete } from './SessionComplete';

export function FlashcardsSession({ studySet }: { studySet: StudySet }) {
  const setId = studySet.id;
  const { allCards, cards, starredCount, starredOnly, setStarredOnly } = useStudyCards(setId);
  const answerCard = useRecallStore((state) => state.answerCard);
  const recordSession = useRecallStore((state) => state.recordSession);
  const autoSpeak = useStudyOptions((state) => state.autoSpeak);
  const [queue, setQueue] = useState(() => cards.map((card) => card.id));
  const [position, setPosition] = useState(0);
  const [round, setRound] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [weakIds, setWeakIds] = useState<string[]>([]);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const startedAt = useRef(Date.now());
  const sessionSaved = useRef(false);
  const lastGraded = useRef('');
  const currentId = queue[position];
  const currentCard = allCards.find((card) => card.id === currentId);
  const isComplete = position >= queue.length;

  // Sync can delete cards mid-session; drop them instead of getting stuck on a missing card.
  const missing = new Set(queue.filter((id) => !allCards.some((card) => card.id === id)));
  if (missing.size) {
    setQueue(queue.filter((id) => !missing.has(id)));
    setPosition(position - queue.slice(0, position).filter((id) => missing.has(id)).length);
    if (currentId && missing.has(currentId)) setFlipped(false);
  }

  useEffect(() => {
    if (!isComplete || sessionSaved.current || !queue.length) return;
    sessionSaved.current = true;
    void recordSession({
      setId, mode: 'flashcards', startedAt: startedAt.current, finishedAt: Date.now(),
      score: correctCount, total: queue.length, weakCardIds: weakIds
    });
  }, [correctCount, isComplete, queue.length, recordSession, setId, weakIds]);

  const grade = useCallback((correct: boolean) => {
    // Ignore repeat key presses and swipes that land before the next card renders.
    const turn = `${position}:${currentCard?.id}`;
    if (!currentCard || lastGraded.current === turn) return;
    lastGraded.current = turn;
    if (correct) setCorrectCount((value) => value + 1);
    else setWeakIds((items) => [...items, currentCard.id]);
    setPosition((value) => value + 1);
    setFlipped(false);
    void answerCard(currentCard.id, { correct, kind: 'self', answeredAt: Date.now() });
  }, [answerCard, currentCard, position]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // A held key must not flip or grade its way through the deck.
      if (isComplete || event.repeat) return;
      if (event.key === ' ' || event.key === 'Enter') {
        // Other focused controls (exit, shuffle, grade buttons) keep their own Space/Enter behaviour.
        const control = (event.target as HTMLElement | null)?.closest?.('a, button');
        if (control && !control.classList.contains('flip-card')) return;
        event.preventDefault();
        setFlipped((value) => !value);
      }
      if (event.key === 'ArrowRight') grade(true);
      if (event.key === 'ArrowLeft') grade(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [grade, isComplete]);

  const side = currentCard && getCardSide(currentCard, reverse);
  const frontLang = reverse ? studySet.definitionLang : studySet.termLang;
  const backLang = reverse ? studySet.termLang : studySet.definitionLang;
  const spoken = side ? (flipped ? side.answer : side.prompt) : '';
  const spokenLang = flipped ? backLang : frontLang;
  useEffect(() => { if (autoSpeak && spoken) void speak(spoken, spokenLang); }, [autoSpeak, spoken, spokenLang]);

  function toggleShuffle() {
    // Only the cards still to go are reordered, so the counter and progress bar keep their place.
    const done = queue.slice(0, position);
    const remaining = queue.slice(position);
    const order = new Map(cards.map((card, index) => [card.id, index]));
    setQueue([...done, ...(shuffle
      ? remaining.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
      : seededShuffle(remaining, `${setId}:${Date.now()}`))]);
    setShuffle(!shuffle);
    setRound((value) => value + 1);
    setFlipped(false);
  }

  function restart() {
    const ids = cards.map((card) => card.id);
    sessionSaved.current = false;
    lastGraded.current = '';
    startedAt.current = Date.now();
    setQueue(shuffle ? seededShuffle(ids, `${Date.now()}`) : ids);
    setRound((value) => value + 1);
    setPosition(0);
    setFlipped(false);
    setCorrectCount(0);
    setWeakIds([]);
  }

  if (isComplete) {
    return (
      <SessionComplete setId={setId} correct={correctCount} answered={queue.length} title="You’ve been through the deck." onAgain={restart}>
        {weakIds.length ? `${weakIds.length} of ${queue.length} cards still need work.` : `You knew all ${queue.length} cards.`}
      </SessionComplete>
    );
  }
  if (!currentCard || !side) return null;

  return (
    <div className="focus-page study-session">
      <header className="session-header">
        <Link to={`/sets/${setId}`} className="icon-button icon-button--bordered" aria-label="Exit session"><X /></Link>
        <div className="session-header__title"><span>Flashcards</span><strong>{studySet.title}</strong></div>
        <div className="session-tools">
          <button className={`icon-button icon-button--bordered${shuffle ? ' is-active' : ''}`} onClick={toggleShuffle} aria-label="Shuffle cards"><Shuffle size={18} /></button>
          <button className={`direction-toggle${reverse ? ' is-active' : ''}`} onClick={() => setReverse((value) => !value)} aria-label="Reverse term and definition">A ↔ B</button>
          <StudyMenu starred={{ count: starredCount, value: starredOnly, onChange: setStarredOnly }} />
        </div>
      </header>
      <div className="session-progress"><span style={{ width: `${Math.round((position / queue.length) * 100)}%` }} /></div>
      <p className="session-counter">{position + 1} / {queue.length}</p>

      <section className="flashcard-stage">
        <div className="flip-card-wrap">
          {/* Keyed per turn: reusing the element would show the next answer while it flips back. */}
          <button
            key={`${round}:${position}:${currentCard.id}`}
            className={`flip-card${flipped ? ' is-flipped' : ''}`}
            onClick={() => setFlipped((value) => !value)}
            onTouchStart={(event) => setTouchStart(event.touches[0].clientX)}
            onTouchEnd={(event) => {
              if (touchStart === null) return;
              const movement = event.changedTouches[0].clientX - touchStart;
              if (Math.abs(movement) > 70) grade(movement > 0);
              setTouchStart(null);
            }}
          >
            <span className="flip-card__face flip-card__front"><small>{reverse ? 'Definition' : 'Term'}</small><strong>{side.prompt}</strong><em><Eye size={16} /> Tap to reveal</em></span>
            <span className="flip-card__face flip-card__back"><small>{reverse ? 'Term' : 'Definition'}</small><strong>{side.answer}</strong><em>Tap to see the prompt</em></span>
          </button>
          <SpeakButton text={spoken} lang={spokenLang} className="flip-card-wrap__speak" />
        </div>
        <div className={`recall-controls${flipped ? ' is-visible' : ''}`} aria-hidden={!flipped}>
          <button className="recall-button recall-button--again" disabled={!flipped} onClick={() => grade(false)}><ArrowLeft size={19} /><span><small>Still learning</small>Show sooner</span></button>
          <button className="recall-button recall-button--know" disabled={!flipped} onClick={() => grade(true)}><span><small>Know it</small>Longer interval</span><ArrowRight size={19} /></button>
        </div>
        <p className="keyboard-hint"><Sparkles size={15} /> Space to flip · arrows to grade</p>
      </section>
    </div>
  );
}
