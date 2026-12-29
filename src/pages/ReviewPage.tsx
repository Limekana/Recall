import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Clock3, RefreshCw, ThumbsUp, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cardsInActiveSets, EMPTY_PROGRESS, getDueCards } from '../engine/learningEngine';
import { buildLearnQuestion } from '../engine/questions';
import { gradeAnswer } from '../lib/utils';
import { useNow } from '../lib/useNow';
import { useRecallStore } from '../store/useRecallStore';
import type { CardProgress, QuestionKind, TestQuestion } from '../types';

interface ReviewFeedback {
  correct: boolean;
  answer: string;
  given?: string;
  kind: QuestionKind;
  cardId: string;
  before: CardProgress | undefined;
  overridden?: boolean;
  typo?: boolean;
}

export function ReviewPage() {
  const storedCards = useRecallStore((state) => state.cards);
  const sets = useRecallStore((state) => state.sets);
  const progress = useRecallStore((state) => state.progress);
  const answerCard = useRecallStore((state) => state.answerCard);
  const reviseAnswer = useRecallStore((state) => state.reviseAnswer);
  const recordSession = useRecallStore((state) => state.recordSession);
  const now = useNow();
  const dueCards = useMemo(() => getDueCards(cardsInActiveSets(storedCards, sets), progress, Math.max(now, Date.now())), [now, progress, sets, storedCards]);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [position, setPosition] = useState(0);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [feedback, setFeedback] = useState<ReviewFeedback | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [weakIds, setWeakIds] = useState<string[]>([]);
  const startedAt = useRef(Date.now());
  const saved = useRef(false);
  const typedInput = useRef<HTMLInputElement>(null);
  // Sync can delete cards mid-session; drop them instead of falling out of the review.
  const missing = new Set(queue?.filter((id) => !storedCards.some((card) => card.id === id)));
  if (queue && missing.size) {
    setQueue(queue.filter((id) => !missing.has(id)));
    setPosition(position - queue.slice(0, position).filter((id) => missing.has(id)).length);
    if (missing.has(queue[position])) {
      setFeedback(null);
      setTypedAnswer('');
    }
  }
  const current = storedCards.find((card) => card.id === queue?.[position]);
  const currentSet = sets.find((item) => item.id === current?.setId);
  const setCards = current ? storedCards.filter((card) => card.setId === current.setId) : [];
  // Freeze per turn so grading (which updates progress) can't re-roll the question format.
  const questionKey = current ? `${position}:${current.id}` : '';
  const [frozenQuestion, setFrozenQuestion] = useState<{ key: string; question: TestQuestion | null }>({ key: '', question: null });
  if (frozenQuestion.key !== questionKey) {
    setFrozenQuestion({
      key: questionKey,
      question: current ? buildLearnQuestion(current, setCards, progress[current.id] ?? EMPTY_PROGRESS(current.id), false) : null
    });
  }
  const question = frozenQuestion.key === questionKey ? frozenQuestion.question : null;
  const complete = queue !== null && position >= queue.length;

  useEffect(() => {
    if (question?.kind === 'typed' && !feedback) typedInput.current?.focus();
  }, [feedback, question]);

  useEffect(() => {
    if (!complete || saved.current || !queue?.length) return;
    saved.current = true;
    void recordSession({
      setId: 'mixed-review',
      mode: 'review',
      startedAt: startedAt.current,
      finishedAt: Date.now(),
      score: correctCount,
      total: queue.length,
      weakCardIds: [...new Set(weakIds)]
    });
  }, [complete, correctCount, queue, recordSession, weakIds]);

  useEffect(() => {
    if (!feedback) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLButtonElement | null;
      if (event.key !== 'Enter' || (target?.tagName === 'BUTTON' && !target.disabled)) return;
      event.preventDefault();
      setPosition((value) => value + 1);
      setTypedAnswer('');
      setFeedback(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feedback]);

  function start() {
    setQueue(dueCards.map((card) => card.id));
    setPosition(0);
    setTypedAnswer('');
    setFeedback(null);
    setCorrectCount(0);
    setWeakIds([]);
    startedAt.current = Date.now();
    saved.current = false;
  }

  async function grade(correct: boolean, given?: string, typo = false) {
    if (!current || !question || feedback) return;
    const before = progress[current.id];
    setFeedback({ correct, answer: question.answer, given, kind: question.kind, cardId: current.id, before, typo });
    if (correct) setCorrectCount((value) => value + 1);
    else setWeakIds((items) => [...items, current.id]);
    await answerCard(current.id, { correct, kind: question.kind, answeredAt: Date.now() });
  }

  async function override() {
    if (!feedback || feedback.correct) return;
    const { cardId, before, kind } = feedback;
    setFeedback({ ...feedback, correct: true, overridden: true });
    setCorrectCount((value) => value + 1);
    setWeakIds((items) => items.filter((id) => id !== cardId));
    await reviseAnswer(cardId, before, { correct: true, kind, answeredAt: Date.now() });
  }

  function next() {
    setPosition((value) => value + 1);
    setTypedAnswer('');
    setFeedback(null);
  }

  if (complete) {
    return (
      <div className="page review-page">
        <div className="review-complete">
          <CheckCircle2 size={34} />
          <p className="eyebrow">Review complete</p>
          <h1>Nothing due right now.</h1>
          <p>{correctCount} of {queue?.length} answered correctly. Recall has scheduled the next intervals.</p>
          <Link to="/" className="button button--primary">Back to today <ArrowRight size={18} /></Link>
        </div>
      </div>
    );
  }

  if (queue && current && question) {
    return (
      <div className="focus-page review-session">
        <header className="session-header">
          <button className="icon-button icon-button--bordered" onClick={() => setQueue(null)} aria-label="Exit review"><X /></button>
          <div className="session-header__title"><span>Due review</span><strong>{currentSet?.title ?? 'Mixed set'}</strong></div>
          <span className="session-count">{position + 1} / {queue.length}</span>
        </header>
        <div className="session-progress"><span style={{ width: `${Math.round((position / queue.length) * 100)}%` }} /></div>
        <section className="learn-stage review-question">
          <div className="learn-prompt"><p className="eyebrow">{question.kind === 'typed' ? 'Recall the term' : 'Recognize it'}</p><h1>{question.prompt}</h1></div>
          {question.kind === 'choice' ? (
            <div className="answer-grid">
              {question.options?.map((option, index) => (
                <button key={option} className={`answer-option${!feedback ? '' : option === question.answer ? ' is-correct' : option === feedback.given ? ' is-wrong' : ''}`} disabled={Boolean(feedback)} onClick={() => void grade(option === question.answer, option)}>
                  <span>{String.fromCharCode(65 + index)}</span>{option}
                </button>
              ))}
            </div>
          ) : (
            <form className="typed-answer" onSubmit={(event) => { event.preventDefault(); if (!typedAnswer.trim()) return; const result = gradeAnswer(typedAnswer, question.answer, question.otherAnswers); void grade(result !== 'wrong', typedAnswer.trim(), result === 'typo'); }}>
              <input ref={typedInput} value={typedAnswer} onChange={(event) => setTypedAnswer(event.target.value)} placeholder="Type your answer…" disabled={Boolean(feedback)} autoComplete="off" />
              {!feedback && <button className="button button--primary" disabled={!typedAnswer.trim()}>Check answer</button>}
            </form>
          )}
          {feedback && (
            <div className={`answer-feedback${feedback.correct ? ' is-correct' : ' is-wrong'}`}>
              <div>{feedback.correct ? <Check size={22} /> : <X size={22} />}</div>
              <div>
                <strong>{feedback.overridden ? 'Counted as correct' : feedback.typo ? 'Held strong — small typo' : feedback.correct ? 'Held strong' : 'Memory refreshed'}</strong>
                {feedback.typo && <span>You wrote: {feedback.given} · Spelling: {feedback.answer}</span>}
                {feedback.kind === 'typed' && !feedback.correct && <span>You wrote: {feedback.given}</span>}
                <span>{feedback.correct && !feedback.overridden ? 'The next interval is longer.' : `Answer: ${feedback.answer}`}</span>
              </div>
              <div className="answer-feedback__actions">
                {!feedback.correct && feedback.kind === 'typed' && (
                  <button className="button button--secondary" onClick={() => void override()}><ThumbsUp size={16} /> I was right</button>
                )}
                <button className="button button--primary" onClick={next}>Next <ArrowRight size={17} /></button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="page review-page">
      <header className="review-hero">
        <div className="review-hero__icon"><RefreshCw /></div>
        <div><p className="eyebrow">Long-term retention</p><h1>Review what’s ready.</h1><p>Cards appear here only when their scheduled interval has passed.</p></div>
      </header>
      {dueCards.length ? (
        <section className="due-card">
          <div><Clock3 size={23} /><span><strong>{dueCards.length}</strong> {dueCards.length === 1 ? 'card' : 'cards'} due now</span></div>
          <p>About {Math.max(1, Math.ceil(dueCards.length * 0.35))} minutes · mixed from {new Set(dueCards.map((card) => card.setId)).size} sets</p>
          <button className="button button--accent" onClick={start}>Start review <ArrowRight size={18} /></button>
        </section>
      ) : (
        <section className="empty-state review-empty">
          <CheckCircle2 size={32} />
          <h2>You’re caught up.</h2>
          <p>Learned cards will appear here when they’re ready for another pass.</p>
          <Link to="/library" className="button button--secondary">Browse your sets</Link>
        </section>
      )}
      <section className="review-explainer">
        <p className="eyebrow">How it works</p>
        <div><strong>01</strong><h3>Answer honestly</h3><p>Typed recall earns more mastery than recognition.</p></div>
        <div><strong>02</strong><h3>Intervals adapt</h3><p>Correct cards wait longer. Missed cards return sooner.</p></div>
        <div><strong>03</strong><h3>Nothing is hidden</h3><p>Your mastery and next review are always explainable.</p></div>
      </section>
    </div>
  );
}
