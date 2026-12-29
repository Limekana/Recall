import { useState } from 'react';
import { X } from 'lucide-react';
import { useDismiss } from '../lib/backStack';
import type { SetInput } from '../store/useRecallStore';
import type { StudySet } from '../types';
import { LanguageSelect } from './LanguageSelect';

interface SetEditorProps {
  open: boolean;
  initial?: StudySet | null;
  onClose: () => void;
  onSave: (values: SetInput) => Promise<void>;
}

export function SetEditor({ open, initial, onClose, onSave }: SetEditorProps) {
  if (!open) return null;
  return <SetEditorDialog initial={initial} onClose={onClose} onSave={onSave} />;
}

function SetEditorDialog({ initial, onClose, onSave }: Omit<SetEditorProps, 'open'>) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '');
  const [termLang, setTermLang] = useState(initial?.termLang);
  const [definitionLang, setDefinitionLang] = useState(initial?.definitionLang);
  const [needAll, setNeedAll] = useState(initial?.answerRule === 'all');
  const [strict, setStrict] = useState(initial?.grading === 'strict');
  const [saving, setSaving] = useState(false);
  useDismiss(true, onClose);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title,
        subject,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        termLang,
        definitionLang,
        answerRule: needAll ? 'all' : 'any',
        grading: strict ? 'strict' : 'lenient'
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="set-editor-title">
        <div className="modal-card__header">
          <div>
            <p className="eyebrow">{initial ? 'Edit set' : 'New set'}</p>
            <h2 id="set-editor-title">{initial ? 'Refine the details' : 'What are you learning?'}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <form onSubmit={submit} className="form-stack">
          <label>
            <span>Title</span>
            <input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Swedish — Jakso 2" required />
          </label>
          <label>
            <span>Subject or folder <em>optional</em></span>
            <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Languages" />
          </label>
          <label>
            <span>Tags <em>comma separated</em></span>
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="vocabulary, exam" />
          </label>
          <details className="study-settings">
            <summary>Study settings</summary>
            <div className="study-settings__languages">
              <LanguageSelect label="Term language" value={termLang} onChange={setTermLang} />
              <LanguageSelect label="Definition language" value={definitionLang} onChange={setDefinitionLang} />
            </div>
            <label className="check-row">
              <input type="checkbox" checked={needAll} onChange={(event) => setNeedAll(event.target.checked)} />
              <span>Ask for every answer when a card lists several, like “glad, happy”</span>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={strict} onChange={(event) => setStrict(event.target.checked)} />
              <span>Strict spelling: typos and missing accents count as wrong</span>
            </label>
          </details>
          <div className="modal-card__actions">
            <button type="button" className="button button--ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button--primary" disabled={!title.trim() || saving}>
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Create set'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
