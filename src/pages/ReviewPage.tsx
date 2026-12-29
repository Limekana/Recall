import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { QuestionStage } from '../components/QuestionStage';
import { SessionHeader, SessionProgress } from '../components/SessionHeader';
import { cardsInActiveSets, EMPTY_PROGRESS, getDueCards } from '../engine/learningEngine';
import { buildLearnQuestion } from '../engine/questions';
import { gradeAnswer } from '../lib/utils';
import { reviewMinutes, timeUntilReview } from '../lib/reviewTime';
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

  function submitTyped(event: React.FormEvent) {
    event.preventDefault();
    if (!question || !typedAnswer.trim()) return;
    const result = gradeAnswer(typedAnswer, question.answer, question.otherAnswers);
    void grade(result !== 'wrong', typedAnswer.trim(), result === 'typo');
  }

  function next() {
    setPosition((value) => value + 1);
    setTypedAnswer('');
    setFeedback(null);
  }

  if (complete) {
    const missed = [...new Set(weakIds)].map((id) => progress[id]).filter((state) => state !== undefined);
    const nextMissed = missed.length ? missed.reduce((first, state) => (state.nextReview < first.nextReview ? state : first)) : null;
    const summary = `${correctCount} of ${queue?.length} correct.`;
    return (
      <div className="focus-page">
        <section className="completion">
          <div className="completion__icon"><Check size={34} /></div>
          <p className="eyebrow">Review finished</p>
          {dueCards.length ? (
            <>
              <h1>{dueCards.length} {dueCards.length === 1 ? 'card is' : 'cards are'} due again.</h1>
              <p>{summary} You can go straight on or come back later.</p>
            </>
          ) : nextMissed ? (
            <>
              <h1>{missed.length} {missed.length === 1 ? 'card comes' : 'cards come'} back soon.</h1>
              <p>{summary} The {missed.length === 1 ? 'one you missed is' : 'first one you missed is'} due in {timeUntilReview(nextMissed, Math.max(now, nextMissed.lastSeen ?? 0))}.</p>
            </>
          ) : (
            <>
              <h1>Nothing due right now.</h1>
              <p>{summary} Each card has its next review scheduled.</p>
            </>
          )}
          <div className="button-row button-row--center">
            <Link to="/" className={`button button--${dueCards.length ? 'secondary' : 'accent'}`}>Back to Today</Link>
            {dueCards.length > 0 && <button className="button button--accent" onClick={start}>Review {dueCards.length} {dueCards.length === 1 ? 'card' : 'cards'} <ArrowRight size={18} /></button>}
          </div>
        </section>
      </div>
    );
  }

  if (queue && current && question) {
    const answered = feedback ? progress[feedback.cardId] : undefined;
    const nextIn = answered && answered !== feedback?.before ? timeUntilReview(answered, answered.lastSeen ?? 0) : null;
    return (
      <div className="focus-page">
        <SessionHeader mode="Review" title={currentSet?.title ?? 'Mixed sets'} exit={() => setQueue(null)} exitLabel="Exit review" />
        <SessionProgress position={position} total={queue.length} />
        <QuestionStage
          question={question}
          label={question.kind === 'typed' ? 'Type the term' : 'Choose the answer'}
          feedback={feedback}
          typedAnswer={typedAnswer}
          typedInput={typedInput}
          correctNote={nextIn ? `Next review in ${nextIn}.` : ''}
          wrongNote={nextIn ? `This card is due again in ${nextIn}.` : ''}
          continueLabel="Next"
          onTypedChange={setTypedAnswer}
          onChoose={(option) => void grade(option === question.answer, option)}
          onSubmitTyped={submitTyped}
          onOverride={() => void override()}
          onContinue={next}
        />
      </div>
    );
  }

  const dueSets = new Set(dueCards.map((card) => card.setId)).size;
  return (
    <div className="page">
      <PageHeader title="Review" description="Cards you’ve studied come back here when it’s time to see them again." />
      {dueCards.length ? (
        <section className="due-card">
          <div>
            <h2>{dueCards.length} {dueCards.length === 1 ? 'card' : 'cards'} due</h2>
            <p>From {dueSets} {dueSets === 1 ? 'set' : 'sets'}. About {reviewMinutes(dueCards.length)}.</p>
          </div>
          <button className="button button--accent" onClick={start}>Start review <ArrowRight size={18} /></button>
        </section>
      ) : (
        <section className="empty-state">
          <CheckCircle2 size={28} />
          <h2>Nothing due</h2>
          <p>Study a set and its cards will come back here over the next days.</p>
          <Link to="/library" className="button button--secondary">Open library</Link>
        </section>
      )}
      <section className="section">
        <h2>How reviews are timed</h2>
        <ol className="steps">
          <li><h3>Right answers wait longer</h3><p>The gap starts at one day and grows to a month or more.</p></li>
          <li><h3>Wrong answers return fast</h3><p>A missed card is due again after 5 to 15 minutes.</p></li>
          <li><h3>Typing counts for more</h3><p>A typed answer raises a card’s score more than picking one.</p></li>
        </ol>
      </section>
    </div>
  );
}
