import { useState } from 'react';
import { Dialog } from './Dialog';
import type { StudySet } from '../types';

interface SetEditorProps {
  open: boolean;
  initial?: StudySet | null;
  onClose: () => void;
  onSave: (values: { title: string; subject: string; tags: string[] }) => Promise<void>;
}

export function SetEditor({ open, initial, onClose, onSave }: SetEditorProps) {
  if (!open) return null;
  return <SetEditorDialog initial={initial} onClose={onClose} onSave={onSave} />;
}

function SetEditorDialog({ initial, onClose, onSave }: Omit<SetEditorProps, 'open'>) {
  const initialTags = initial?.tags.join(', ') ?? '';
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [tags, setTags] = useState(initialTags);
  const [saving, setSaving] = useState(false);
  const dirty = title !== (initial?.title ?? '') || subject !== (initial?.subject ?? '') || tags !== initialTags;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title,
        subject,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean)
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog titleId="set-editor-title" title={initial ? 'Edit set' : 'New set'} dirty={dirty} onClose={onClose}>
      {({ requestClose, discardPrompt }) => (
        <form onSubmit={submit} className="form-stack">
          <label>
            <span>Title</span>
            <input data-autofocus className="text-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Swedish: Jakso 2" required />
          </label>
          <label>
            <span>Subject <em>optional</em></span>
            <input className="text-input" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Languages" />
          </label>
          <label>
            <span>Tags <em>optional, separated by commas</em></span>
            <input className="text-input" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="vocabulary, exam" />
          </label>
          {discardPrompt ?? (
            <div className="modal-card__actions">
              <button type="button" className="button button--ghost" onClick={requestClose}>Cancel</button>
              <button type="submit" className="button button--primary" disabled={!title.trim() || saving}>
                {saving ? 'Saving…' : initial ? 'Save' : 'Create set'}
              </button>
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}
