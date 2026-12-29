import { useEffect, useRef, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useDismiss } from '../lib/backStack';
import { speechSupported } from '../lib/speech';
import { useStudyOptions } from '../store/useStudyOptions';

function OptionSwitch({ label, hint, checked, disabled, onChange }: {
  label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <div className="option-row">
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <button type="button" className={`switch${checked ? ' is-on' : ''}`} role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}><span /></button>
    </div>
  );
}

/** Limits a mode to starred cards. Needs `min` of them, since games don't work with fewer. */
export function StarredOption({ count, value, min = 1, running = false, onChange }: { count: number; value: boolean; min?: number; running?: boolean; onChange: (value: boolean) => void }) {
  return (
    <OptionSwitch label="Starred cards only" checked={value} disabled={!value && count < min} onChange={onChange}
      hint={count < min ? `Star at least ${min} ${min === 1 ? 'card' : 'cards'} first` : `${count} starred${running ? '. Changing this starts over.' : ''}`} />
  );
}

export function StudyMenu({ starred, showRetype, onStartOver }: {
  starred: { count: number; value: boolean; onChange: (value: boolean) => void };
  showRetype?: boolean;
  onStartOver?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const autoSpeak = useStudyOptions((state) => state.autoSpeak);
  const retype = useStudyOptions((state) => state.retype);
  const setOption = useStudyOptions((state) => state.setOption);

  useDismiss(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!wrap.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  return (
    <div className="study-menu" ref={wrap}>
      <button type="button" className={`icon-button icon-button--bordered${open ? ' is-active' : ''}`} aria-label="Study options" aria-expanded={open} onClick={() => setOpen((value) => !value)}><SlidersHorizontal size={18} /></button>
      {open && (
        <div className="study-menu__panel" role="group" aria-label="Study options">
          <StarredOption {...starred} running />
          {speechSupported && <OptionSwitch label="Read prompts aloud" checked={autoSpeak} onChange={(value) => setOption('autoSpeak', value)} />}
          {showRetype && <OptionSwitch label="Retype missed answers" checked={retype} onChange={(value) => setOption('retype', value)} />}
          {onStartOver && <button type="button" className="button button--secondary" onClick={() => { setOpen(false); onStartOver(); }}><RotateCcw size={16} /> Start over</button>}
        </div>
      )}
    </div>
  );
}
