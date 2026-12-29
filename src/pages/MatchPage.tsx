import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock3, RotateCcw, Trophy, X } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { SessionHeader } from '../components/SessionHeader';
import { seededShuffle } from '../lib/utils';
import { useRecallStore } from '../store/useRecallStore';
import type { Card } from '../types';

const PAIRS_PER_ROUND = 8;

interface MatchTile {
  id: string;
  cardId: string;
  value: string;
  side: 'term' | 'definition';
}

function deal(cards: Card[]): { cards: Card[]; tiles: MatchTile[] } {
  // A fresh seed per round; a fixed one replays the same board on every visit.
  const seed = crypto.randomUUID();
  const roundCards = seededShuffle(cards, seed).slice(0, PAIRS_PER_ROUND);
  const tiles = roundCards.flatMap((card) => [
    { id: `${card.id}:term`, cardId: card.id, value: card.term, side: 'term' as const },
    { id: `${card.id}:definition`, cardId: card.id, value: card.definition, side: 'definition' as const }
  ]);
  return { cards: roundCards, tiles: seededShuffle(tiles, `${seed}:tiles`) };
}

export function MatchPage() {
  const { setId = '' } = useParams();
  const studySet = useRecallStore((state) => state.sets.find((item) => item.id === setId));
  const storedCards = useRecallStore((state) => state.cards);
  const cards = storedCards.filter((card) => card.setId === setId);
  const sessions = useRecallStore((state) => state.sessions);
  const recordSession = useRecallStore((state) => state.recordSession);
  // Held in state so a sync during the game can't change the board.
  const [{ cards: roundCards, tiles }, setBoard] = useState<{ cards: Card[]; tiles: MatchTile[] }>({ cards: [], tiles: [] });
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<MatchTile | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [mismatch, setMismatch] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [previousBest, setPreviousBest] = useState(Number.POSITIVE_INFINITY);
  const startedAt = useRef(0);
  const saved = useRef(false);
  const complete = started && tiles.length > 0 && matched.length === tiles.length;
  const best = sessions
    .filter((session) => session.setId === setId && session.mode === 'match')
    .map((session) => Number(session.metadata?.seconds ?? Number.POSITIVE_INFINITY))
    .reduce((lowest, value) => Math.min(lowest, value), Number.POSITIVE_INFINITY);

  useEffect(() => {
    if (!started || complete) return;
    const timer = window.setInterval(() => setElapsed((Date.now() - startedAt.current) / 1000), 100);
    return () => window.clearInterval(timer);
  }, [complete, started]);

  useEffect(() => {
    if (!complete || saved.current) return;
    saved.current = true;
    const seconds = Number(elapsed.toFixed(1));
    void recordSession({
      setId,
      mode: 'match',
      startedAt: startedAt.current,
      finishedAt: Date.now(),
      score: roundCards.length,
      total: roundCards.length,
      weakCardIds: [],
      metadata: { seconds }
    });
  }, [complete, elapsed, recordSession, roundCards.length, setId]);

  if (!studySet) return <Navigate to="/library" replace />;

  function startRound() {
    setPreviousBest(best);
    setBoard(deal(cards));
    setSelected(null);
    setMatched([]);
    setMismatch([]);
    setElapsed(0);
    setStarted(true);
    setLocked(false);
    saved.current = false;
    startedAt.current = Date.now();
    window.scrollTo(0, 0);
  }

  /** Compares text, not card ids: when two cards share a definition, either one is a right answer. */
  function isPair(a: MatchTile, b: MatchTile): boolean {
    if (a.side === b.side) return false;
    const [term, definition] = a.side === 'term' ? [a, b] : [b, a];
    return roundCards.some((card) => card.term === term.value && card.definition === definition.value);
  }

  function selectTile(tile: MatchTile) {
    if (locked || matched.includes(tile.id) || selected?.id === tile.id) return;
    if (!selected) {
      setSelected(tile);
      return;
    }
    if (isPair(selected, tile)) {
      const nowMatched = [...matched, selected.id, tile.id];
      setMatched(nowMatched);
      if (nowMatched.length === tiles.length) setElapsed((Date.now() - startedAt.current) / 1000);
      setSelected(null);
      return;
    }
    setMismatch([selected.id, tile.id]);
    setLocked(true);
    window.setTimeout(() => {
      setMismatch([]);
      setSelected(null);
      setLocked(false);
    }, 520);
  }

  if (cards.length < 2) {
    return (
      <div className="page game-empty">
        <Link to={`/sets/${setId}`} className="back-link"><ArrowLeft size={18} /> <span>{studySet.title}</span></Link>
        <h1>Match needs at least two cards.</h1>
        <Link className="button button--primary" to={`/sets/${setId}`}>Back to set</Link>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="focus-page game-intro">
        <Link to={`/sets/${setId}`} className="icon-button icon-button--bordered game-exit" aria-label="Back to set"><X size={20} /></Link>
        <section className="completion">
          <div className="game-intro__art" aria-hidden="true"><span>term</span><span>meaning</span></div>
          <p className="eyebrow">Match</p>
          <h1>Find the pair.<br />Beat the clock.</h1>
          <p>Clear {Math.min(cards.length, PAIRS_PER_ROUND)} pairs as fast as you can. Tap a term, then its definition.</p>
          {Number.isFinite(best) && <div className="game-intro__best"><Trophy size={17} /> Personal best <strong>{best.toFixed(1)}s</strong></div>}
          <button className="button button--accent" onClick={startRound}>Start matching</button>
        </section>
      </div>
    );
  }

  if (complete) {
    const isBest = !Number.isFinite(previousBest) || elapsed < previousBest;
    return (
      <div className="focus-page">
        <section className="completion">
          <div className="completion__icon completion__icon--award"><Trophy size={34} /></div>
          <p className="eyebrow">{isBest ? 'New personal best' : 'Board cleared'}</p>
          <h1 className="completion__score">{elapsed.toFixed(1)}<small>seconds for {roundCards.length} pairs</small></h1>
          {!isBest && <p>Your best is {previousBest.toFixed(1)} seconds.</p>}
          <div className="button-row button-row--center">
            <button className="button button--secondary" onClick={startRound}><RotateCcw size={18} /> Play again</button>
            <Link to={`/sets/${setId}`} className="button button--accent">Back to set</Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="focus-page match-game">
      <SessionHeader mode="Match" title={studySet.title} exit={`/sets/${setId}`} exitLabel="Exit game">
        <p className="match-status"><span>{(tiles.length - matched.length) / 2} left</span><strong><Clock3 size={18} /> {elapsed.toFixed(1)}s</strong></p>
      </SessionHeader>
      <div className="match-grid">
        {tiles.map((tile) => {
          const isMatched = matched.includes(tile.id);
          const isSelected = selected?.id === tile.id;
          const isMismatch = mismatch.includes(tile.id);
          return <button key={tile.id} aria-pressed={isSelected} className={`match-tile match-tile--${tile.side}${isSelected ? ' is-selected' : ''}${isMatched ? ' is-matched' : ''}${isMismatch ? ' is-mismatch' : ''}`} disabled={isMatched} onClick={() => selectTile(tile)}><span>{tile.value}</span></button>;
        })}
      </div>
    </div>
  );
}
