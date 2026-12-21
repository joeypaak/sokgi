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
      toast.success(
        `Brought over ${res.sessions} session${res.sessions === 1 ? '' : 's'} and ${res.models} model${res.models === 1 ? '' : 's'}.`,
        {
          description:
            res.skipped && res.skipped.length > 0
              ? `Skipped: ${res.skipped.join('; ')}`
              : 'Your Sokgi 1 folder is untouched apart from the moved models.',
        },
      );
    } catch (err) {
      toast.error('Could not bring over Sokgi 1', { description: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    setStatus(null);
    void backend.dismissLegacyImport();
  };

  const parts = [
    status.sessions > 0 && `${status.sessions} session${status.sessions === 1 ? '' : 's'}`,
    status.models > 0 && `${status.models} model${status.models === 1 ? '' : 's'}`,
  ].filter(Boolean);

  return (
    <div className="legacy-banner" role="region" aria-label="Bring over Sokgi 1">
      <ArrowDownToLine size={16} strokeWidth={1.7} className="legacy-banner-icon" />
      <div className="legacy-banner-text">
        <strong>Bring over Sokgi 1?</strong>
        <span>
          Found {parts.join(' and ') || 'your settings'}. Sessions and audio are copied; models are
          moved so they don't take space twice.
        </span>
      </div>
      <button type="button" className="primary-btn legacy-banner-btn" onClick={run} disabled={busy}>
        {busy ? 'Bringing over…' : 'Bring over'}
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={dismiss}
        disabled={busy}
        aria-label="Not now"
        title="Not now (you can do this later from Settings)"
      >
        <X size={15} strokeWidth={1.7} />
      </button>
    </div>
  );
}
