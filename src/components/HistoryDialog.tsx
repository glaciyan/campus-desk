import { useCallback, useEffect, useState } from 'react';
import { locale, t } from '../i18n';
import type { AppData } from '../types';
import type { HistoryActions, HistoryRow } from './Workspace';
import Modal, { ModalHead } from './Modal';

interface Props {
  history: HistoryActions;
  onClose: () => void;
  onRestore: (data: AppData) => void;
}

const formatTime = (ms: number) =>
  new Date(ms).toLocaleString(locale(true), {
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
        setError(t('history.loadError'));
      } finally {
        setLoading(false);
      }
    },
    [history]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const restore = async (seq: number) => {
    setRestoring(seq);
    setError(null);
    try {
      onRestore(await history.loadVersion(seq));
    } catch {
      setError(t('history.versionError'));
      setRestoring(null);
    }
  };

  return (
    <Modal onClose={onClose} label={t('history.title')} className="modal--wide">
      <ModalHead title={t('history.title')} onClose={onClose} />
      <p className="account__info">{t('history.info')}</p>

      <ol className="history">
        {rows.map((row, i) => (
          <li key={row.seq} className={`history__row${row.verified ? '' : ' history__row--bad'}`}>
            <span className="history__time">{formatTime(row.createdAt)}</span>
            <span className="history__desc truncate">{row.description}</span>
            {i === 0 ? (
              <span className="history__current">{t('history.current')}</span>
            ) : (
              <button
                type="button"
                className="btn btn--small"
                disabled={!row.verified || restoring !== null}
                onClick={() => void restore(row.seq)}
                title={t('history.restoreTitle')}
              >
                {restoring === row.seq ? t('history.restoring') : t('history.restore')}
              </button>
            )}
          </li>
        ))}
      </ol>

      {loading && <p className="history__status">{t('history.loading')}</p>}
      {!loading && rows.length === 0 && !error && (
        <p className="history__status">{t('history.none')}</p>
      )}
      {error && <p className="gate__error">{error}</p>}
      {more && !loading && (
        <button
          type="button"
          className="btn btn--small history__more"
          onClick={() => void load(rows.at(-1)?.seq)}
        >
          {t('history.loadOlder')}
        </button>
      )}
    </Modal>
  );
}
