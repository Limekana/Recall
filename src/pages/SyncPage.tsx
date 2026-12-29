import { useState } from 'react';
import { AlertTriangle, Check, Cloud, Copy, GitMerge, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { SwitchRow } from '../components/SwitchRow';
import { useRecallStore } from '../store/useRecallStore';
import { useSyncStore } from '../store/useSyncStore';

function formatSyncTime(value: number | null): string {
  if (!value) return 'Not synced yet';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(value);
}

export function SyncPage() {
  const [key, setKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const sets = useRecallStore((state) => state.sets);
  const cards = useRecallStore((state) => state.cards);
  const authReady = useSyncStore((state) => state.authReady);
  const connected = useSyncStore((state) => state.connected);
  const status = useSyncStore((state) => state.status);
  const autoSync = useSyncStore((state) => state.autoSync);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const notice = useSyncStore((state) => state.notice);
  const error = useSyncStore((state) => state.error);
  const connect = useSyncStore((state) => state.connect);
  const disconnect = useSyncStore((state) => state.disconnect);
  const copyKey = useSyncStore((state) => state.copyKey);
  const syncNow = useSyncStore((state) => state.syncNow);
  const setAutoSync = useSyncStore((state) => state.setAutoSync);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (key.trim().length < 32) return;
    setSubmitting(true);
    await connect(key);
    if (useSyncStore.getState().connected) setKey('');
    setSubmitting(false);
  }

  return (
    <div className="page">
      <PageHeader title="Sync" description="Keep the same sets and progress on your phone and computer." />

      {(notice || error) && <div className={`sync-message${error ? ' sync-message--error' : ''}`} role="status">{error ? <AlertTriangle size={20} /> : <Check size={20} />}{error ?? notice}</div>}

      {!authReady ? (
        <section className="sync-loading"><RefreshCw className="is-spinning" /><p>Opening sync…</p></section>
      ) : !connected ? (
        <div className="sync-auth-layout">
          <form className="sync-auth-card" onSubmit={submit}>
            <h2>Connect this device</h2>
            <p>Use the same key on the website and in the Android app. Your sets stay on this device when you connect or disconnect.</p>
            <label><span>Private sync key</span><input className="text-input" type="password" autoComplete="off" spellCheck={false} minLength={32} value={key} onChange={(event) => setKey(event.target.value)} placeholder="Paste your key" required /></label>
            <button className="button button--accent button--full" disabled={submitting || key.trim().length < 32}>{submitting ? 'Connecting…' : 'Connect and sync'}</button>
            <p className="sync-fine-print">Anyone with this key can open your library, so keep it private. Recall saves it only on this device.</p>
          </form>

          <section className="sync-promise">
            <h2>How sync works</h2>
            <ul>
              <li><Cloud size={22} /><span><strong>Works offline</strong><small>Everything is saved on this device first. Changes sync when you’re back online.</small></span></li>
              <li><GitMerge size={22} /><span><strong>Devices merge</strong><small>New cards, edits, deletions and progress from both devices are combined.</small></span></li>
              <li><ShieldCheck size={22} /><span><strong>One private key</strong><small>Only devices with your key can open the synced copy.</small></span></li>
            </ul>
          </section>
        </div>
      ) : (
        <>
          <section className="sync-status-card">
            <div className={`sync-status-card__signal sync-status-card__signal--${status}`}>
              {status === 'syncing' ? <RefreshCw className="is-spinning" /> : status === 'error' ? <AlertTriangle /> : <Cloud />}
            </div>
            <div className="sync-status-card__copy">
              <h2>{status === 'error' ? 'Sync didn’t finish' : status === 'syncing' ? 'Syncing…' : 'Connected'}</h2>
              <p>Last sync: {formatSyncTime(lastSyncedAt)}</p>
            </div>
            <button className="button button--accent" disabled={status === 'syncing'} onClick={() => void syncNow()}><RefreshCw size={18} /> Sync now</button>
          </section>

          <section className="sync-details" aria-label="Sync settings">
            <SwitchRow label="Sync automatically" description="After each change and when you open the app." checked={autoSync} onChange={(checked) => void setAutoSync(checked)} />
            <div><span>On this device</span><strong>{sets.length} {sets.length === 1 ? 'set' : 'sets'}, {cards.length} {cards.length === 1 ? 'card' : 'cards'}</strong></div>
          </section>

          <div className="sync-key-actions">
            <button className="button button--secondary" onClick={() => void copyKey()}><Copy size={18} /> Copy key for another device</button>
            <button className="button button--danger" disabled={status === 'syncing'} onClick={disconnect}><LogOut size={18} /> Disconnect this device</button>
          </div>
        </>
      )}
    </div>
  );
}
