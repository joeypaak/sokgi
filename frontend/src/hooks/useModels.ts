import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MOCK_MODELS } from '../demo/sessions';
import { transcribes, type DownloadProgress, type ModelInfo } from '../domain/session';
import { SPEAKER_MODEL_ID } from '../domain/speakers';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { saves } from '../lib/saves';
import { showError } from '../lib/errors';
import { useBackendEvent } from './useBackendEvent';

/** The speech models: which there are, and downloading and deleting them. */
export function useModels(device: string) {
  const native = isNative();
  const [models, setModels] = useState<ModelInfo[]>(native ? [] : MOCK_MODELS);
  const [downloads, setDownloads] = useState<Record<string, DownloadProgress>>({});

  // Other applications can release memory or install system languages.
  useEffect(() => {
    if (!native) return;
    let active = true;
    const refresh = () => void saves.readCurrent(backend.listModels)
      .then((list) => { if (active) setModels(list); }).catch(() => {});
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
    };
  }, [native, device]);

  useBackendEvent(backend.onModelDownloadProgress, (progress) => {
    setDownloads((prev) => ({ ...prev, [progress.modelId]: progress }));
    if (progress.status === 'completed' || progress.status === 'cancelled') {
      backend.listModels().then(setModels).catch(() => {});
    }
  });

  /** quiet: without a message when it is done. Returns whether it worked. */
  const download = async (id: string, { quant, quiet }: { quant?: string; quiet?: boolean } = {}) => {
    if (!native) return false;
    const switching = models.some((m) => m.id === id && m.installed);
    const show = (status: string) =>
      setDownloads((prev) => ({
        ...prev,
        [id]: { modelId: id, downloadedBytes: 0, totalBytes: null, percent: 0, status },
      }));
    show('downloading'); // Until Go reports, which takes a moment.
    try {
      await backend.downloadModel(id, quant);
      setModels(await backend.listModels());
      if (!quiet) toast.success(switching ? t('Model quality switched') : t('Model downloaded'));
      return true;
    } catch (err) {
      if (models.find((m) => m.id === id)?.system) {
        void backend.listModels().then(setModels).catch(() => {});
      }
      const cancelled = String(err).includes('context canceled'); // Go's words for it.
      show(cancelled ? 'cancelled' : 'failed');
      if (!cancelled) showError(err);
      return false;
    }
  };

  const remove = async (id: string) => {
    if (!native) return;
    try {
      await backend.deleteModel(id);
      setModels(await backend.listModels());
    } catch (err) {
      showError(err);
    }
  };

  const openPage = (id: string, page: 'original' | 'gguf') => {
    if (native) {
      void backend.openModelPage(id, page).catch(showError);
      return;
    }
    const source = models.find((m) => m.id === id)?.source;
    const url = page === 'original' ? source?.originalUrl : source?.ggufUrl;
    if (url) window.open(url, '_blank', 'noopener');
  };

  const canRecognizeSpeakers = models.some((m) => m.isSpeakers && m.installed);

  /** Speakers need a model of their own. Fetches it the first time. */
  const downloadSpeakerModel = () => {
    const downloading = downloads[SPEAKER_MODEL_ID]?.status === 'downloading';
    if (!native || canRecognizeSpeakers || downloading) return;
    toast(t('Downloading the speaker model (104 MB)…'));
    void download(SPEAKER_MODEL_ID);
  };

  return {
    all: models.map((m) => m.language
      ? { ...m, name: `${m.name.split(' · ')[0]} · ${t(m.language)}` }
      : m.caution && m.recommended ? { ...m, recommended: false } : m),
    setModels,
    downloads,
    hasInstalledModel: models.some((m) => transcribes(m) && m.installed),
    canRecognizeSpeakers,
    download,
    downloadSpeakerModel,
    cancelDownload: (id: string) => {
      if (native) void backend.cancelModelDownload(id);
    },
    remove,
    openPage,
  };
}
