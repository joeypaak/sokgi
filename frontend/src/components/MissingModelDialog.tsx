import { Dialog } from '@base-ui/react/dialog';
import { Download } from 'lucide-react';
import { MODEL_CAUTION, formatBytes, type ModelInfo } from '../domain/session';
import { t } from '../i18n';
import { platform } from '../platform';

interface MissingModelDialogProps {
  open: boolean;
  forRecording: boolean;
  needsConsent: boolean;
  arrived: boolean;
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
  forRecording,
  needsConsent,
  arrived,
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
  const ready = arrived && needsConsent;
  const waiting = downloading && !needsConsent;

  const description = () => {
    if (ready || (downloading && needsConsent)) {
      return t('Recording won’t start until you choose a model.');
    }
    if (downloading) {
      return forRecording
        ? t('Recording starts when the download finishes. Close this window to keep downloading without recording.')
        : t('Sokgi goes on by itself when the download is done. You can also close this and do something else.');
    }
    if (model.system) return t(model.description);
    const quant = model.quants[0];
    return t('This model isn’t on your {device} yet. Download size: {size}.', {
      device: platform.device,
      size: quant ? formatBytes(quant.sizeBytes) : `${model.approxSizeMb} MB`,
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-scrim" />
        <Dialog.Popup className="modal-panel question-dialog-popup">
          <Dialog.Title className="question-title">
            {ready ? t('{model} is ready', { model: model.name }) : downloading
              ? t('Downloading {model}', { model: model.name })
              : t('Download {model}?', { model: model.name })}
          </Dialog.Title>
          <Dialog.Description className="question-text">
            {description()}
            {!ready && !downloading && forRecording && <> {t('Recording won’t start until you choose a model.')}</>}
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
            {waiting ? (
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
                  {!ready && !downloading && <Download size={13} strokeWidth={1.7} />}
                  <span>{ready ? t('Record') : downloading ? t('Record when ready') : t('Download')}</span>
                </button>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
