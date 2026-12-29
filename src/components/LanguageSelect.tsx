import { SPEECH_LANGUAGES } from '../lib/speech';

export function LanguageSelect({ label, value, onChange }: { label: string; value?: string; onChange: (value: string | undefined) => void }) {
  return (
    <label className="select-field">
      <span>{label}</span>
      <select className="text-input" value={value ?? ''} onChange={(event) => onChange(event.target.value || undefined)}>
        <option value="">Not set</option>
        {SPEECH_LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>
  );
}
