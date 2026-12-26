import { toast } from 'sonner';
import { t } from '../i18n';

export const engineBusy = (err: unknown) => String(err).includes('Sokgi is still recording or transcribing');

/** Shows an error in a corner of the window. Fits a promise: .catch(showError) */
export function showError(err: unknown) {
  toast.error(engineBusy(err) ? t('Finish recording or transcribing first') : String(err));
}
