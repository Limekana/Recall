import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  RotateCcw,
  Shuffle,
  Sparkles,
  ThumbsUp,
  X
} from 'lucide-react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { EMPTY_PROGRESS, orderForLearning } from '../engine/learningEngine';
import { buildLearnQuestion } from '../engine/questions';
import { getCardSide, gradeAnswer, seededShuffle } from '../lib/utils';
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
    return (
      <div className="focus-page completion-screen">
        <div className="completion-orbit"><CheckCircle2 /></div>
        <p className="eyebrow">Session complete</p>
        <h1>{percentage >= 80 ? 'That memory is taking hold.' : 'A useful first pass.'}</h1>
        <p>You answered {correctCount} correctly. {weakIds.length ? `${new Set(weakIds).size} cards need another look.` : 'Nothing slipped through.'}</p>
        <div className="completion-score"><strong>{percentage}%</strong><span>accuracy</span></div>
        <div className="button-row button-row--center">
          <button className="button button--secondary" onClick={restart}><RotateCcw size={18} /> Again</button>
          <button className="button button--primary" onClick={() => navigate(`/sets/${setId}`)}>Back to set <ArrowRight size={18} /></button>
        </div>
      </div>
    );
  }

  if (!currentCard) return null;
  const cardSide = getCardSide(currentCard, reverse);
  const progressPercent = Math.min(100, Math.round((position / Math.max(1, queue.length)) * 100));

  return (
    <div className="focus-page study-session">
      <header className="session-header">
        <Link to={`/sets/${setId}`} className="icon-button icon-button--bordered" aria-label="Exit session"><X /></Link>
        <div className="session-header__title"><span>{isLearn ? 'Learn' : 'Flashcards'}</span><strong>{studySet.title}</strong></div>
        <div className="session-tools">
          <button className={`icon-button icon-button--bordered${shuffle ? ' is-active' : ''}`} disabled={Boolean(feedback)} onClick={toggleShuffle} aria-label="Shuffle cards"><Shuffle size={18} /></button>
          <button className={`direction-toggle${reverse ? ' is-active' : ''}`} disabled={Boolean(feedback)} onClick={() => { setReverse((value) => !value); setTypedAnswer(''); }} aria-label="Reverse term and definition">A ↔ B</button>
        </div>
      </header>
      <div className="session-progress"><span style={{ width: `${progressPercent}%` }} /></div>
      <p className="session-counter">{position + 1} / {queue.length}</p>

      {isLearn && question ? (
        <section className="learn-stage">
          <div className="learn-prompt">
            <p className="eyebrow">{question.kind === 'typed' ? (reverse ? 'Type the definition' : 'Type the term') : 'Choose the answer'}</p>
            <h1>{question.prompt}</h1>
          </div>

          {question.kind === 'choice' ? (
            <div className="answer-grid">
              {question.options?.map((option, index) => {
                const isAnswer = option === question.answer;
                const state = !feedback ? '' : isAnswer ? ' is-correct' : option === feedback.given ? ' is-wrong' : '';
                return (
                  <button key={option} className={`answer-option${state}`} disabled={Boolean(feedback)} onClick={() => void gradeLearn(isAnswer, 'choice', option)}>
                    <span>{String.fromCharCode(65 + index)}</span>{option}
                  </button>
                );
              })}
            </div>
          ) : (
            <form className="typed-answer" onSubmit={submitTyped}>
              <input ref={typedInput} value={typedAnswer} onChange={(event) => setTypedAnswer(event.target.value)} placeholder="Type what you remember…" disabled={Boolean(feedback)} autoComplete="off" />
              {!feedback && <button className="button button--primary" disabled={!typedAnswer.trim()}>Check answer</button>}
            </form>
          )}

          {feedback && (
            <div className={`answer-feedback${feedback.correct ? ' is-correct' : ' is-wrong'}`}>
              <div>{feedback.correct ? <Check size={22} /> : <X size={22} />}</div>
              <div>
                <strong>{feedback.overridden ? 'Counted as correct' : feedback.typo ? 'Correct — small typo' : feedback.correct ? 'Correct' : 'Not quite'}</strong>
                {feedback.typo && <span>You wrote: {feedback.given} · Spelling: {feedback.answer}</span>}
                {feedback.correct && !feedback.overridden && !feedback.typo && <span>That answer will return at a longer interval.</span>}
                {feedback.kind === 'typed' && !feedback.correct && <span>You wrote: {feedback.given}</span>}
                {(!feedback.correct || feedback.overridden) && <span>The answer is: {feedback.answer}</span>}
              </div>
              <div className="answer-feedback__actions">
                {!feedback.correct && feedback.kind === 'typed' && (
                  <button className="button button--secondary" onClick={() => void overrideLearn()}><ThumbsUp size={16} /> I was right</button>
                )}
                <button className="button button--primary" onClick={nextLearn}>Continue <ArrowRight size={17} /></button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="flashcard-stage">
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
            <span className="flip-card__face flip-card__front"><small>{reverse ? 'Definition' : 'Term'}</small><strong>{cardSide.prompt}</strong><em><Eye size={16} /> Tap to reveal</em></span>
            <span className="flip-card__face flip-card__back"><small>{reverse ? 'Term' : 'Definition'}</small><strong>{cardSide.answer}</strong><em>Tap to see the prompt</em></span>
          </button>
          <div className={`recall-controls${flipped ? ' is-visible' : ''}`} aria-hidden={!flipped}>
            <button className="recall-button recall-button--again" disabled={!flipped} onClick={() => advanceFlashcard(false)}><ArrowLeft size={19} /><span><small>Still learning</small>Show sooner</span></button>
            <button className="recall-button recall-button--know" disabled={!flipped} onClick={() => advanceFlashcard(true)}><span><small>Know it</small>Longer interval</span><ArrowRight size={19} /></button>
          </div>
          <p className="keyboard-hint"><Sparkles size={15} /> Space to flip · arrows to grade</p>
        </section>
      )}
    </div>
  );
}
