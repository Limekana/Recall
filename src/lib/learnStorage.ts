import type { LearnState } from '../engine/learnSession';

/** An unfinished Learn session stays on this device for a week, so leaving it loses nothing. */
const MAX_AGE_MS = 7 * 86_400_000;
const keyFor = (setId: string, starredOnly: boolean) => `recall-learn:${setId}${starredOnly ? ':starred' : ''}`;

function isLearnState(value: unknown): value is LearnState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<LearnState>;
  return state.version === 1
    && [state.order, state.seen, state.queue, state.missedThisRound, state.weak].every(Array.isArray)
    && Boolean(state.stage) && typeof state.stage === 'object'
    && [state.position, state.round, state.answered, state.correct, state.startedAt].every(Number.isFinite);
}

export function loadLearnState(setId: string, starredOnly: boolean, now = Date.now()): LearnState | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyFor(setId, starredOnly)) ?? 'null');
    if (!saved || typeof saved !== 'object' || !('savedAt' in saved) || !('state' in saved)) return null;
    return typeof saved.savedAt === 'number' && now - saved.savedAt < MAX_AGE_MS && isLearnState(saved.state) ? saved.state : null;
  } catch {
    return null;
  }
}

export function saveLearnState(setId: string, starredOnly: boolean, state: LearnState): void {
  try {
    localStorage.setItem(keyFor(setId, starredOnly), JSON.stringify({ savedAt: Date.now(), state }));
  } catch {
    // Storage full or blocked: the session simply won't be resumable.
  }
}

export function clearLearnState(setId: string, starredOnly: boolean): void {
  try {
    localStorage.removeItem(keyFor(setId, starredOnly));
  } catch {
    // Nothing to clear when storage is blocked.
  }
}
