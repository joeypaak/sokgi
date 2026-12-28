import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { MOCK_MODELS } from '../demo/sessions';
import { engineOf, members, modelForDisplay, selectable } from '../domain/models';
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

  // A single install action can span two native downloads. Keep the progress
  // and cancellation target stable even if the selected language changes.
  const jobs = useRef(new Map<string, {
    ids: string[]; active: string; done: number; total: number; cancelled: boolean;
  }>());

  function show(ids: string[], status: string, percent = 0) {
    setDownloads((prev) => {
      const next = { ...prev };
      for (const modelId of ids) {
        next[modelId] = { modelId, downloadedBytes: 0, totalBytes: null, percent, status };
      }
      return next;
    });
  }

  useBackendEvent(backend.onModelDownloadProgress, (progress) => {
    const engine = engineOf(progress.modelId);
    if (engine) {
      const job = jobs.current.get(engine);
      if (job?.active === progress.modelId && progress.status === 'downloading') {
        show(job.ids, 'downloading', (job.done * 100 + progress.percent) / job.total);
      }
      return;
    }
    setDownloads((prev) => ({ ...prev, [progress.modelId]: progress }));
    if (progress.status === 'completed' || progress.status === 'cancelled') {
      backend.listModels().then(setModels).catch(() => {});
    }
  });

  /** quiet: without a message when it is done. Returns whether it worked. */
  const download = async (id: string, { quant, quiet }: { quant?: string; quiet?: boolean } = {}) => {
    const engine = engineOf(id);
    const key = engine ?? id;
    if (!native || jobs.current.has(key)) return false;
    const group = members(models, id);
    // The first completed download may become the default on a fresh install.
    const pending = engine
      ? group.filter((p) => !p.installed).map((p) => p.id).sort((a, b) => Number(b === id) - Number(a === id))
      : [id];
    const switching = !engine && group.some((p) => p.installed);
    const job = {
      ids: engine ? group.map((p) => p.id) : [id],
      active: id, done: 0, total: pending.length, cancelled: false,
    };
    jobs.current.set(key, job);
    show(job.ids, 'downloading');
    try {
      for (const pack of pending) {
        job.active = pack;
        await backend.downloadModel(pack, engine ? undefined : quant);
        job.done++;
        if (job.cancelled) break;
      }
      const updated = await backend.listModels();
      setModels(updated);
      show(job.ids, job.cancelled ? 'cancelled' : 'completed', 100);
      if (job.cancelled) return false;
      // A speech model is usable immediately. Fetch the speaker model separately
      // so its download cannot delay or fail the user's transcription.
      if (updated.some((m) => m.id === id && transcribes(m) && m.installed) &&
          updated.some((m) => m.isSpeakers && !m.installed)) {
        void download(SPEAKER_MODEL_ID, { quiet: true });
      }
      if (!quiet) toast.success(switching ? t('Model quality switched') : t('Model downloaded'));
      return true;
    } catch (err) {
      if (engine) await backend.listModels().then(setModels).catch(() => {});
      const cancelled = job.cancelled || String(err).includes('context canceled');
      show(job.ids, cancelled ? 'cancelled' : 'failed');
      if (!cancelled) showError(err);
      return false;
    } finally {
      jobs.current.delete(key);
    }
  };

  const remove = async (id: string) => {
    if (!native) return;
    try {
      for (const pack of members(models, id)) {
        if (pack.installed && !pack.system) await backend.deleteModel(pack.id);
      }
    } catch (err) {
      showError(err);
    } finally {
      await backend.listModels().then(setModels).catch(showError);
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

  /** Retry on demand for older installations or an interrupted download. */
  const downloadSpeakerModel = () => {
    const downloading = downloads[SPEAKER_MODEL_ID]?.status === 'downloading';
    if (!native || canRecognizeSpeakers || downloading) return;
    toast(t('Downloading the speaker model (104 MB)…'));
    void download(SPEAKER_MODEL_ID);
  };

  return {
    all: models.map((m) => modelForDisplay(m, t)),
    setModels,
    downloads,
    hasInstalledModel: models.some((m) => selectable(m) && m.installed),
    canRecognizeSpeakers,
    download,
    downloadSpeakerModel,
    cancelDownload: (id: string) => {
      const job = jobs.current.get(engineOf(id) ?? id);
      if (job) job.cancelled = true;
      if (native) void backend.cancelModelDownload(job?.active ?? id);
    },
    remove,
    openPage,
  };
}
