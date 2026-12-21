import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import { toast } from 'sonner';
import { backend, isNative, type LegacyStatus } from '../lib/backend';

/** Settings → General: bring over Sokgi 1 after dismissing the banner. */
export function LegacyImportSettingsRow() {
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isNative()) return;
    backend.legacyImportStatus().then(setStatus).catch(() => {});
  }, []);

  if (!status?.found) return null;

  const run = async () => {
    setBusy(true);
    try {
      const res = await backend.runLegacyImport();
      toast.success(t('Brought over {sessions} sessions and {models} models.', { sessions: res.sessions, models: res.models }));
      setStatus({ ...status, done: true, available: false });
    } catch (err) {
      toast.error(t('Could not bring over Sokgi 1'), { description: String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="setting-row">
      <div>
        <div className="setting-label">Sokgi 1</div>
        <div className="setting-hint">
          {status.done
            ? t('Already brought over. Running it again adds anything new and skips duplicates.')
            : t('{sessions} sessions and {models} models in your Sokgi 1 folder.', { sessions: status.sessions, models: status.models })}
        </div>
      </div>
      <button type="button" className="primary-btn" style={{ height: 32 }} onClick={run} disabled={busy}>
        <ArrowDownToLine size={14} strokeWidth={1.7} />
        <span>{busy ? t('Bringing over…') : t('Bring over')}</span>
      </button>
    </div>
  );
}
