import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ThumbsUp, X } from 'lucide-react';
import { gradeAnswer, normalizeAnswer } from '../lib/utils';
import { speak } from '../lib/speech';
import { useStudyOptions } from '../store/useStudyOptions';
import type { StudySet, TestQuestion } from '../types';
import { SpeakButton } from './SpeakButton';
import { textSize } from './textSize';

interface Result {
  correct: boolean;
  given?: string;
  typo?: boolean;
  overridden?: boolean;
  gaveUp?: boolean;
}

const sideName = (question: TestQuestion) => (question.promptSide === 'term' ? 'definition' : 'term');

/**
 * One Learn or Review question, from prompt to feedback. Mount it with a fresh `key` per question.
 * Keys: 1–4 pick an option, Space shows a self-graded answer, 1/2 or ←/→ grade it, Enter continues.
 */
export function QuestionCard({ question, studySet, note, onAnswer, onOverride, onNext }: {
  question: TestQuestion;
  studySet?: StudySet;
  /** Shown with the feedback: when this card comes back. */
  note?: string;
  onAnswer: (correct: boolean) => void;
  onOverride: () => void;
  onNext: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [typed, setTyped] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [retyped, setRetyped] = useState('');
  const [retypeMissed, setRetypeMissed] = useState(false);
  const typedInput = useRef<HTMLInputElement>(null);
  const revealButton = useRef<HTMLButtonElement>(null);
  const retypeInput = useRef<HTMLInputElement>(null);
  const retypeOn = useStudyOptions((state) => state.retype);
  const autoSpeak = useStudyOptions((state) => state.autoSpeak);
  const promptLang = question.promptSide === 'term' ? studySet?.termLang : studySet?.definitionLang;
  const answerLang = question.promptSide === 'term' ? studySet?.definitionLang : studySet?.termLang;
  const mustRetype = Boolean(result && !result.correct && question.kind === 'typed' && retypeOn);

  // Long questions scroll on a phone; each one has to start at its prompt.
  // Focusing also moves off the toolbar, where Space would press the last-used button again.
  useEffect(() => {
    window.scrollTo(0, 0);
    (typedInput.current ?? revealButton.current)?.focus();
  }, []);
  useEffect(() => { if (mustRetype) retypeInput.current?.focus(); }, [mustRetype]);
  useEffect(() => { if (autoSpeak) void speak(question.prompt, promptLang); }, [autoSpeak, promptLang, question.prompt]);

  function finish(next: Result) {
    if (result) return;
    setResult(next);
    onAnswer(next.correct);
  }

  function choose(option: string) {
    finish({ correct: option === question.answer, given: option });
  }

  function gradeSelf(knew: boolean) {
    if (!revealed || result) return;
    // The answer has already been shown, so there is no feedback step.
    setResult({ correct: knew });
    onAnswer(knew);
    onNext();
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const onControl = Boolean(target?.closest?.('a, button:not(:disabled)'));
      const inField = Boolean(target?.closest?.('input:not(:disabled), textarea, select'));
      if (inField) return;
      if (result) {
        if (event.key === 'Enter' && !onControl) {
          event.preventDefault();
          onNext();
        }
      } else if (question.kind === 'choice') {
        const option = question.options?.[Number(event.key) - 1];
        if (/^[1-9]$/.test(event.key) && option !== undefined) choose(option);
      } else if (question.kind === 'self') {
        if (!revealed && (event.key === ' ' || event.key === 'Enter') && !onControl) {
          event.preventDefault();
          setRevealed(true);
        } else if (event.key === '1' || event.key === 'ArrowLeft') gradeSelf(false);
        else if (event.key === '2' || event.key === 'ArrowRight') gradeSelf(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function submitTyped(event: React.FormEvent) {
    event.preventDefault();
    const given = typed.trim();
    if (!given) return;
    const grade = gradeAnswer(given, question.answer, question.rules);
    finish({ correct: grade !== 'wrong', given, typo: grade === 'typo' });
  }

  function submitRetype(event: React.FormEvent) {
    event.preventDefault();
    if (gradeAnswer(retyped, question.answer, question.rules) === 'correct') onNext();
    else setRetypeMissed(true);
  }

  function override() {
    if (!result || result.correct) return;
    setResult({ ...result, correct: true, overridden: true });
    onOverride();
  }

  const showsAnswer = Boolean(result && (!result.correct || (result.given && normalizeAnswer(result.given) !== normalizeAnswer(question.answer))));
  const label = question.kind === 'choice' ? 'Choose the answer' : question.kind === 'self' ? `Recall the ${sideName(question)}` : `Type the ${sideName(question)}`;

  return (
    <section className="study-stage">
      <div className="study-prompt">
        <div className="study-prompt__label"><p className="eyebrow">{label}</p><SpeakButton text={question.prompt} lang={promptLang} /></div>
        <h2 className={textSize(question.prompt)}>{question.prompt}</h2>
      </div>

      {question.kind === 'choice' && (
        <div className="answer-grid">
          {question.options?.map((option, index) => (
            <button key={option} className={`answer-option${!result ? '' : option === question.answer ? ' is-correct' : option === result.given ? ' is-wrong' : ''}`} disabled={Boolean(result)} onClick={() => choose(option)}>
              <span className="answer-option__key" aria-hidden="true">{index + 1}</span>
              <span className="answer-option__text">{option}</span>
            </button>
          ))}
        </div>
      )}

      {/* After a miss the feedback repeats what was written, so the field makes room for it. */}
      {question.kind === 'typed' && (!result || result.correct) && (
        <form className="typed-answer" onSubmit={submitTyped}>
          <input ref={typedInput} value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Type your answer" aria-label="Your answer" disabled={Boolean(result)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          {!result && <button className="button button--primary" disabled={!typed.trim()}>Check answer</button>}
        </form>
      )}

      {question.kind === 'self' && (
        <>
          {revealed && <div className="self-answer" role="status"><p className={textSize(question.answer)}>{question.answer}</p><SpeakButton text={question.answer} lang={answerLang} /></div>}
          <div className="recall-controls">
            {revealed ? (
              <>
                <button className="recall-button recall-button--again" onClick={() => gradeSelf(false)}><X size={19} /><span>Didn’t know</span></button>
                <button className="recall-button recall-button--know" onClick={() => gradeSelf(true)}><Check size={19} /><span>Knew it</span></button>
              </>
            ) : <button ref={revealButton} className="button button--accent" onClick={() => setRevealed(true)}>Show answer</button>}
          </div>
        </>
      )}

      {!result && question.kind !== 'self' && <button type="button" className="text-link dont-know" onClick={() => finish({ correct: false, gaveUp: true })}>Don’t know</button>}

      {result && question.kind !== 'self' && (
        <div className={`answer-feedback${result.correct ? ' is-correct' : ' is-wrong'}`} role="alert">
          <div className="answer-feedback__icon">{result.correct ? <Check size={20} /> : <X size={20} />}</div>
          <div className="answer-feedback__text">
            <strong>{result.overridden ? 'Counted as correct' : result.typo ? 'Correct, but check the spelling' : result.correct ? 'Correct' : result.gaveUp ? 'Here’s the answer' : 'Not quite'}</strong>
            {question.kind === 'typed' && result.given && showsAnswer && <span>You wrote: {result.given}</span>}
            {showsAnswer && question.kind === 'typed' && <span>Answer: <b>{question.answer}</b></span>}
            {/* The right option is already marked in green. */}
            {!result.correct && question.kind === 'choice' ? <span>The answer is <b>{(question.options?.indexOf(question.answer) ?? 0) + 1}</b>. {note}</span> : note && <span>{note}</span>}
          </div>
          <div className="answer-feedback__actions">
            <SpeakButton text={question.answer} lang={answerLang} className="icon-button--bordered" />
            {!result.correct && question.kind === 'typed' && !result.gaveUp && (
              <button className="button button--secondary" onClick={override}><ThumbsUp size={17} /> I was right</button>
            )}
            <button className={`button button--${mustRetype ? 'secondary' : 'primary'}`} onClick={onNext}>{mustRetype ? 'Skip' : <>Continue <ArrowRight size={18} /></>}</button>
          </div>
        </div>
      )}

      {mustRetype && (
        <form className="typed-answer typed-answer--retype" onSubmit={submitRetype}>
          <input ref={retypeInput} value={retyped} onChange={(event) => { setRetyped(event.target.value); setRetypeMissed(false); }} placeholder="Type the right answer" aria-label="Type the right answer" aria-invalid={retypeMissed} aria-describedby={retypeMissed ? 'retype-hint' : undefined} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <button className="button button--primary" disabled={!retyped.trim()}>Continue</button>
          {retypeMissed && <p className="retype-hint" id="retype-hint" role="alert">That doesn’t match yet. The answer is shown above.</p>}
        </form>
      )}
    </section>
  );
}
