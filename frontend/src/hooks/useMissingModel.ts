import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { MODEL_CAUTION, transcribes, type ModelInfo, type Session } from '../domain/session';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { saves } from '../lib/saves';
import { usePopup } from '../lib/popups';
import type { useModels } from './useModels';
import type { Sessions } from './useSessions';

/** What to do once it is clear which model to use. */
export interface ModelTask {
  /** For the button that starts it later. */
  label: string;
  run: (model: string) => void;
}

interface Question {
  model: ModelInfo;
  /** An installed model that could do it instead. */
  other: ModelInfo | null;
  task: ModelTask;
}

interface MissingModelOptions {
  models: ReturnType<typeof useModels>;
  defaultModel: string;
  sessions: Sessions;
}

/**
 * A model can be chosen without being on the computer. This asks what to do
 * then, so that Sokgi never quietly takes another one.
 */
export function useMissingModel({ models, defaultModel, sessions }: MissingModelOptions) {
  // It stays set after closing: the window still shows it while it fades out.
  const [question, setQuestion] = useState<Question | null>(null);
  const asking = useRef(false);
  const done = useRef<Question | null>(null);
  const [open, setOpen] = usePopup({
    id: 'missingModel',
    onClose: () => {
      asking.current = false;
    },
  });

  const installed = models.all.filter((m) => transcribes(m) && m.installed);
  const find = (id: string) => {
    const wanted = models.all.find((m) => m.id === id && transcribes(m));
    const suitable = installed.filter((m) => !wanted || !m.language || m.language === wanted.language);
    const other = suitable.find((m) => m.id === defaultModel) ?? suitable[0] ?? null;
    return { wanted, other };
  };

  /** Runs the task with this model, and asks first if it isn't there. */
  const withModel = (id: string, task: ModelTask) => {
    const { wanted, other } = find(id);
    if (wanted && !wanted.installed) {
      asking.current = true;
      setQuestion({ model: wanted, other, task });
      setOpen(true);
    } else {
      // A model that Sokgi doesn't know any more can't be downloaded either.
      if ((wanted ?? other)?.caution) toast.warning(t(MODEL_CAUTION));
      task.run(wanted ? id : (other?.id ?? id));
    }
  };

  /**
   * For a recording, which can't wait for an answer: what is said in the
   * meantime would be lost. Takes another model, and says so.
   */
  const replaceIn = async (session: Session) => {
    const { wanted, other } = find(session.model);
    if ((wanted?.installed ? wanted : other)?.caution) toast.warning(t(MODEL_CAUTION));
    if (!isNative() || !wanted || wanted.installed || !other) return;
    sessions.update(session.id, { model: other.id });
    await saves.run(() => backend.updateSessionMeta(session.id, { model: other.id }));
    const downloading = models.downloads[wanted.id]?.status === 'downloading';
    toast(t('{model} isn’t downloaded. Using {other}.', { model: wanted.name, other: other.name }), {
      duration: 8000,
      action: downloading
        ? undefined
        : { label: t('Download'), onClick: () => void models.download(wanted.id) },
    });
  };

  const download = async () => {
    if (!question) return;
    const { model, task } = question;
    const ok = await models.download(model.id, { quiet: true });
    // If the window is still open, the effect below goes on.
    if (!ok || asking.current || done.current === question) return;
    // Closed: it may be much later, so don't start anything unasked.
    toast.success(t('{model} is ready', { model: model.name }), {
      duration: Infinity,
      action: { label: task.label, onClick: () => task.run(model.id) },
    });
  };

  // The model is there now, and the user has waited for it.
  const arrived = open && question !== null && installed.some((m) => m.id === question.model.id);
  useEffect(() => {
    if (!arrived || done.current === question) return;
    done.current = question;
    setOpen(false);
    question.task.run(question.model.id);
  }, [arrived, question, setOpen]);

  const progress = question && models.downloads[question.model.id];

  return {
    withModel,
    replaceIn,
    dialog: {
      open,
      onOpenChange: setOpen,
      model: question?.model ?? null,
      other: question?.other ?? null,
      /** null while nothing is downloading. */
      percent: progress?.status === 'downloading' ? progress.percent : null,
      onDownload: () => void download(),
      onCancelDownload: () => question && models.cancelDownload(question.model.id),
      onUseOther: () => {
        setOpen(false);
        if (question?.other) question.task.run(question.other.id);
      },
    },
  };
}
