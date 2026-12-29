import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, ThumbsUp } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { SessionHeader } from '../components/SessionHeader';
import { SwitchRow } from '../components/SwitchRow';
import { textSize } from '../components/textSize';
import { buildTest } from '../engine/questions';
import { isAnswerCorrect } from '../lib/utils';
import { SpeakButton } from '../components/SpeakButton';
import { StarredOption } from '../components/StudyMenu';
import { useBackHandler } from '../lib/backStack';
import { useStudyCards } from '../lib/useStudyCards';
import { useRecallStore } from '../store/useRecallStore';
import type { CardProgress, QuestionKind, StudySession, TestQuestion } from '../types';

type TestKind = Exclude<QuestionKind, 'self'>;

const kindLabels: Record<TestKind, string> = {
  choice: 'Multiple choice',
  typed: 'Written',
  'true-false': 'True or false'
};

function answerIsCorrect(question: TestQuestion, answer: string | boolean | undefined): boolean {
  if (question.kind === 'true-false') return answer === question.expectedBoolean;
  if (typeof answer !== 'string') return false;
  return question.kind === 'typed' ? isAnswerCorrect(answer, question.answer, question.rules) : answer === question.answer;
}

function shownAnswer(answer: string | boolean | undefined): string {
  if (typeof answer === 'boolean') return answer ? 'True' : 'False';
  return answer?.trim() || 'No answer';
}

