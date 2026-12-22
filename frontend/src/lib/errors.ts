import { toast } from 'sonner';

/** Shows an error in a corner of the window. Fits a promise: .catch(showError) */
export function showError(err: unknown) {
  toast.error(String(err));
}
