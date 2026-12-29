import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, ArrowRight, Check, RotateCcw, Shuffle } from 'lucide-react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { QuestionStage } from '../components/QuestionStage';
import { SessionHeader, SessionProgress } from '../components/SessionHeader';
import { textSize } from '../components/textSize';
import { EMPTY_PROGRESS, orderForLearning } from '../engine/learningEngine';
import { buildLearnQuestion } from '../engine/questions';
import { getCardSide, gradeAnswer, seededShuffle } from '../lib/utils';
import { timeUntilReview } from '../lib/reviewTime';
import { useRecallStore } from '../store/useRecallStore';
import type { CardProgress, QuestionKind, TestQuestion } from '../types';

interface Feedback {
  correct: boolean;
  answer: string;
  given?: string;
  kind: QuestionKind;
  cardId: string;
  before: CardProgress | undefined;
  overridden?: boolean;
  typo?: boolean;
}

export function StudyPage() {
  const { setId = '', mode = 'flashcards' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const studySet = useRecallStore((state) => state.sets.find((item) => item.id === setId));
  const storedCards = useRecallStore((state) => state.cards);
  const allCards = storedCards.filter((card) => card.setId === setId);
  const progress = useRecallStore((state) => state.progress);
  const answerCard = useRecallStore((state) => state.answerCard);
  const reviseAnswer = useRecallStore((state) => state.reviseAnswer);
  const recordSession = useRecallStore((state) => state.recordSession);
  const requestedIds = searchParams.get('cards')?.split(',').filter(Boolean) ?? [];
  const targetedCards = requestedIds.length ? allCards.filter((card) => requestedIds.includes(card.id)) : allCards;
  const [reverse, setReverse] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  // Learn starts with the weakest cards; flashcards keep set order.
  const initialOrder = () => (mode === 'learn' ? orderForLearning(targetedCards, progress) : targetedCards).map((card) => card.id);
  const [queue, setQueue] = useState<string[]>(initialOrder);
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [correctCount, setCorrectCount] = useState(0);
  const [weakIds, setWeakIds] = useState<string[]>([]);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const startedAt = useRef(Date.now());
  const sessionSaved = useRef(false);
  const typedInput = useRef<HTMLInputElement>(null);
  const isLearn = mode === 'learn';
  const currentId = queue[position];
  const currentCard = allCards.find((card) => card.id === currentId);
  const isComplete = queue.length > 0 && position >= queue.length;
  // Sync can delete cards mid-session; drop them instead of getting stuck on a missing card.
  const missing = new Set(queue.filter((id) => !allCards.some((card) => card.id === id)));
  if (missing.size) {
    setQueue(queue.filter((id) => !missing.has(id)));
    setPosition(position - queue.slice(0, position).filter((id) => missing.has(id)).length);
    if (currentId && missing.has(currentId)) {
      setFlipped(false);
      setFeedback(null);
      setTypedAnswer('');
    }
  }
  // Freeze the question for the current turn. Answering updates progress, which would otherwise
  // re-roll the question format (typed ↔ choice) while the feedback is still on screen.
  const [round, setRound] = useState(0);
  const questionKey = isLearn && currentCard ? `${round}:${position}:${currentCard.id}:${reverse}` : '';
  const [frozenQuestion, setFrozenQuestion] = useState<{ key: string; question: TestQuestion | null }>({ key: '', question: null });
  if (frozenQuestion.key !== questionKey) {
    setFrozenQuestion({
      key: questionKey,
      question: questionKey && currentCard
        ? buildLearnQuestion(currentCard, allCards, progress[currentCard.id] ?? EMPTY_PROGRESS(currentCard.id), reverse)
        : null
    });
  }
  const question = frozenQuestion.key === questionKey ? frozenQuestion.question : null;

  useEffect(() => {
    if (question?.kind === 'typed' && !feedback) typedInput.current?.focus();
  }, [feedback, question]);

  useEffect(() => {
    if (!isComplete || sessionSaved.current) return;
    sessionSaved.current = true;
    void recordSession({
      setId,
      mode: isLearn ? 'learn' : 'flashcards',
      startedAt: startedAt.current,
      finishedAt: Date.now(),
      score: correctCount,
      total: Math.max(targetedCards.length, correctCount + weakIds.length),
      weakCardIds: [...new Set(weakIds)]
    });
  }, [correctCount, isComplete, isLearn, recordSession, setId, targetedCards.length, weakIds]);

  const lastGraded = useRef('');
  const advanceFlashcard = useCallback((correct: boolean) => {
    // Ignore repeat key presses / swipes that land before the next card renders.
    const turn = `${position}:${currentCard?.id}`;
    if (!currentCard || lastGraded.current === turn) return;
    lastGraded.current = turn;
    if (correct) setCorrectCount((value) => value + 1);
    else setWeakIds((items) => [...items, currentCard.id]);
    setPosition((value) => value + 1);
    setFlipped(false);
    void answerCard(currentCard.id, { correct, kind: 'choice', answeredAt: Date.now() });
  }, [answerCard, currentCard, position]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // A held key must not flip or grade its way through the deck.
      if (isLearn || isComplete || event.repeat) return;
      if (event.key === ' ' || event.key === 'Enter') {
        // Other focused controls (exit, shuffle, grade buttons) keep their own Space/Enter behaviour.
        const control = (event.target as HTMLElement | null)?.closest?.('a, button');
        if (control && !control.classList.contains('flip-card')) return;
        event.preventDefault();
        setFlipped((value) => !value);
      }
      if (event.key === 'ArrowRight') advanceFlashcard(true);
      if (event.key === 'ArrowLeft') advanceFlashcard(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceFlashcard, isComplete, isLearn]);

  const nextLearn = useCallback(() => {
    setPosition((value) => value + 1);
    setFeedback(null);
    setTypedAnswer('');
  }, []);

  useEffect(() => {
    if (!isLearn || !feedback) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLButtonElement | null;
      // An enabled focused button (e.g. "I was right") handles Enter itself.
      if (event.key !== 'Enter' || (target?.tagName === 'BUTTON' && !target.disabled)) return;
      event.preventDefault();
      nextLearn();
    }
    // Registered after the submitting keydown has finished dispatching, so it can't skip the feedback.
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feedback, isLearn, nextLearn]);

  if (!studySet) return <Navigate to="/library" replace />;
  if (!targetedCards.length) return <Navigate to={`/sets/${setId}`} replace />;
  if (mode !== 'flashcards' && mode !== 'learn') return <Navigate to={`/sets/${setId}`} replace />;

  function toggleShuffle() {
    const next = !shuffle;
    setShuffle(next);
    // Only the cards still to go are reordered, so the counter and progress bar keep their place.
    const done = queue.slice(0, position);
    const remaining = queue.slice(position);
    if (next) {
      setQueue([...done, ...seededShuffle(remaining, `${setId}:${Date.now()}`)]);
    } else {
      const order = new Map(initialOrder().map((id, index) => [id, index]));
      setQueue([...done, ...remaining.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))]);
    }
    setRound((value) => value + 1);
    setFlipped(false);
  }

  async function gradeLearn(correct: boolean, kind: QuestionKind, given?: string, typo = false) {
    if (!currentCard || !question || feedback) return;
    const before = progress[currentCard.id];
    setFeedback({ correct, answer: question.answer, given, kind, cardId: currentCard.id, before, typo });
    if (correct) setCorrectCount((value) => value + 1);
    else {
      setWeakIds((items) => [...items, currentCard.id]);
      setQueue((items) => [...items, currentCard.id]);
    }
    await answerCard(currentCard.id, { correct, kind, answeredAt: Date.now() });
  }

  async function overrideLearn() {
    if (!feedback || feedback.correct) return;
    const { cardId, before, kind } = feedback;
    setFeedback({ ...feedback, correct: true, overridden: true });
    setCorrectCount((value) => value + 1);
    setWeakIds((items) => {
      const index = items.lastIndexOf(cardId);
      return index < 0 ? items : [...items.slice(0, index), ...items.slice(index + 1)];
    });
    setQueue((items) => {
      const index = items.lastIndexOf(cardId);
      return index > position ? [...items.slice(0, index), ...items.slice(index + 1)] : items;
    });
    await reviseAnswer(cardId, before, { correct: true, kind, answeredAt: Date.now() });
  }

  function submitTyped(event: React.FormEvent) {
    event.preventDefault();
    if (!question || !typedAnswer.trim()) return;
    const grade = gradeAnswer(typedAnswer, question.answer, question.otherAnswers);
    void gradeLearn(grade !== 'wrong', 'typed', typedAnswer.trim(), grade === 'typo');
  }


  function restart() {
    sessionSaved.current = false;
    lastGraded.current = '';
    setRound((value) => value + 1);
    startedAt.current = Date.now();
    setQueue(shuffle ? seededShuffle(targetedCards.map((card) => card.id), `${Date.now()}`) : initialOrder());
    setPosition(0);
    setFlipped(false);
    setFeedback(null);
    setTypedAnswer('');
    setCorrectCount(0);
    setWeakIds([]);
  }

  if (isComplete) {
    const percentage = Math.round((correctCount / Math.max(1, correctCount + weakIds.length)) * 100);
    const missed = new Set(weakIds).size;
    return (
      <div className="focus-page">
        <section className="completion">
          <div className="completion__icon"><Check size={34} /></div>
          <p className="eyebrow">{isLearn ? 'Learn' : 'Flashcards'} finished</p>
          <h1 className="completion__score">{percentage}%<small>{correctCount} of {correctCount + weakIds.length} answers correct</small></h1>
          <p>{!missed ? 'You got every card right.' : isLearn
            ? `You missed ${missed} ${missed === 1 ? 'card' : 'cards'} at first and got ${missed === 1 ? 'it' : 'them'} right later.`
            : `${missed} ${missed === 1 ? 'card is' : 'cards are'} still unsure. Find ${missed === 1 ? 'it' : 'them'} in Review in a few minutes.`}</p>
          <div className="button-row button-row--center">
            <button className="button button--secondary" onClick={restart}><RotateCcw size={18} /> Again</button>
            <button className="button button--accent" onClick={() => navigate(`/sets/${setId}`)}>Back to set <ArrowRight size={18} /></button>
          </div>
        </section>
      </div>
    );
  }

  if (!currentCard) return null;
  const cardSide = getCardSide(currentCard, reverse);
  const answered = feedback ? progress[feedback.cardId] : undefined;

  return (
    <div className="focus-page">
      <SessionHeader mode={isLearn ? 'Learn' : 'Flashcards'} title={studySet.title} exit={`/sets/${setId}`} exitLabel="Exit session">
        <div className="session-tools">
          <button className={`icon-button icon-button--bordered${shuffle ? ' is-active' : ''}`} disabled={Boolean(feedback)} onClick={toggleShuffle} aria-pressed={shuffle} aria-label="Shuffle cards" title="Shuffle cards"><Shuffle size={18} /></button>
          <button className={`icon-button icon-button--bordered${reverse ? ' is-active' : ''}`} disabled={Boolean(feedback)} onClick={() => { setReverse((value) => !value); setTypedAnswer(''); }} aria-pressed={reverse} aria-label="Swap term and definition" title="Swap term and definition"><ArrowLeftRight size={18} /></button>
        </div>
      </SessionHeader>
      <SessionProgress position={position} total={queue.length} />

      {isLearn && question ? (
        <QuestionStage
          question={question}
          label={question.kind === 'typed' ? (reverse ? 'Type the definition' : 'Type the term') : 'Choose the answer'}
          feedback={feedback}
          typedAnswer={typedAnswer}
          typedInput={typedInput}
          correctNote={answered && answered !== feedback?.before ? `Next review in ${timeUntilReview(answered, answered.lastSeen ?? 0)}.` : ''}
          wrongNote="This card comes back later in the session."
          continueLabel="Continue"
          onTypedChange={setTypedAnswer}
          onChoose={(option) => void gradeLearn(option === question.answer, 'choice', option)}
          onSubmitTyped={submitTyped}
          onOverride={() => void overrideLearn()}
          onContinue={nextLearn}
        />
      ) : (
        <section className="study-stage">
          {/* Keyed per turn: reusing the element would show the next answer while it flips back. */}
          <button
            key={`${round}:${position}:${currentCard.id}`}
            className={`flip-card${flipped ? ' is-flipped' : ''}`}
            onClick={() => setFlipped((value) => !value)}
            onTouchStart={(event) => setTouchStart(event.touches[0].clientX)}
            onTouchEnd={(event) => {
              if (touchStart === null) return;
              const movement = event.changedTouches[0].clientX - touchStart;
              if (Math.abs(movement) > 70) advanceFlashcard(movement > 0);
              setTouchStart(null);
            }}
          >
            <span className="flip-card__face flip-card__front" aria-hidden={flipped}>
              <span className="flip-card__label">{reverse ? 'Definition' : 'Term'}</span>
              <span className="flip-card__text"><strong className={textSize(cardSide.prompt)}>{cardSide.prompt}</strong></span>
            </span>
            <span className="flip-card__face flip-card__back" aria-hidden={!flipped}>
              <span className="flip-card__label">{reverse ? 'Term' : 'Definition'}</span>
              <span className="flip-card__text"><strong className={textSize(cardSide.answer)}>{cardSide.answer}</strong></span>
            </span>
          </button>
          <div className="recall-controls">
            {flipped ? (
              <>
                <button className="recall-button recall-button--again" onClick={() => advanceFlashcard(false)}><ArrowLeft size={19} /><span>Still learning<small>Comes back sooner</small></span></button>
                <button className="recall-button recall-button--know" onClick={() => advanceFlashcard(true)}><span>Know it<small>Waits longer</small></span><ArrowRight size={19} /></button>
              </>
            ) : (
              <button className="button button--accent" onClick={() => setFlipped(true)}>Show answer</button>
            )}
          </div>
          <p className="keyboard-hint"><kbd>Space</kbd> flips the card, <kbd>←</kbd> still learning, <kbd>→</kbd> know it</p>
        </section>
      )}
    </div>
  );
}