export function TestPage() {
  const { setId = '' } = useParams();
  const navigate = useNavigate();
  const { studySet, allCards, cards, starredCount, starredOnly, setStarredOnly } = useStudyCards(setId);
  const answerCard = useRecallStore((state) => state.answerCard);
  const recordSession = useRecallStore((state) => state.recordSession);
  const reviseAnswer = useRecallStore((state) => state.reviseAnswer);
  const updateSession = useRecallStore((state) => state.updateSession);
  const [wantedAmount, setAmount] = useState(10);
  const amount = Math.min(wantedAmount, cards.length);
  const [kinds, setKinds] = useState<TestKind[]>(['choice', 'typed', 'true-false']);
  const [reverse, setReverse] = useState(false);
  const [questions, setQuestions] = useState<TestQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [overridden, setOverridden] = useState<string[]>([]);
  const startedAt = useRef(Date.now());
  const progressBefore = useRef(new Map<string, CardProgress | undefined>());
  const savedSession = useRef<StudySession | null>(null);

  const result = useMemo(() => {
    if (!questions || !submitted) return null;
    const isCounted = (question: TestQuestion) => overridden.includes(question.id) || answerIsCorrect(question, answers[question.id]);
    const correct = questions.filter(isCounted);
    const weak = questions.filter((question) => !isCounted(question));
    return { correct, weak, percentage: Math.round((correct.length / questions.length) * 100) };
  }, [answers, overridden, questions, submitted]);

  const inProgress = Boolean(questions && !submitted);
  useBackHandler(inProgress, () => {
    const started = Object.values(answers).some((answer) => answer !== '');
    if (!started || window.confirm('Leave this test? Your answers will be lost.')) navigate(`/sets/${setId}`, { replace: true });
  });

  if (!studySet) return <Navigate to="/library" replace />;
  if (!cards.length) return <Navigate to={`/sets/${setId}`} replace />;

  function toggleKind(kind: TestKind) {
    setKinds((items) => items.includes(kind) ? (items.length === 1 ? items : items.filter((item) => item !== kind)) : [...items, kind]);
  }

  function startTest() {
    startedAt.current = Date.now();
    setQuestions(buildTest(cards, amount, kinds, reverse, undefined, studySet, allCards));
    setAnswers({});
    setOverridden([]);
    setSubmitted(false);
    window.scrollTo(0, 0);
  }

  async function overrideQuestion(question: TestQuestion) {
    if (overridden.includes(question.id)) return;
    setOverridden((items) => [...items, question.id]);
    await reviseAnswer(question.cardId, progressBefore.current.get(question.cardId), { correct: true, kind: question.kind, answeredAt: Date.now() });
    const session = savedSession.current;
    if (session) {
      const updated = { ...session, score: session.score + 1, weakCardIds: session.weakCardIds.filter((id) => id !== question.cardId) };
      savedSession.current = updated;
      await updateSession(updated);
    }
  }

  async function submitTest() {
    if (!questions || submitting) return;
    setSubmitting(true);
    const weakIds: string[] = [];
    let correct = 0;
    progressBefore.current = new Map();
    for (const question of questions) {
      progressBefore.current.set(question.cardId, useRecallStore.getState().progress[question.cardId]);
      const isCorrect = answerIsCorrect(question, answers[question.id]);
      if (isCorrect) correct += 1;
      else weakIds.push(question.cardId);
      await answerCard(question.cardId, { correct: isCorrect, kind: question.kind, answeredAt: Date.now() });
    }
    savedSession.current = await recordSession({
      setId,
      mode: 'test',
      startedAt: startedAt.current,
      finishedAt: Date.now(),
      score: correct,
      total: questions.length,
      weakCardIds: weakIds
    });
    setSubmitted(true);
    setSubmitting(false);
    window.scrollTo(0, 0);
  }

  if (!questions) {
    return (
      <div className="page test-setup-page">
        <Link to={`/sets/${setId}`} className="back-link"><ArrowLeft size={18} /> <span>{studySet.title}</span></Link>
        <PageHeader title="Test" description="Answer every question, then see your score. You can study the ones you missed right after." />
        <section className="test-settings">
          <div className="setting-group">
            <label className="setting-group__heading" htmlFor="question-count"><strong>Questions</strong><span>{amount} of {cards.length}</span></label>
            <input id="question-count" type="range" min={1} max={cards.length} value={amount} onChange={(event) => setAmount(Number(event.target.value))} />
          </div>
          <div className="setting-group" role="group" aria-labelledby="question-types">
            <div className="setting-group__heading"><strong id="question-types">Question types</strong><span>Pick at least one</span></div>
            <div className="toggle-grid">
              {(Object.keys(kindLabels) as TestKind[]).map((kind) => (
                <button key={kind} className="select-tile" aria-pressed={kinds.includes(kind)} onClick={() => toggleKind(kind)}>
                  <span aria-hidden="true">{kinds.includes(kind) && <Check size={15} strokeWidth={3} />}</span>{kindLabels[kind]}
                </button>
              ))}
            </div>
          </div>
          <div className="setting-group"><StarredOption count={starredCount} value={starredOnly} onChange={setStarredOnly} /></div>
          <div className="setting-group">
            <SwitchRow label="Swap term and definition" description="Written questions then ask for the definition instead of the term." checked={reverse} onChange={setReverse} />
          </div>
          <div className="test-settings__start">
            <button className="button button--accent button--full" onClick={startTest}>Start test <ArrowRight size={18} /></button>
          </div>
        </section>
      </div>
    );
  }

  if (result) {
    const weakIds = [...new Set(result.weak.map((question) => question.cardId))];
    return (
      <div className="page test-result-page">
        <section className="completion">
          <p className="eyebrow">Test finished</p>
          <h1 className="completion__score">{result.percentage}%<small>{result.correct.length} of {questions.length} correct</small></h1>
          <div className="button-row button-row--center">
            <button className="button button--secondary" onClick={() => setQuestions(null)}><RotateCcw size={18} /> New test</button>
            {weakIds.length > 0 ? (
              <Link className="button button--accent" to={`/study/${setId}/learn?cards=${weakIds.join(',')}`}>Study missed <ArrowRight size={18} /></Link>
            ) : (
              <Link className="button button--accent" to={`/sets/${setId}`}>Back to set <ArrowRight size={18} /></Link>
            )}
          </div>
        </section>
        {result.weak.length > 0 && (
          <section className="section">
            <div className="section-heading"><h2>Missed <span>{result.weak.length}</span></h2></div>
            {result.weak.map((question) => (
              <div className="result-row" key={question.id}>
                <div>
                  <strong>{question.prompt}</strong>
                  <dl>
                    <dt>You</dt><dd className="is-wrong">{shownAnswer(answers[question.id])}</dd>
                    <dt>Answer</dt><dd className="is-right">{question.answer}</dd>
                  </dl>
                </div>
                <div className="result-row__actions">
                  <SpeakButton text={question.answer} lang={question.promptSide === 'term' ? studySet.definitionLang : studySet.termLang} />
                  {question.kind === 'typed' && typeof answers[question.id] === 'string' && String(answers[question.id]).trim() && (
                    <button className="button button--secondary button--compact" onClick={() => void overrideQuestion(question)}><ThumbsUp size={17} /> I was right</button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    );
  }

  const answeredCount = questions.filter((question) => answers[question.id] !== undefined && answers[question.id] !== '').length;

  return (
    <div className="page test-taking-page">
      <SessionHeader mode="Test" title={studySet.title} exit={`/sets/${setId}`} exitLabel="Exit test" />
      <div className="test-question-list">
        {questions.map((question, index) => (
          <section key={question.id} className="test-question" aria-labelledby={`${question.id}-prompt`}>
            <p className="test-question__number"><b>{index + 1}</b> {kindLabels[question.kind as TestKind]}</p>
            <h2 id={`${question.id}-prompt`} className={textSize(question.prompt)}>{question.prompt}</h2>
            {question.kind === 'choice' && (
              <div className="test-options" role="radiogroup" aria-labelledby={`${question.id}-prompt`}>
                {question.options?.map((option) => (
                  <label key={option} className={answers[question.id] === option ? 'is-selected' : ''}>
                    <input type="radio" name={question.id} value={option} checked={answers[question.id] === option} onChange={() => setAnswers((items) => ({ ...items, [question.id]: option }))} />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            )}
            {question.kind === 'typed' && <input className="text-input" aria-labelledby={`${question.id}-prompt`} value={(answers[question.id] as string) ?? ''} onChange={(event) => setAnswers((items) => ({ ...items, [question.id]: event.target.value }))} placeholder={`Type the ${question.promptSide === 'term' ? 'definition' : 'term'}`} autoComplete="off" autoCapitalize="off" spellCheck={false} />}
            {question.kind === 'true-false' && (
              <div className="true-false-block">
                <p>{question.shownStatement}</p>
                <div>{[true, false].map((value) => <button key={String(value)} aria-pressed={answers[question.id] === value} onClick={() => setAnswers((items) => ({ ...items, [question.id]: value }))}>{value ? 'True' : 'False'}</button>)}</div>
              </div>
            )}
          </section>
        ))}
      </div>
      <div className="test-submit-bar">
        <span>{answeredCount} of {questions.length} answered</span>
        <button className="button button--accent" onClick={() => void submitTest()} disabled={submitting}>{submitting ? 'Scoring…' : 'Submit'} <ArrowRight size={18} /></button>
      </div>
    </div>
  );
}
