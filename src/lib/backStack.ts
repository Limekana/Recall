import { useEffect, useRef } from 'react';

/**
 * Open layers (dialogs, menus, running sessions) in the order they opened. Escape and Android's
 * back button close the top one before anything navigates.
 */
interface Layer {
  dismiss: () => void;
  escape: boolean;
}
const layers: Layer[] = [];

function addLayer(layer: Layer): () => void {
  layers.push(layer);
  return () => {
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
  };
}

export const hasOpenLayer = (): boolean => layers.length > 0;

/** Closes the top layer. False when nothing was open. */
export function dismissTopLayer(): boolean {
  const top = layers.at(-1);
  top?.dismiss();
  return Boolean(top);
}

function useLayer(active: boolean, onDismiss: () => void, escape: boolean) {
  const latest = useRef(onDismiss);
  useEffect(() => { latest.current = onDismiss; });
  useEffect(() => (active ? addLayer({ dismiss: () => latest.current(), escape }) : undefined), [active, escape]);
}

/** For dialogs and menus: closes on Escape and on Android's back button. */
export function useDismiss(active: boolean, onDismiss: () => void) {
  useLayer(active, onDismiss, true);
}

/** For running sessions: only Android's back button leaves, so a stray Escape can't. */
export function useBackHandler(active: boolean, onBack: () => void) {
  useLayer(active, onBack, false);
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.repeat && layers.at(-1)?.escape) dismissTopLayer();
  });
}

/** The screen above this one, or null on the first screen. */
export function parentPath(pathname: string): string | null {
  const [section, setId, child] = pathname.split('/').filter(Boolean);
  if (!section) return null;
  if (section === 'sets') return child ? `/sets/${setId}` : '/library';
  if (['study', 'test', 'match', 'blast'].includes(section) && setId) return `/sets/${setId}`;
  return '/';
}

/** Screens where a reload loses nothing. Study sessions, games and half-filled forms are not. */
export function canReloadOn(pathname: string): boolean {
  return /^\/($|library$|progress$|sets\/[^/]+$)/.test(pathname) && !hasOpenLayer();
}
