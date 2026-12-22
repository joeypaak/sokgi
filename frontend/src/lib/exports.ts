// Saves copies of a transcript or a recording outside Sokgi.
//
// Go does the saving: the app's window can't download files like a browser
// does. A click on such a link does nothing there, without any error.
import type { Session } from '../domain/session';
import { toast } from 'sonner';
import { t } from '../i18n';
import { platform } from '../platform';
import { backend, isNative } from './backend';
import { showError } from './errors';

/** Runs an export and says what came of it. save returns the new file's path. */
async function report(save: () => Promise<string>) {
  try {
    const path = await save();
    if (!path) return; // the save window was closed
    toast.success(t('Exported {name}', { name: path.split(/[\\/]/).pop()! }), {
      action: {
        label: t('Show in {app}', { app: platform.fileManager }),
        onClick: () => void backend.showExport(path).catch(showError),
      },
    });
  } catch (err) {
    toast.error(t('Could not save the file. Check the download location in Settings.'), {
      description: String(err),
    });
  }
}

export async function exportText(session: Session, ext: 'md' | 'srt', text: string) {
  if (isNative()) return report(() => backend.exportText(session.title, ext, text));

  // `bun run dev` without Go: this is a browser, so a link works.
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  link.download = `${session.title}.${ext}`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function exportAudio(session: Session) {
  if (isNative()) await report(() => backend.exportAudio(session.id));
}
