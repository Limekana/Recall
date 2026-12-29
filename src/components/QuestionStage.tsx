import { useEffect, type FormEvent, type ReactNode, type RefObject } from 'react';
import { ArrowRight, Check, ThumbsUp, X } from 'lucide-react';
import { textSize } from './textSize';
import type { TestQuestion } from '../types';

export interface QuestionFeedback {
  correct: boolean;
  answer: string;
  given?: string;
  kind: TestQuestion['kind'];
  overridden?: boolean;
  typo?: boolean;
}

function optionLetter(question: TestQuestion, option: string): string {
  return String.fromCharCode(65 + (question.options?.indexOf(option) ?? 0));
}

/** One question of Learn or Review: prompt in the middle, answers and feedback at the bottom edge. */
export function QuestionStage({ question, label, feedback, typedAnswer, typedInput, correctNote, wrongNote, continueLabel, onTypedChange, onChoose, onSubmitTyped, onOverride, onContinue }: {
  question: TestQuestion;
  label: string;
  feedback: QuestionFeedback | null;
  typedAnswer: string;
  typedInput: RefObject<HTMLInputElement | null>;
  correctNote: string;
  wrongNote: string;
  continueLabel: string;
  onTypedChange: (value: string) => void;
  onChoose: (option: string) => void;
  onSubmitTyped: (event: FormEvent) => void;
  onOverride: () => void;
  onContinue: () => void;
}) {
  // Long questions scroll on a phone; the next one has to start at its prompt.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [question]);

  return (
    <section className="study-stage">
      <div className="study-prompt">
        <p className="eyebrow">{label}</p>
        <h2 className={textSize(question.prompt)}>{question.prompt}</h2>
      </div>

      {question.kind === 'choice' ? (
        <div className="answer-grid">
          {question.options?.map((option) => {
            const state = !feedback ? '' : option === question.answer ? ' is-correct' : option === feedback.given ? ' is-wrong' : '';
            return (
              <button key={option} className={`answer-option${state}`} disabled={Boolean(feedback)} onClick={() => onChoose(option)}>
                <span className="answer-option__key" aria-hidden="true">{optionLetter(question, option)}</span>
                <span className="answer-option__text">{option}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <form className="typed-answer" onSubmit={onSubmitTyped}>
          <input ref={typedInput} value={typedAnswer} onChange={(event) => onTypedChange(event.target.value)} aria-label="Your answer" placeholder="Type your answer" disabled={Boolean(feedback)} autoComplete="off" />
          {!feedback && <button className="button button--primary" disabled={!typedAnswer.trim()}>Check answer</button>}
        </form>
      )}

      {feedback && (
        <Feedback question={question} feedback={feedback} correctNote={correctNote} wrongNote={wrongNote} continueLabel={continueLabel} onOverride={onOverride} onContinue={onContinue} />
      )}
    </section>
  );
}

function Feedback({ question, feedback, correctNote, wrongNote, continueLabel, onOverride, onContinue }: {
  question: TestQuestion;
  feedback: QuestionFeedback;
  correctNote: string;
  wrongNote: string;
  continueLabel: string;
  onOverride: () => void;
  onContinue: () => void;
}) {
  const typed = feedback.kind === 'typed';
  const title = feedback.overridden ? 'Counted as correct' : feedback.typo ? 'Correct, small typo' : feedback.correct ? 'Correct' : 'Not quite';
  const lines: ReactNode[] = [];
  if (typed && (feedback.typo || !feedback.correct)) lines.push(<>You wrote: {feedback.given}</>);
  if (feedback.typo) lines.push(<>Spelling: <b>{feedback.answer}</b></>);
  else if (typed && (!feedback.correct || feedback.overridden)) lines.push(<>Answer: <b>{feedback.answer}</b></>);
  else if (!feedback.correct) lines.push(<>The answer is <b>{optionLetter(question, feedback.answer)}</b>. {wrongNote}</>);
  else lines.push(correctNote || '\u00a0');

  return (
    <div className={`answer-feedback${feedback.correct ? ' is-correct' : ' is-wrong'}`} role="alert">
      <div className="answer-feedback__icon">{feedback.correct ? <Check size={20} /> : <X size={20} />}</div>
      <div className="answer-feedback__text">
        <strong>{title}</strong>
        {lines.map((line, index) => <span key={index}>{line}</span>)}
      </div>
      <div className="answer-feedback__actions">
        {!feedback.correct && typed && (
          <button className="button button--secondary" onClick={onOverride}><ThumbsUp size={17} /> I was right</button>
        )}
        <button className="button button--primary" onClick={onContinue}>{continueLabel} <ArrowRight size={18} /></button>
      </div>
    </div>
  );
}
