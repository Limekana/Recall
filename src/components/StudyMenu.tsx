import { useRef, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useDismiss } from '../lib/backStack';
import { speechSupported } from '../lib/speech';
import { useStudyOptions } from '../store/useStudyOptions';
import { SwitchRow } from './SwitchRow';

/** Limits a mode to starred cards. Needs `min` of them, since games don't work with fewer. */
export function StarredOption({ count, value, min = 1, running = false, onChange }: { count: number; value: boolean; min?: number; running?: boolean; onChange: (value: boolean) => void }) {
  return (
    <SwitchRow label="Starred cards only" checked={value} disabled={!value && count < min} onChange={onChange}
      description={count < min ? `Star at least ${min} ${min === 1 ? 'card' : 'cards'} first` : `${count} starred${running ? '. Changing this starts over.' : ''}`} />
  );
}

export function StudyMenu({ starred, showRetype, onStartOver }: {
  starred: { count: number; value: boolean; onChange: (value: boolean) => void };
  showRetype?: boolean;
  onStartOver?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const autoSpeak = useStudyOptions((state) => state.autoSpeak);
  const retype = useStudyOptions((state) => state.retype);
  const setOption = useStudyOptions((state) => state.setOption);

  useDismiss(open, () => {
    setOpen(false);
    button.current?.focus();
  });

  return (
    <div
      className="menu-wrap"
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    >
      <button ref={button} type="button" className={`icon-button icon-button--bordered${open ? ' is-active' : ''}`} aria-label="Study options" title="Study options" aria-expanded={open} onClick={() => setOpen((value) => !value)}><SlidersHorizontal size={18} /></button>
      {/* Takes the tap that closes the panel; otherwise it would also pick the answer underneath. */}
      {open && <div className="study-menu__backdrop" onClick={() => setOpen(false)} />}
      {open && (
        <div className="study-menu__panel" role="group" aria-label="Study options">
          <StarredOption {...starred} running />
          {speechSupported && <SwitchRow label="Read prompts aloud" checked={autoSpeak} onChange={(value) => setOption('autoSpeak', value)} />}
          {showRetype && <SwitchRow label="Retype missed answers" checked={retype} onChange={(value) => setOption('retype', value)} />}
          {onStartOver && <button type="button" className="button button--secondary" onClick={() => { setOpen(false); onStartOver(); }}><RotateCcw size={17} /> Start over</button>}
        </div>
      )}
    </div>
  );
}
