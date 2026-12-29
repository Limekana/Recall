import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useDismiss } from '../lib/backStack';

/**
 * Modal built on <dialog>, which keeps focus inside and the page behind inert. Escape,
 * Android's back button, the close button, Cancel and a click outside all go through `requestClose`,
 * so typed text is never lost without a question. Put `data-autofocus` on the field that should start focused.
 */
export function Dialog({ title, eyebrow, titleId, dirty, onClose, children }: {
  title: string;
  eyebrow?: string;
  titleId: string;
  /** True when closing now would lose something the user changed. */
  dirty: boolean;
  onClose: () => void;
  children: (controls: { requestClose: () => void; discardPrompt: ReactNode }) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    opener.current ??= document.activeElement;
    if (!element.open) element.showModal();
    element.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);

  useEffect(() => {
    if (confirming) keepEditing.current?.focus();
  }, [confirming]);

  function requestClose() {
    if (dirty) setConfirming(true);
    else onClose();
  }

  function resume() {
    setConfirming(false);
    dialog.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }

  useDismiss(true, () => { if (confirming && dirty) resume(); else requestClose(); });

  const discardPrompt = confirming && dirty ? (
    <div className="discard-bar" role="alert">
      <p>Discard your changes?</p>
      <div className="button-row">
        <button type="button" className="button button--danger" onClick={onClose}>Discard</button>
        <button type="button" className="button button--primary" ref={keepEditing} onClick={resume}>Keep editing</button>
      </div>
    </div>
  ) : null;

  return (
    <dialog
      ref={dialog}
      className="modal-card"
      aria-labelledby={titleId}
      // Escape is handled by useDismiss; this stops the browser from also closing the dialog itself.
      onKeyDown={(event) => { if (event.key === 'Escape') event.preventDefault(); }}
      // In a browser, Android's back gesture closes a dialog without a key press.
      onCancel={(event) => { event.preventDefault(); requestClose(); }}
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        // Padding also belongs to the dialog element, so check that the press was really outside.
        const box = event.currentTarget.getBoundingClientRect();
        const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (inside) return;
        event.preventDefault();
        requestClose();
      }}
    >
      <div className="modal-card__header">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 id={titleId}>{title}</h2>
        </div>
        <button type="button" className="icon-button" onClick={requestClose} aria-label="Close"><X size={20} /></button>
      </div>
      {children({ requestClose, discardPrompt })}
    </dialog>
  );
}
