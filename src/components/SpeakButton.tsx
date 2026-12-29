import { Volume2 } from 'lucide-react';
import { speak, speechSupported } from '../lib/speech';

export function SpeakButton({ text, lang, className = '' }: { text: string; lang?: string; className?: string }) {
  if (!speechSupported || !text.trim()) return null;
  return (
    <button type="button" className={`icon-button speak-button ${className}`.trim()} aria-label="Read aloud" title="Read aloud"
      onClick={(event) => { event.stopPropagation(); void speak(text, lang); }}>
      <Volume2 size={18} />
    </button>
  );
}
