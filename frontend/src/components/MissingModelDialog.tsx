import { Dialog } from '@base-ui/react/dialog';
import { Download } from 'lucide-react';
import { MODEL_CAUTION, formatBytes, type ModelInfo } from '../domain/session';
import { t } from '../i18n';
import { platform } from '../platform';

interface MissingModelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: ModelInfo | null;
  /** An installed model that could be used instead. */
  other: ModelInfo | null;
  /** How far the download is, or null. */
  percent: number | null;
  onDownload: () => void;
  onCancelDownload: () => void;
  onUseOther: () => void;
}

/** Asks whether to download the chosen model. Shows the download after that. */
export function MissingModelDialog({
  open,
  onOpenChange,
  model,
  other,
  percent,
  onDownload,
  onCancelDownload,
  onUseOther,
}: MissingModelDialogProps) {
  if (!model) return null;
  const downloading = percent !== null;

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-scrim" />
        <Dialog.Popup className="modal-panel question-dialog-popup">
          <Dialog.Title className="question-title">
            {downloading
              ? t('Downloading {model}', { model: model.name })
              : t('Download {model}?', { model: model.name })}
          </Dialog.Title>
          <Dialog.Description className="question-text">
            {downloading
              ? t('Sokgi goes on by itself when the download is done. You can also close this and do something else.')
              : model.system ? t(model.description) : t('This model isn’t on your {device} yet. Download size: {size}.', {
                  device: platform.device,
                  size: model.quants[0] ? formatBytes(model.quants[0].sizeBytes) : `${model.approxSizeMb} MB`,
                })}
            {!downloading && model.caution && <strong> {t(MODEL_CAUTION)}</strong>}
          </Dialog.Description>

          {downloading && !model.system && (
            <div className="question-progress">
              <div className="import-progress-bar">
                <div className="import-progress-fill" style={{ width: `${percent}%` }} />
              </div>
              <span>{Math.round(percent)}%</span>
            </div>
          )}

          <div className="question-buttons">
            {downloading ? (
              <>
                <button type="button" className="dock-pill-btn" onClick={onCancelDownload}>
                  {t('Cancel download')}
                </button>
                <Dialog.Close className="primary-btn">{t('Close')}</Dialog.Close>
              </>
            ) : (
              <>
                <Dialog.Close className="dock-pill-btn">{t('Cancel')}</Dialog.Close>
                {other && (
                  <button type="button" className="dock-pill-btn" onClick={onUseOther}>
                    {t('Use {model}', { model: other.name })}
                  </button>
                )}
                <button type="button" className="primary-btn" onClick={onDownload}>
                  <Download size={13} strokeWidth={1.7} />
                  <span>{t('Download')}</span>
                </button>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
