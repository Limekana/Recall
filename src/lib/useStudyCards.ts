import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useRecallStore } from '../store/useRecallStore';

/**
 * The set being studied and which of its cards are in play: all, only starred (`?starred=1`), or a
 * given list (`?cards=a,b`, used for "Study weak terms"). With fewer than `min` starred cards the
 * starred filter is ignored, since the mode couldn't run.
 */
export function useStudyCards(setId: string, min = 1) {
  const [params, setParams] = useSearchParams();
  const studySet = useRecallStore((state) => state.sets.find((item) => item.id === setId));
  const storedCards = useRecallStore((state) => state.cards);
  const requested = params.get('cards') ?? '';
  const allCards = useMemo(() => storedCards.filter((card) => card.setId === setId), [setId, storedCards]);
  const starredCount = allCards.filter((card) => card.starred).length;
  const starredOnly = params.get('starred') === '1' && starredCount >= min;
  const cards = useMemo(() => {
    const ids = requested.split(',').filter(Boolean);
    if (ids.length) return allCards.filter((card) => ids.includes(card.id));
    return starredOnly ? allCards.filter((card) => card.starred) : allCards;
  }, [allCards, requested, starredOnly]);

  function setStarredOnly(value: boolean) {
    const next = new URLSearchParams(params);
    next.delete('cards');
    if (value) next.set('starred', '1');
    else next.delete('starred');
    setParams(next, { replace: true });
  }

  return {
    studySet, allCards, cards, starredOnly, setStarredOnly,
    targeted: Boolean(requested),
    starredCount,
    /** Remount key: another selection of cards is another session. */
    selectionKey: `${setId}:${requested}:${starredOnly}`
  };
}
