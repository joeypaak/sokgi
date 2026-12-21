import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { ArrowDownToLine, X } from 'lucide-react';
import { toast } from 'sonner';
import { backend, type LegacyStatus } from '../lib/backend';

/**
 * A one-time, inline offer to bring Sokgi 1's sessions, audio and models
 * into Sokgi 2. Not a modal: it waits at the top of the workspace until
 * the person chooses. The old folder is kept as a backup either way.
 */
export function LegacyImportBanner({ native }: { native: boolean }) {
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!native) return;
    backend
      .legacyImportStatus()
      .then((s) => setStatus(s.available ? s : null))
      .catch(() => {});
  }, [native]);

  if (!status) return null;

  const run = async () => {
    setBusy(true);
    try {
      const res = await backend.runLegacyImport();
      setStatus(null);
      toast.success(t('Brought over {sessions} sessions and {models} models.', { sessions: res.sessions, models: res.models }), {
        description:
          res.skipped && res.skipped.length > 0
            ? t('Skipped: {list}', { list: res.skipped.join('; ') })
            : t('Your Sokgi 1 folder stays as a backup.'),
      });
    } catch (err) {
      toast.error(t('Could not bring over Sokgi 1'), { description: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    setStatus(null);
    void backend.dismissLegacyImport();
  };

  const parts = [
    status.sessions > 0 && t('{n} sessions', { n: status.sessions }),
    status.models > 0 && t('{n} models', { n: status.models }),
  ].filter(Boolean);

  return (
    <div className="legacy-banner" role="region" aria-label={t('Bring over Sokgi 1')}>
      <ArrowDownToLine size={16} strokeWidth={1.7} className="legacy-banner-icon" />
      <div className="legacy-banner-text">
        <strong>{t('Bring over Sokgi 1?')}</strong>
        <span>
          {t('Found {what}. Sessions and audio are copied; models are moved so they don’t take space twice.', {
            what: parts.join(t(' and ')) || t('your settings'),
          })}
        </span>
      </div>
      <button type="button" className="primary-btn legacy-banner-btn" onClick={run} disabled={busy}>
        {busy ? t('Bringing over…') : t('Bring over')}
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={dismiss}
        disabled={busy}
        aria-label={t('Not now')}
        title={t('Not now (you can do this later from Settings)')}
      >
        <X size={15} strokeWidth={1.7} />
      </button>
    </div>
  );
}
