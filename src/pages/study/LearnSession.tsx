import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Shuffle } from 'lucide-react';
import { QuestionCard } from '../../components/QuestionCard';
import { SessionHeader, SessionProgress } from '../../components/SessionHeader';
import { StudyMenu } from '../../components/StudyMenu';
import {
  advanceLearn, answerLearn, createLearnState, currentLearnCard, isLearnFinished, isRoundOver,
  learnProgress, reconcileLearn, shuffleLearn, startNextRound, type LearnState
} from '../../engine/learnSession';
import { buildQuestion, recallKind } from '../../engine/questions';
import { clearLearnState, loadLearnState, saveLearnState } from '../../lib/learnStorage';
import { useStudyCards } from '../../lib/useStudyCards';
import { useRecallStore } from '../../store/useRecallStore';
import type { CardProgress, StudySet, TestQuestion } from '../../types';
import { SessionComplete } from './SessionComplete';

interface AnsweredTurn {
  before: LearnState;
  progress: CardProgress | undefined;
  question: TestQuestion;
}

export function LearnSession({ studySet }: { studySet: StudySet }) {
  const setId = studySet.id;
  const { allCards, cards, starredCount, starredOnly, setStarredOnly, targeted } = useStudyCards(setId);
  const answerCard = useRecallStore((state) => state.answerCard);
  const reviseAnswer = useRecallStore((state) => state.reviseAnswer);
  const recordSession = useRecallStore((state) => state.recordSession);
  const canRecognize = allCards.length >= 3;
  const fresh = () => createLearnState(cards, useRecallStore.getState().progress, canRecognize);
  const [learn, setLearn] = useState<LearnState>(() => {
    const saved = targeted ? null : loadLearnState(setId, starredOnly);
    const resumed = saved && reconcileLearn(saved, cards, useRecallStore.getState().progress, canRecognize);
    return resumed && !isLearnFinished(resumed) ? resumed : fresh();
  });
  const [reverse, setReverse] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  // Set from answering until moving on; keeps the question on screen while the session has moved underneath.
  const [turn, setTurn] = useState<AnsweredTurn | null>(null);
  const saved = useRef(false);

  // Sync can add or delete cards mid-session.
  const live = reconcileLearn(learn, cards, useRecallStore.getState().progress, canRecognize);
  if (live !== learn && !turn) setLearn(live);

  const finished = !turn && isLearnFinished(learn);
  const roundOver = !turn && !finished && isRoundOver(learn);

  useEffect(() => {
    if (targeted) return;
    if (isLearnFinished(learn)) clearLearnState(setId, starredOnly);
    else if (learn.answered) saveLearnState(setId, starredOnly, turn ? advanceLearn(learn) : learn);
  }, [learn, setId, starredOnly, targeted, turn]);

  useEffect(() => {
    if (!finished || saved.current || !learn.answered) return;
    saved.current = true;
    void recordSession({
      setId, mode: 'learn', startedAt: learn.startedAt, finishedAt: Date.now(),
      score: learn.correct, total: learn.answered, weakCardIds: learn.weak
    });
  }, [finished, learn, recordSession, setId]);

  useEffect(() => {
    if (!roundOver) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.repeat || (event.target as HTMLElement | null)?.closest?.('a, button')) return;
      event.preventDefault();
      setLearn(startNextRound);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roundOver]);

  function startOver() {
    saved.current = false;
    setTurn(null);
    setShuffled(false);
    setLearn(fresh());
    if (!targeted) clearLearnState(setId, starredOnly);
  }

  const card = turn ? allCards.find((item) => item.id === turn.question.cardId) : allCards.find((item) => item.id === currentLearnCard(learn));
  const question = turn?.question ?? (card && buildQuestion({
    id: `${learn.startedAt}:${learn.round}:${learn.position}:${card.id}`,
    card,
    cards: allCards,
    kind: learn.stage[card.id] === 'recognize' ? 'choice' : recallKind(card, reverse),
    reverse,
    settings: studySet
  }));

  function onAnswer(correct: boolean) {
    if (!question) return;
    const recalled = question.kind !== 'choice';
    setTurn({ before: learn, progress: useRecallStore.getState().progress[question.cardId], question });
    setLearn(answerLearn(learn, correct, recalled));
    void answerCard(question.cardId, { correct, kind: question.kind, answeredAt: Date.now() });
  }

  function onOverride() {
    if (!turn) return;
    setLearn(answerLearn(turn.before, true, turn.question.kind !== 'choice'));
    void reviseAnswer(turn.question.cardId, turn.progress, { correct: true, kind: turn.question.kind, answeredAt: Date.now() });
  }

  function onNext() {
    setTurn(null);
    setLearn(advanceLearn);
  }

  if (finished) {
    return (
      <SessionComplete setId={setId} mode="Learn" correct={learn.correct} answered={learn.answered} onAgain={startOver}>
        {learn.weak.length ? `You recalled every card. ${learn.weak.length} of ${learn.order.length} took more than one try.` : 'You recalled every card on the first try.'}
      </SessionComplete>
    );
  }

  const doneCount = learn.order.filter((id) => learn.stage[id] === 'done').length;
  const position = Math.min(learn.position + 1, learn.queue.length);
  const answeredId = turn?.question.cardId;
  const note = !answeredId ? undefined
    : learn.stage[answeredId] === 'done' ? 'Done for this session.'
      : learn.missedThisRound.includes(answeredId) ? 'This card comes back later in the session.'
        : 'Next time you’ll recall it without options.';

  return (
    <div className="focus-page">
      <SessionHeader mode="Learn" title={studySet.title} exit={`/sets/${setId}`} exitLabel="Exit session">
        <div className="session-tools">
          <button className={`icon-button icon-button--bordered${shuffled ? ' is-active' : ''}`} disabled={Boolean(turn) || roundOver} onClick={() => { setShuffled(true); setLearn(shuffleLearn(learn, String(Date.now()))); }} aria-label="Shuffle cards" title="Shuffle cards"><Shuffle size={18} /></button>
          <button className={`icon-button icon-button--bordered${reverse ? ' is-active' : ''}`} disabled={Boolean(turn) || roundOver} onClick={() => setReverse((value) => !value)} aria-pressed={reverse} aria-label="Swap term and definition" title="Swap term and definition"><ArrowLeftRight size={18} /></button>
          <StudyMenu starred={{ count: starredCount, value: starredOnly, onChange: setStarredOnly }} showRetype onStartOver={startOver} />
        </div>
      </SessionHeader>
      <SessionProgress value={learnProgress(learn)} label={roundOver ? `Round ${learn.round} done` : `Round ${learn.round}, ${position} of ${learn.queue.length}`} />

      {roundOver ? (
        <section className="study-stage round-summary">
          <div>
            <h2>{doneCount} of {learn.order.length} cards recalled</h2>
            {learn.missedThisRound.length > 0 ? (
              <>
                <p>These come back first in the next round:</p>
                <ul>
                  {learn.missedThisRound.map((id) => allCards.find((item) => item.id === id)).map((item) => item && <li key={item.id}><strong>{item.term}</strong><span>{item.definition}</span></li>)}
                </ul>
              </>
            ) : <p>No misses this round.</p>}
          </div>
          <button className="button button--accent" onClick={() => setLearn(startNextRound)}>Next round <ArrowRight size={18} /></button>
        </section>
      ) : question && (
        <QuestionCard key={`${question.id}:${reverse}`} question={question} studySet={studySet} note={note} onAnswer={onAnswer} onOverride={onOverride} onNext={onNext} />
      )}
    </div>
  );
}
