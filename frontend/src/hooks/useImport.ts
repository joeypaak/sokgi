import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { isSupportedAudioPath } from '../domain/audio';
import type { AppSettings, Session, TranscribeOptions } from '../domain/session';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { engineBusy, showError } from '../lib/errors';
import { saves } from '../lib/saves';
import { useBackendEvent } from './useBackendEvent';
import type { ModelTask } from './useMissingModel';

interface ImportOptions {
  settings: AppSettings;
  /** The Import screen shows, so dropped files are for us. */
  isOpen: boolean;
  /** Asks first if the model isn't downloaded. */
  withModel: (model: string, task: ModelTask) => void;
  /** Before the first file. */
  onStart: () => void;
  onCreated: (session: Session) => void;
  /** After the last file: the newest session. */
  onDone: (session: Session) => void;
}

/** Turns audio files into sessions, one after the other. */
export function useImport({ settings, isOpen, withModel, onStart, onCreated, onDone }: ImportOptions) {
  const native = isNative();
  const [progress, setProgress] = useState<{
    filename: string;
    percent: number;
    stage: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  // Refs, because transcribe goes on for a while and has to see them change.
  const running = useRef(false);
  const cancelled = useRef(false);

  // The defaults from Settings, except for what was changed on the Import screen.
  const [changed, setChanged] = useState<Partial<TranscribeOptions>>({});
  const options: TranscribeOptions = {
    model: settings.defaultModel,
    language: settings.defaultLanguage,
    transcriptMode: settings.defaultTranscriptMode,
    conversation: settings.defaultConversation,
    ...changed,
  };

  const transcribe = async (paths: string[]) => {
    if (running.current || paths.length === 0) return;

    const { importExtensions } = await backend.getAppInfo();
    const supported = paths.filter((path) => isSupportedAudioPath(path, importExtensions));
    if (supported.length === 0) {
      showError(
        t('Unsupported audio format. Supported formats: {formats}.', {
          formats: importExtensions.join(', ').toUpperCase(),
        }),
      );
      return;
    }
    const skipped = paths.length - supported.length;
    if (skipped > 0) toast.warning(t('Skipped {n} unsupported files.', { n: skipped }));

    withModel(options.model, {
      label: t('Import Audio'),
      run: (model) => void start(supported, model),
    });
  };

  const start = async (paths: string[], model: string) => {
    if (running.current) return; // Another import began in the meantime.
    running.current = true;
    cancelled.current = false;
    setBusy(true);
    setStopping(false);
    onStart();

    let newest: Session | null = null;
    await saves.idle();
    for (const path of paths) {
      if (cancelled.current) break;
      try {
        newest = await backend.transcribeAudioFile(path, { ...options, model });
        onCreated(newest);
        if (!newest.audioPath) {
          toast.error(t('Transcript saved without audio. Keep the original file.'), {
            description: newest.title,
            duration: Infinity,
            closeButton: true,
          });
        }
      } catch (err) {
        if (String(err).includes('Cancelled')) cancelled.current = true;
        if (!cancelled.current) showError(err);
        if (engineBusy(err)) break;
      }
    }
    if (cancelled.current) toast(t('Import stopped'));
    if (newest) onDone(newest);

    running.current = false;
    cancelled.current = false;
    setBusy(false);
    setStopping(false);
    setProgress(null);
  };

  useBackendEvent(backend.onImportProgress, (ev) => setProgress(ev.percent >= 100 ? null : ev));

  // Files dropped on the Import view (marked data-file-drop-target). The hover
  // highlight is pure CSS: Wails adds the class "file-drop-target-active" while
  // a file is over it.
  useBackendEvent(backend.onFilesDropped, (paths) => {
    if (isOpen) void transcribe(paths).catch(showError);
  });

  return {
    options,
    changeOptions: (patch: Partial<TranscribeOptions>) =>
      setChanged((prev) => ({ ...prev, ...patch })),
    progress,
    busy,
    stopping,
    pickFiles: () => void backend.pickAudioFiles().then(transcribe).catch(showError),
    cancel: () => {
      cancelled.current = true;
      setStopping(true);
      if (native) void backend.cancelImportTranscription().catch(() => {});
    },
  };
}
