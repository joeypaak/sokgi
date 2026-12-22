import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import { toast } from 'sonner';
import { backend, isNative, type LegacyStatus } from '../lib/backend';

/**
 * Looks up the Sokgi 1 folder when the app starts, and again each time
 * Settings opens. The answer is kept while Settings is closed, so the row
 * below is there from the first frame. If the row asked for it itself, it
 * would pop in a moment late and make the bottom of General flicker.
 */
export function useLegacyStatus(settingsOpen: boolean) {
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  useEffect(() => {
    if (!isNative()) return;
    backend.legacyImportStatus().then(setStatus).catch(() => {});
  }, [settingsOpen]);
  return [status, setStatus] as const;
}

interface LegacyImportSettingsRowProps {
  status: LegacyStatus | null;
  onStatusChange: (status: LegacyStatus) => void;
}

/** Settings → General: bring over Sokgi 1 after dismissing the banner. */
export function LegacyImportSettingsRow({ status, onStatusChange }: LegacyImportSettingsRowProps) {
  const [busy, setBusy] = useState(false);

  if (!status?.found) return null;

  const run = async () => {
    setBusy(true);
    try {
      const res = await backend.runLegacyImport();
      toast.success(t('Brought over {sessions} sessions and {models} models.', { sessions: res.sessions, models: res.models }));
      onStatusChange({ ...status, done: true, available: false });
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
