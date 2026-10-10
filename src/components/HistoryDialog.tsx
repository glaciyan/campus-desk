import { useCallback, useEffect, useState } from 'react';
import type { AppData } from '../types';
import type { HistoryActions, HistoryRow } from './Workspace';
import Icon from './Icons';

interface Props {
  history: HistoryActions;
  onClose: () => void;
  onRestore: (data: AppData) => void;
}

const formatTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * Server-kept version history. Every row is a signed entry; restoring
 * rebuilds the state right after it and saves that as a new change, so a
 * restore can itself be undone.
 */
export default function HistoryDialog({ history, onClose, onRestore }: Props) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (before?: number) => {
      setLoading(true);
      setError(null);
      try {
        const page = await history.load(before);
        setRows((prev) => (before === undefined ? page.rows : [...prev, ...page.rows]));
        setMore(page.more);
      } catch {
        setError('Could not load the history. Are you online?');
      } finally {
        setLoading(false);
      }
    },
    [history]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const restore = async (seq: number) => {
    setRestoring(seq);
    setError(null);
    try {
      onRestore(await history.loadVersion(seq));
    } catch {
      setError('That version could not be loaded or failed its integrity check.');
      setRestoring(null);
    }
  };

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal__head">
          <h2>Version history</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>
        <p className="account__info">
          Every saved change, newest first. Restoring a version saves it as a new change, so
          nothing is lost. Older history is kept for at least 30 days.
        </p>

        <ol className="history">
          {rows.map((row, i) => (
            <li key={row.seq} className={`history__row${row.verified ? '' : ' history__row--bad'}`}>
              <span className="history__time">{formatTime(row.createdAt)}</span>
              <span className="history__desc">{row.description}</span>
              {i === 0 ? (
                <span className="history__current">Current</span>
              ) : confirming === row.seq ? (
                <span className="history__confirm">
                  <button type="button" className="btn btn--small" onClick={() => setConfirming(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn--small btn--primary"
                    disabled={restoring !== null}
                    onClick={() => void restore(row.seq)}
                  >
                    {restoring === row.seq ? 'Restoring...' : 'Restore'}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn--small"
                  disabled={!row.verified}
                  onClick={() => setConfirming(row.seq)}
                  title="Go back to the state right after this change"
                >
                  Restore…
                </button>
              )}
            </li>
          ))}
        </ol>

        {loading && <p className="history__status">Loading…</p>}
        {!loading && rows.length === 0 && !error && (
          <p className="history__status">No history yet.</p>
        )}
        {error && <p className="gate__error">{error}</p>}
        {more && !loading && (
          <button
            type="button"
            className="btn btn--small history__more"
            onClick={() => void load(rows.at(-1)?.seq)}
          >
            Load older
          </button>
        )}
      </div>
    </div>
  );
}
