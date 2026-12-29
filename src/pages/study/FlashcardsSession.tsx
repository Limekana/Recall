import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, ArrowRight, Shuffle } from 'lucide-react';
import { SessionHeader, SessionProgress } from '../../components/SessionHeader';
import { SpeakButton } from '../../components/SpeakButton';
import { StudyMenu } from '../../components/StudyMenu';
import { textSize } from '../../components/textSize';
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
      <SessionComplete setId={setId} mode="Flashcards" correct={correctCount} answered={queue.length} onAgain={restart}>
        {weakIds.length ? `${weakIds.length} ${weakIds.length === 1 ? 'card is' : 'cards are'} still unsure. Find ${weakIds.length === 1 ? 'it' : 'them'} in Review in a few minutes.` : 'You knew every card.'}
      </SessionComplete>
    );
  }
  if (!currentCard || !side) return null;

  return (
    <div className="focus-page">
      <SessionHeader mode="Flashcards" title={studySet.title} exit={`/sets/${setId}`} exitLabel="Exit session">
        <div className="session-tools">
          <button className={`icon-button icon-button--bordered${shuffle ? ' is-active' : ''}`} onClick={toggleShuffle} aria-pressed={shuffle} aria-label="Shuffle cards" title="Shuffle cards"><Shuffle size={18} /></button>
          <button className={`icon-button icon-button--bordered${reverse ? ' is-active' : ''}`} onClick={() => setReverse((value) => !value)} aria-pressed={reverse} aria-label="Swap term and definition" title="Swap term and definition"><ArrowLeftRight size={18} /></button>
          <StudyMenu starred={{ count: starredCount, value: starredOnly, onChange: setStarredOnly }} />
        </div>
      </SessionHeader>
      <SessionProgress value={position / queue.length} label={`${position + 1} of ${queue.length}`} />

      <section className="study-stage">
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
            <span className="flip-card__face flip-card__front" aria-hidden={flipped}>
              <span className="flip-card__label">{reverse ? 'Definition' : 'Term'}</span>
              <span className="flip-card__text"><strong className={textSize(side.prompt)}>{side.prompt}</strong></span>
            </span>
            <span className="flip-card__face flip-card__back" aria-hidden={!flipped}>
              <span className="flip-card__label">{reverse ? 'Term' : 'Definition'}</span>
              <span className="flip-card__text"><strong className={textSize(side.answer)}>{side.answer}</strong></span>
            </span>
          </button>
          <SpeakButton text={spoken} lang={spokenLang} className="flip-card-wrap__speak" />
        </div>
        <div className="recall-controls">
          {flipped ? (
            <>
              <button className="recall-button recall-button--again" onClick={() => grade(false)}><ArrowLeft size={19} /><span>Still learning<small>Comes back sooner</small></span></button>
              <button className="recall-button recall-button--know" onClick={() => grade(true)}><span>Know it<small>Waits longer</small></span><ArrowRight size={19} /></button>
            </>
          ) : (
            <button className="button button--accent" onClick={() => setFlipped(true)}>Show answer</button>
          )}
        </div>
        <p className="keyboard-hint"><kbd>Space</kbd> flips the card, <kbd>←</kbd> still learning, <kbd>→</kbd> know it</p>
      </section>
    </div>
  );
}
