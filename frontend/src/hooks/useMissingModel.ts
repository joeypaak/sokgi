import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { bundle, members, modelOptions } from '../domain/models';
import { MODEL_CAUTION, type ModelInfo, type Session } from '../domain/session';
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
  task: ModelTask | null; // Recording waits for the choice in prepareRecording.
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
  const recording = useRef<((id: string | null) => void) | null>(null);
  const [waiting, setWaiting] = useState<Question | null>(null);
  const asking = useRef(false);
  const done = useRef<Question | null>(null);
  const [open, setOpen] = usePopup({
    id: 'missingModel',
    onClose: () => {
      asking.current = false;
      recording.current?.(null);
      recording.current = null;
    },
  });

  const find = (id: string) => modelOptions(models.all, id, defaultModel);

  /** Runs the task with this model, and asks first if it isn't there. */
  const withModel = (id: string, task: ModelTask) => {
    const { wanted, other } = find(id);
    if (wanted && !wanted.installed) {
      asking.current = true;
      setQuestion({ model: bundle(members(models.all, id), wanted), other, task });
      setOpen(true);
    } else {
      // A model that Sokgi doesn't know any more can't be downloaded either.
      if ((wanted ?? other)?.caution) toast.warning(t(MODEL_CAUTION));
      task.run(wanted ? id : (other?.id ?? id));
    }
  };

  // All recording entry points wait here, including the global shortcut.
  // Dismissing the dialog releases the pending start, even during a download.
  const prepareRecording = async (session: Session): Promise<boolean> => {
    const { wanted, other } = find(session.model);
    if (!wanted || wanted.installed) {
      if (wanted?.caution) toast.warning(t(MODEL_CAUTION));
      return true;
    }
    const chosen = await new Promise<string | null>((resolve) => {
      recording.current = resolve;
      asking.current = true;
      setQuestion({ model: bundle(members(models.all, wanted.id), wanted), other, task: null });
      setOpen(true);
    });
    if (!chosen) return false;
    if (chosen === wanted.id) return true;
    if (other?.caution) toast.warning(t(MODEL_CAUTION));
    const patch = { model: chosen };
    if (isNative()) await saves.run(() => backend.updateSessionMeta(session.id, patch));
    sessions.update(session.id, patch);
    return true;
  };

  const accept = (choice: Question, id: string) => {
    if (!asking.current || done.current === choice) return;
    done.current = choice;
    recording.current?.(id);
    recording.current = null;
    setOpen(false);
    choice.task?.run(id);
  };

  const download = async () => {
    if (!question) return;
    const { model, task } = question;
    if (!task) {
      if (arrived) return accept(question, model.id);
      setWaiting(question);
      if (progress?.status === 'downloading') return;
    }
    const ok = await models.download(model.id, { quiet: true });
    // If the window is still open, the effect below goes on.
    if (!task || !ok || asking.current || done.current === question) return;
    // Closed: it may be much later, so don't start anything unasked.
    toast.success(t('{model} is ready', { model: model.name }), {
      duration: Infinity,
      action: { label: task.label, onClick: () => task.run(model.id) },
    });
  };

  // The model is there now, and the user has waited for it.
  const required = question ? members(models.all, question.model.id) : [];
  const arrived = open && required.length > 0 && required.every((m) => m.installed);
  const forRecording = question?.task === null;
  // A background install must never turn the microphone on by itself.
  const needsConsent = forRecording && waiting !== question;
  useEffect(() => {
    if (!question || needsConsent || !arrived || done.current === question) return;
    accept(question, question.model.id);
  }, [arrived, question, needsConsent, setOpen]);

  const progress = question && models.downloads[question.model.id];

  return {
    withModel,
    prepareRecording,
    dialog: {
      open,
      forRecording,
      needsConsent,
      arrived,
      onOpenChange: setOpen,
      model: question?.model ?? null,
      other: question?.other ?? null,
      /** null while nothing is downloading. */
      percent: progress?.status === 'downloading' ? progress.percent : null,
      onDownload: () => void download(),
      onCancelDownload: () => {
        if (forRecording) setOpen(false);
        if (question) models.cancelDownload(question.model.id);
      },
      onUseOther: () => {
        if (question?.other) accept(question, question.other.id);
      },
    },
  };
}
