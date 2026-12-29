import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Turtle, Volume2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LanguageSelect } from '../../components/LanguageSelect';
import { StudyMenu } from '../../components/StudyMenu';
import { hasVoice, speak, stopSpeaking } from '../../lib/speech';
import { useStudyCards } from '../../lib/useStudyCards';
import { gradeAnswer, seededShuffle, spellingDiff } from '../../lib/utils';
import { useRecallStore } from '../../store/useRecallStore';
import type { StudySet } from '../../types';
import { SessionComplete } from './SessionComplete';

/** Listen to a term and spell it. Accents count here; a miss comes back at the end. */
export function SpellSession({ studySet }: { studySet: StudySet }) {
  const setId = studySet.id;
  const lang = studySet.termLang;
  const { allCards, cards, starredCount, starredOnly, setStarredOnly } = useStudyCards(setId);
  const answerCard = useRecallStore((state) => state.answerCard);
  const recordSession = useRecallStore((state) => state.recordSession);
  const updateSet = useRecallStore((state) => state.updateSet);
  const deal = () => seededShuffle(cards.map((card) => card.id), String(Date.now()));
  const [voice, setVoice] = useState<{ lang: string; available: boolean } | null>(null);
  const [queue, setQueue] = useState(deal);
  const [position, setPosition] = useState(0);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<{ correct: boolean; given: string } | null>(null);
  const [hint, setHint] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [weakIds, setWeakIds] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const startedAt = useRef(Date.now());
  const saved = useRef(false);
  // Sync can delete cards mid-session.
  const liveQueue = queue.filter((id) => allCards.some((card) => card.id === id));
  if (liveQueue.length !== queue.length) {
    setPosition(queue.slice(0, position).filter((id) => liveQueue.includes(id)).length);
    setQueue(liveQueue);
    setResult(null);
  }
  const card = allCards.find((item) => item.id === queue[position]);
  const complete = position >= queue.length;
  const ready = Boolean(lang && voice?.lang === lang && voice.available);
  const term = card?.term ?? '';

  useEffect(() => {
    if (!lang) return;
    let current = true;
    void hasVoice(lang).then((available) => { if (current) setVoice({ lang, available }); });
    return () => { current = false; };
  }, [lang]);

  useEffect(() => {
    if (!ready || !term) return;
    void speak(term, lang);
    input.current?.focus();
  }, [lang, position, ready, term]);

  useEffect(() => () => { void stopSpeaking(); }, []);

  useEffect(() => {
    if (!complete || saved.current || !queue.length) return;
    saved.current = true;
    void recordSession({
      setId, mode: 'spell', startedAt: startedAt.current, finishedAt: Date.now(),
      score: correctCount, total: queue.length, weakCardIds: [...new Set(weakIds)]
    });
  }, [complete, correctCount, queue.length, recordSession, setId, weakIds]);

  const next = useCallback(() => {
    setPosition((value) => value + 1);
    setTyped('');
    setResult(null);
    setHint(false);
  }, []);

  useEffect(() => {
    if (!result) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.repeat || (event.target as HTMLElement | null)?.closest?.('a, button:not(:disabled)')) return;
      event.preventDefault();
      next();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [next, result]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!card || !typed.trim() || result) return;
    const correct = gradeAnswer(typed, card.term, { strict: true }) === 'correct';
    setResult({ correct, given: typed.trim() });
    if (correct) setCorrectCount((value) => value + 1);
    else {
      setWeakIds((items) => [...items, card.id]);
      setQueue((items) => [...items, card.id]);
    }
    void answerCard(card.id, { correct, kind: 'typed', answeredAt: Date.now() });
  }

  function restart() {
    saved.current = false;
    startedAt.current = Date.now();
    setQueue(deal());
    setPosition(0);
    setTyped('');
    setResult(null);
    setCorrectCount(0);
    setWeakIds([]);
  }

  if (complete) {
    return (
      <SessionComplete setId={setId} correct={correctCount} answered={queue.length} title="Every word spelled." onAgain={restart}>
        {weakIds.length ? `${new Set(weakIds).size} took more than one try.` : 'All right on the first try.'}
      </SessionComplete>
    );
  }

  return (
    <div className="focus-page study-session">
      <header className="session-header">
        <Link to={`/sets/${setId}`} className="icon-button icon-button--bordered" aria-label="Exit session"><X /></Link>
        <div className="session-header__title"><span>Spell</span><strong>{studySet.title}</strong></div>
        <div className="session-tools"><StudyMenu starred={{ count: starredCount, value: starredOnly, onChange: setStarredOnly }} /></div>
      </header>
      <div className="session-progress"><span style={{ width: `${Math.round((position / queue.length) * 100)}%` }} /></div>
      <p className="session-counter">{position + 1} / {queue.length}</p>

      {!ready ? (
        <section className="learn-stage spell-setup">
          <h1>{!lang ? 'Which language are the terms in?' : !voice || voice.lang !== lang ? 'Looking for a voice' : 'No voice for this language here'}</h1>
          <p>{lang && voice?.lang === lang ? 'Install one in your device’s text-to-speech settings, or pick another language.' : 'Spell reads each term aloud, so it needs the right voice.'}</p>
          <LanguageSelect label="Term language" value={lang} onChange={(value) => void updateSet(setId, { ...studySet, termLang: value })} />
        </section>
      ) : card && (
        <section className="learn-stage spell-stage">
          <div className="learn-prompt">
            <p className="eyebrow">Type what you hear</p>
            <div className="button-row button-row--center">
              <button type="button" className="button button--primary" onClick={() => void speak(card.term, lang)}><Volume2 size={18} /> Play again</button>
              <button type="button" className="button button--secondary" onClick={() => void speak(card.term, lang, 0.6)}><Turtle size={18} /> Slower</button>
            </div>
            {hint ? <p className="spell-hint">{card.definition}</p> : <button type="button" className="text-link" onClick={() => setHint(true)}>Show the definition</button>}
          </div>
          <form className="typed-answer" onSubmit={submit}>
            <input key={position} ref={input} autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Spell it" aria-label="Your spelling" disabled={Boolean(result)} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            {!result && <button className="button button--primary" disabled={!typed.trim()}>Check spelling</button>}
          </form>
          {result && (
            <div className={`answer-feedback${result.correct ? ' is-correct' : ' is-wrong'}`} role="status">
              <div>{result.correct ? <Check size={22} /> : <X size={22} />}</div>
              <div>
                <strong>{result.correct ? 'Correct' : 'Not quite'}</strong>
                {!result.correct && <span>You wrote: {result.given}</span>}
                <span className="spelling" aria-label={card.term}>{spellingDiff(result.given, card.term).map(({ letter, ok }, index) => <span key={index} aria-hidden="true" className={ok || result.correct ? '' : 'is-missed'}>{letter}</span>)}</span>
              </div>
              <div className="answer-feedback__actions"><button className="button button--primary" onClick={next}>Continue <ArrowRight size={17} /></button></div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
