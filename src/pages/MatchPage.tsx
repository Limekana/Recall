import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock3, RotateCcw, Trophy, X } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { StarredOption } from '../components/StudyMenu';
import { useStudyCards } from '../lib/useStudyCards';
import { seededShuffle } from '../lib/utils';
import { useRecallStore } from '../store/useRecallStore';
import type { Card } from '../types';

const PAIRS_PER_ROUND = 8;
/** Added per wrong pair, so guessing isn't the fastest way to clear the board. */
const PENALTY_SECONDS = 1;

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
  const { studySet, cards, starredCount, starredOnly, setStarredOnly } = useStudyCards(setId, 2);
  const sessions = useRecallStore((state) => state.sessions);
  const recordSession = useRecallStore((state) => state.recordSession);
  // Held in state so a sync during the game can't change the board.
  const [{ cards: roundCards, tiles }, setBoard] = useState<{ cards: Card[]; tiles: MatchTile[] }>({ cards: [], tiles: [] });
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<MatchTile | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [mismatch, setMismatch] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [clock, setElapsed] = useState(0);
  const [misses, setMisses] = useState(0);
  const [weakIds, setWeakIds] = useState<string[]>([]);
  const elapsed = clock + misses * PENALTY_SECONDS;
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
      weakCardIds: weakIds,
      metadata: { seconds, misses }
    });
  }, [complete, elapsed, misses, recordSession, roundCards.length, setId, weakIds]);

  if (!studySet) return <Navigate to="/library" replace />;

  function startRound() {
    setPreviousBest(best);
    setBoard(deal(cards));
    setSelected(null);
    setMatched([]);
    setMismatch([]);
    setElapsed(0);
    setMisses(0);
    setWeakIds([]);
    setStarted(true);
    setLocked(false);
    saved.current = false;
    startedAt.current = Date.now();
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
    setMisses((value) => value + 1);
    setWeakIds((items) => [...new Set([...items, selected.cardId, tile.cardId])]);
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
      <div className="page game-empty"><Link to={`/sets/${setId}`} className="back-link"><ArrowLeft size={17} /> {studySet.title}</Link><h1>Add at least two cards to play Match.</h1><Link className="button button--primary" to={`/sets/${setId}`}>Back to set</Link></div>
    );
  }

  if (!started) {
    return (
      <div className="focus-page game-intro match-intro">
        <Link to={`/sets/${setId}`} className="icon-button icon-button--bordered game-exit" aria-label="Exit game"><X /></Link>
        <div className="game-intro__art" aria-hidden="true"><span>term</span><span>meaning</span></div>
        <p className="eyebrow">Match</p><h1>Find the pair.<br />Beat the clock.</h1>
        <p>Clear {Math.min(cards.length, PAIRS_PER_ROUND)} pairs as quickly as you can. A wrong pair adds {PENALTY_SECONDS} second.</p>
        {Number.isFinite(best) && <div className="personal-best"><Trophy size={17} /> Personal best <strong>{best.toFixed(1)}s</strong></div>}
        <div className="game-options"><StarredOption count={starredCount} min={2} value={starredOnly} onChange={setStarredOnly} /></div>
        <button className="button button--accent" onClick={startRound}>Start matching</button>
      </div>
    );
  }

  if (complete) {
    const isBest = !Number.isFinite(previousBest) || elapsed < previousBest;
    return (
      <div className="focus-page game-complete">
        <Trophy />
        <p className="eyebrow">{isBest ? 'New personal best' : 'Board cleared'}</p>
        <h1>{elapsed.toFixed(1)}<small>seconds</small></h1>
        <p>{roundCards.length} pairs, {misses ? `${misses} wrong ${misses === 1 ? 'try' : 'tries'} (+${misses * PENALTY_SECONDS} s)` : 'no wrong tries'}.</p>
        <div className="button-row button-row--center"><button className="button button--secondary" onClick={startRound}><RotateCcw size={18} /> Play again</button><Link to={`/sets/${setId}`} className="button button--primary">Back to set</Link></div>
      </div>
    );
  }

  return (
    <div className="focus-page match-game">
      <header className="game-header"><Link to={`/sets/${setId}`} className="icon-button icon-button--bordered"><X /></Link><div><span>Match</span><strong>{studySet.title}</strong></div><p className={mismatch.length ? 'is-penalty' : ''}><Clock3 size={17} /> {elapsed.toFixed(1)}s</p></header>
      <div className="match-grid">
        {tiles.map((tile) => {
          const isMatched = matched.includes(tile.id);
          const isSelected = selected?.id === tile.id;
          const isMismatch = mismatch.includes(tile.id);
          return <button key={tile.id} className={`match-tile match-tile--${tile.side}${isSelected ? ' is-selected' : ''}${isMatched ? ' is-matched' : ''}${isMismatch ? ' is-mismatch' : ''}`} disabled={isMatched} onClick={() => selectTile(tile)}><small>{tile.side}</small><span>{tile.value}</span></button>;
        })}
      </div>
    </div>
  );
}
