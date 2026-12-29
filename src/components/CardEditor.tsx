import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Dialog } from './Dialog';
import { SwitchRow } from './SwitchRow';
import type { Card } from '../types';

interface CardEditorProps {
  open: boolean;
  initial?: Card | null;
  onClose: () => void;
  onSave: (values: { term: string; definition: string; starred: boolean }) => Promise<void>;
  /** Asks for confirmation itself. Shown only when editing an existing card. */
  onDelete?: () => void;
}

export function CardEditor({ open, ...props }: CardEditorProps) {
  if (!open) return null;
  return <CardEditorDialog {...props} />;
}

function CardEditorDialog({ initial, onClose, onSave, onDelete }: Omit<CardEditorProps, 'open'>) {
  const [term, setTerm] = useState(initial?.term ?? '');
  const [definition, setDefinition] = useState(initial?.definition ?? '');
  const [starred, setStarred] = useState(initial?.starred ?? false);
  const [saving, setSaving] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const termInput = useRef<HTMLTextAreaElement>(null);
  const addAnother = useRef(false);
  const dirty = term !== (initial?.term ?? '') || definition !== (initial?.definition ?? '') || starred !== (initial?.starred ?? false);
  const incomplete = !term.trim() || !definition.trim() || saving;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (incomplete) return;
    const keepOpen = addAnother.current && !initial;
    addAnother.current = false;
    setSaving(true);
    try {
      await onSave({ term, definition, starred });
      if (keepOpen) {
        setTerm('');
        setDefinition('');
        setStarred(false);
        setAddedCount((value) => value + 1);
        termInput.current?.focus();
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  function onFieldKeyDown(event: React.KeyboardEvent) {
    // Ctrl/Cmd+Enter saves and starts the next card.
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !initial) {
      event.preventDefault();
      addAnother.current = true;
      event.currentTarget.closest('form')?.requestSubmit();
    }
  }

  return (
    <Dialog
      titleId="card-editor-title"
      title={initial ? 'Edit card' : 'New card'}
      eyebrow={addedCount ? `${addedCount} added` : undefined}
      dirty={dirty}
      onClose={onClose}
    >
      {({ requestClose, discardPrompt }) => (
        <form onSubmit={submit} className="form-stack">
          <label>
            <span>Term</span>
            <textarea ref={termInput} data-autofocus className="text-input" value={term} onChange={(event) => setTerm(event.target.value)} onKeyDown={onFieldKeyDown} rows={2} required />
          </label>
          <label>
            <span>Definition</span>
            <textarea className="text-input" value={definition} onChange={(event) => setDefinition(event.target.value)} onKeyDown={onFieldKeyDown} rows={4} required />
          </label>
          <SwitchRow label="Starred" description="Learn asks starred cards a little earlier." checked={starred} onChange={setStarred} />
          {discardPrompt ?? (
            <div className="modal-card__actions">
              {initial && onDelete && <button type="button" className="button button--danger" onClick={onDelete}><Trash2 size={17} /> Delete</button>}
              <button type="button" className="button button--ghost" onClick={requestClose}>{addedCount ? 'Done' : 'Cancel'}</button>
              {!initial && (
                <button type="submit" className="button button--secondary" disabled={incomplete} onClick={() => { addAnother.current = true; }} title="Ctrl/⌘ + Enter">
                  Save and add another
                </button>
              )}
              <button type="submit" className="button button--primary" disabled={incomplete}>
                {saving ? 'Saving…' : initial ? 'Save' : 'Add card'}
              </button>
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}
