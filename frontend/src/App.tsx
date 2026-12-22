import { resolveLocale, setLocale, t, useT } from './i18n';
import { platform } from './platform';
import { isSupportedAudioPath } from '@sokgi/shared/audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { FileAudio } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { BottomDock } from './components/BottomDock';
import type { RecordingChange } from './components/RecordButton';
import { pushPeaks } from './components/LiveWaveform';
import { RightSidebar } from './components/RightSidebar';
import { SearchModal } from './components/SearchModal';
import { SettingsModal, type SettingsTab } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SessionSettings } from './components/SessionSettings';
import { TopBar } from './components/TopBar';
import { TranscriptView } from './components/TranscriptView';
import { ImportAudioView } from './components/ImportAudioView';
import {
  DEFAULT_SETTINGS,
  GENERAL_DEMO_LINES,
  HARRY_POTTER_DEMO_LINES,
  INITIAL_SESSIONS,
  MOCK_MODELS,
} from './data/mockSessions';
import { backend, isNative, type LiveDraft } from './lib/backend';
import { applyMotion, useLinger } from './lib/motion';
import { usePeek } from './lib/peek';
import { closePopups, isPopupOpen, showPopup, togglePopup, usePopup } from './lib/popups';
import { startMouseLight } from './lib/mouseLight';
import { switchTheme } from './lib/theme';
import { useUpdater } from './lib/useUpdater';
import type {
  AppMode,
  AppSettings,
  AudioSource,
  DownloadProgress,
  LocalModel,
  ModelInfo,
  Session,
  TranscriptMode,
  TranscriptSegment,
} from '@sokgi/shared/session';
import { transcribes } from '@sokgi/shared/session';
import { person, SPEAKER_MODEL_ID } from '@sokgi/shared/speakers';

const PLAYBACK_RATES = [1, 1.5, 2] as const;
// The top bar's left half shares this width. The macOS window buttons, the
// sidebar toggle and back/forward need 193px, so don't go below that.
const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_DEFAULT_WIDTH = 264;
const SIDEBAR_MAX_WIDTH = 440;
const SIDEBAR_WIDTH_KEY = 'sokgi:sidebar-width';
/** Before another session shows: close the menus and panels of this one. */
const closePagePopups = () => closePopups({ keep: ['settings', 'search'] });

// Narrower than this, a docked side panel leaves too little room for the text.
const COMPACT_WINDOW = '(width < 880px)';

function loadSavedSidebarWidth(): number {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed)) {
      return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, parsed));
    }
  } catch {
    // ignore storage errors
  }
  return SIDEBAR_DEFAULT_WIDTH;
}

export function App() {
  useT();
  const native = isNative();

  const [sessions, setSessions] = useState<Session[]>(
    native ? [] : INITIAL_SESSIONS,
  );
  const [activeLiveSessionId, setActiveLiveSessionId] = useState<string>(
    native ? '' : 'harry-potter',
  );
  const [activeImportSessionId, setActiveImportSessionId] = useState<string | null>(
    null,
  );
  const [navHistory, setNavHistory] = useState<{
    entries: Array<{ mode: AppMode; sessionId: string | null }>;
    index: number;
  }>({
    entries: native ? [] : [{ mode: 'live', sessionId: 'harry-potter' }],
    index: native ? -1 : 0,
  });

  const [mode, setMode] = useState<AppMode>('live');
  const [isCompactWindow, setIsCompactWindow] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia(COMPACT_WINDOW).matches,
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(!isCompactWindow);
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(false);
  const {
    peeking: sidebarPeek,
    enter: enterSidebarPeek,
    leave: leaveSidebarPeek,
    close: closeSidebarPeek,
  } = usePeek(!sidebarOpen);
  const {
    peeking: rightPeek,
    enter: enterRightPeek,
    leave: leaveRightPeek,
    close: closeRightPeek,
  } = usePeek(isCompactWindow);
  const [openedFromPeek, setOpenedFromPeek] = useState<boolean>(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(loadSavedSidebarWidth);
  const [isResizingSidebar, setIsResizingSidebar] = useState<boolean>(false);
  const panelsOpenRef = useRef({ left: true, right: false });
  panelsOpenRef.current = { left: sidebarOpen, right: rightSidebarOpen };
  const panelsBeforeCompactRef = useRef({ left: true, right: false });
  // Closed panels stay a moment longer, so you can see them slide away.
  const showSidebar = useLinger(sidebarOpen || sidebarPeek);
  const showRightSidebar = useLinger(rightSidebarOpen || rightPeek);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState<boolean>(false);
  const [models, setModels] = useState<ModelInfo[]>(native ? [] : MOCK_MODELS);
  const [downloads, setDownloads] = useState<Record<string, DownloadProgress>>({});
  const [importProgress, setImportProgress] = useState<{
    filename: string;
    percent: number;
    stage: string;
  } | null>(null);
  const [isDraggingImport, setIsDraggingImport] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isStoppingImport, setIsStoppingImport] = useState<boolean>(false);
  const [importModelOverride, setImportModelOverride] = useState<LocalModel | null>(
    null,
  );
  const [importLanguageOverride, setImportLanguageOverride] = useState<string | null>(
    null,
  );
  const [importTranscriptModeOverride, setImportTranscriptModeOverride] =
    useState<TranscriptMode | null>(null);
  const [importConversationOverride, setImportConversationOverride] = useState<boolean | null>(null);
  const importingRef = useRef<boolean>(false);
  const importCancelledRef = useRef<boolean>(false);
  const [isRetranscribing, setIsRetranscribing] = useState<boolean>(false);

  const importModel = importModelOverride ?? settings.defaultModel;
  const importLanguage = importLanguageOverride ?? settings.defaultLanguage;
  const importTranscriptMode =
    importTranscriptModeOverride ?? settings.defaultTranscriptMode;
  const importConversation = importConversationOverride ?? settings.defaultConversation;

  const showError = useCallback((err: unknown) => {
    toast.error(String(err));
  }, []);

  const [settingsOpen, setSettingsOpen] = usePopup({ id: 'settings' });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [searchOpen, setSearchOpen] = usePopup({ id: 'search' });

  // Recording state (can run in background on any session)
  const [recordingSessionId, setRecordingSessionId] = useState<string | null>(null);
  const [recordingChange, setRecordingChange] = useState<RecordingChange | null>(null);
  const recordingChangeRef = useRef<RecordingChange | null>(null);
  const [liveDraft, setLiveDraft] = useState<LiveDraft | null>(null);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState<number>(0);
  const [recordingLevel, setRecordingLevel] = useState<number>(0);
  const [audioVersion, setAudioVersion] = useState<number>(0);

  // Audio playback state for saved session audio
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  // Mock browser-only streaming refs
  const demoStateRef = useRef({ lineIndex: 0, wordIndex: 0 });
  const liveTextRef = useRef('');
  const liveTimestampRef = useRef(0);

  const liveSessions = useMemo(
    () => sessions.filter((s) => s.kind !== 'import'),
    [sessions],
  );

  const importSessions = useMemo(
    () => sessions.filter((s) => s.kind === 'import'),
    [sessions],
  );

  const visibleSessions = mode === 'import' ? importSessions : liveSessions;

  const activeLiveSession = useMemo(
    () =>
      liveSessions.find((s) => s.id === activeLiveSessionId) ??
      liveSessions[0] ??
      null,
    [liveSessions, activeLiveSessionId],
  );

  const activeImportSession = useMemo(
    () =>
      activeImportSessionId
        ? importSessions.find((s) => s.id === activeImportSessionId) ?? null
        : null,
    [importSessions, activeImportSessionId],
  );

  const activeSession = mode === 'import' ? activeImportSession : activeLiveSession;

  const recordingSession = useMemo(
    () =>
      recordingSessionId
        ? sessions.find((s) => s.id === recordingSessionId) ?? null
        : null,
    [sessions, recordingSessionId],
  );

  const hasInstalledModel = useMemo(
    () => models.some((m) => transcribes(m) && m.installed),
    [models],
  );

  const canRecognizeSpeakers = models.some((m) => m.isSpeakers && m.installed);
  const speakerDownload = downloads[SPEAKER_MODEL_ID];

  // Speakers are recognized while transcribing. This is for lines that are
  // older than that: someone turned it on later, or the model wasn't there yet.
  const [findingSpeakers, setFindingSpeakers] = useState<string | null>(null);
  const triedSpeakersRef = useRef<Set<string>>(new Set());
  const needsSpeakers =
    native &&
    canRecognizeSpeakers &&
    activeSession?.conversation &&
    activeSession.audioPath &&
    activeSession.id !== recordingSessionId &&
    activeSession.segments.length > 0 &&
    !activeSession.segments.some((s) => s.speaker)
      ? activeSession.id
      : null;
  useEffect(() => {
    if (!needsSpeakers || triedSpeakersRef.current.has(needsSpeakers)) return;
    const id = needsSpeakers;
    triedSpeakersRef.current.add(id); // Once is enough if nobody is found.
    setFindingSpeakers(id);
    backend
      .recognizeSpeakers(id)
      .then(({ segments }) => {
        const found = new Map(segments.map((s) => [s.id, s.speaker]));
        setSessions((prev) =>
          prev.map((s) =>
            s.id === id
              ? {
                  ...s,
                  segments: s.segments.map((seg) => ({
                    ...seg,
                    speaker: seg.speaker ?? found.get(seg.id),
                  })),
                }
              : s,
          ),
        );
      })
      .catch(showError)
      .finally(() => setFindingSpeakers((now) => (now === id ? null : now)));
  }, [needsSpeakers, showError]);

  const speakerStatus = (sessionId: string | null, on: boolean): string | null => {
    if (!on || !native) return null;
    if (speakerDownload?.status === 'downloading') {
      return t('Downloading the speaker model… {percent}%', {
        percent: Math.round(speakerDownload.percent),
      });
    }
    if (!canRecognizeSpeakers) return t("The speaker model isn't downloaded yet.");
    if (sessionId && findingSpeakers === sessionId) return t('Finding out who speaks…');
    return null;
  };

  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'dark' | 'light' =
    settings.theme === 'system' ? systemTheme : settings.theme;

  // Follow the UI language setting ("system" = the OS language).
  useEffect(() => {
    setLocale(resolveLocale(settings.uiLanguage));
  }, [settings.uiLanguage]);

  // Sync theme to document root. The colors glide, but not while the app is
  // starting and the saved theme has only just been read.
  const canGlide = useRef(false);
  useEffect(() => {
    switchTheme(resolvedTheme, canGlide.current);
    canGlide.current = settingsLoaded || !native;
  }, [resolvedTheme, settingsLoaded, native]);

  // Sync the design too. Soft 3D also needs the light that follows the mouse;
  // React calls the returned function to stop it when the design changes.
  useEffect(() => {
    document.documentElement.setAttribute('data-design', settings.design);
    if (settings.design === 'soft') return startMouseLight();
  }, [settings.design]);

  useEffect(() => {
    document.documentElement.setAttribute('data-layout', settings.layout);
  }, [settings.layout]);

  useEffect(() => applyMotion(settings.animations), [settings.animations]);

  // In a small window the side panels only float. The ones that were open come
  // back when the window is wide enough again.
  useEffect(() => {
    const mql = window.matchMedia(COMPACT_WINDOW);
    const handleChange = (e: MediaQueryListEvent) => {
      setIsCompactWindow(e.matches);
      closeSidebarPeek();
      closeRightPeek();
      if (e.matches) {
        panelsBeforeCompactRef.current = panelsOpenRef.current;
        setSidebarOpen(false);
        setRightSidebarOpen(false);
      } else {
        setSidebarOpen(panelsBeforeCompactRef.current.left);
        setRightSidebarOpen(panelsBeforeCompactRef.current.right);
      }
    };
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, [closeSidebarPeek, closeRightPeek]);

  const handleToggleSidebar = useCallback(() => {
    if (isCompactWindow) return;
    setOpenedFromPeek(sidebarPeek);
    closeSidebarPeek();
    setSidebarOpen((v) => !v);
  }, [closeSidebarPeek, isCompactWindow, sidebarPeek]);

  const handleToggleRightSidebar = useCallback(() => {
    if (isCompactWindow) return;
    setRightSidebarOpen((v) => !v);
  }, [isCompactWindow]);

  // Two floating panels would overlap in a small window: one at a time.
  const handleSidebarPeekEnter = useCallback(() => {
    closeRightPeek();
    enterSidebarPeek();
  }, [closeRightPeek, enterSidebarPeek]);

  const handleStartSidebarResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingSidebar(true);
    document.body.classList.add('is-resizing-sidebar');

    let latestWidth = sidebarWidth;
    const onMouseMove = (moveEv: MouseEvent) => {
      latestWidth = Math.min(
        SIDEBAR_MAX_WIDTH,
        Math.max(SIDEBAR_MIN_WIDTH, Math.round(moveEv.clientX)),
      );
      setSidebarWidth(latestWidth);
    };
    const onMouseUp = () => {
      setIsResizingSidebar(false);
      document.body.classList.remove('is-resizing-sidebar');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      try {
        window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(latestWidth));
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }, [sidebarWidth]);

  const handleResetSidebarWidth = useCallback(() => {
    setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(SIDEBAR_DEFAULT_WIDTH));
    } catch {
      // ignore storage errors
    }
  }, []);

  // Initial load from Tauri backend
  useEffect(() => {
    if (!native) return;
    let cancelled = false;

    const loadAll = async () => {
      try {
        const [loadedSessions, loadedSettings, loadedModels, recStatus] =
          await Promise.all([
            backend.listSessions(),
            backend.getSettings(),
            backend.listModels(),
            backend.getRecordingStatus(),
          ]);
        if (cancelled) return;
        setSessions(loadedSessions);
        setSettings(loadedSettings);
        setSettingsLoaded(true);
        setModels(loadedModels);
        const firstLive = loadedSessions.find((s) => s.kind !== 'import');
        if (firstLive) {
          setActiveLiveSessionId(firstLive.id);
          setNavHistory({
            entries: [{ mode: 'live', sessionId: firstLive.id }],
            index: 0,
          });
        }
        if (recStatus.isRecording && recStatus.sessionId) {
          setRecordingSessionId(recStatus.sessionId);
          setRecordingElapsedSec(recStatus.elapsedSec);
        }
      } catch (err) {
        showError(err);
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [native]);

  // Load playable audio URL whenever active session's audioPath changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setAudioDuration(activeSession?.durationSec ?? 0);
    if (!native || !activeSession?.audioPath) {
      setAudioUrl(null);
      return;
    }
    let cancelled = false;
    backend
      .getPlayableAudioUrl(activeSession.id)
      .then((url) => {
        if (!cancelled) {
          setAudioUrl(url ? `${url}${url.includes('?') ? '&' : '?'}v=${audioVersion}` : null);
        }
      })
      .catch((err) => showError(err));
    return () => {
      cancelled = true;
    };
  }, [native, activeSession?.id, activeSession?.audioPath, audioVersion]);

  // Global keyboard shortcuts (wired after callbacks below)

  const selectSession = useCallback(
    (id: string, targetMode?: AppMode) => {
      const sessionKind: AppMode =
        targetMode ??
        (sessions.find((s) => s.id === id)?.kind === 'import' ? 'import' : 'live');
      setMode(sessionKind);
      if (sessionKind === 'import') {
        setActiveImportSessionId(id);
      } else {
        setActiveLiveSessionId(id);
      }
      closePagePopups();
      setNavHistory((prev) => {
        const next = prev.entries.slice(0, prev.index + 1);
        const last = next[next.length - 1];
        if (last && last.mode === sessionKind && last.sessionId === id) return prev;
        next.push({ mode: sessionKind, sessionId: id });
        return { entries: next, index: next.length - 1 };
      });
    },
    [sessions],
  );

  const handleOpenNewImport = useCallback(() => {
    setMode('import');
    setActiveImportSessionId(null);
    closePagePopups();
    setNavHistory((prev) => {
      const next = prev.entries.slice(0, prev.index + 1);
      const last = next[next.length - 1];
      if (last && last.mode === 'import' && last.sessionId === null) return prev;
      next.push({ mode: 'import', sessionId: null });
      return { entries: next, index: next.length - 1 };
    });
  }, []);

  const handleCancelImport = useCallback(() => {
    importCancelledRef.current = true;
    setIsStoppingImport(true);
    if (native) {
      void backend.cancelImportTranscription().catch(() => {});
    }
  }, [native]);

  const transcribeNativePaths = useCallback(
    async (paths: string[]) => {
      if (importingRef.current || paths.length === 0) return;

      const validPaths = paths.filter(isSupportedAudioPath);
      const skippedCount = paths.length - validPaths.length;

      if (validPaths.length === 0) {
        showError(
          t('Unsupported audio format. Drop a WAV, MP3, M4A, FLAC, OGG, AAC, AIFF, or MP4 file.'),
        );
        return;
      }

      if (skippedCount > 0) {
        toast.warning(
          t('Skipped {n} unsupported files.', { n: skippedCount }),
        );
      }

      importingRef.current = true;
      importCancelledRef.current = false;
      setIsImporting(true);
      setIsStoppingImport(false);
      setMode('import');
      setActiveImportSessionId(null);

      let lastCreated: Session | null = null;
      try {
        for (const filePath of validPaths) {
          if (importCancelledRef.current) break;
          try {
            const created = await backend.transcribeAudioFile(filePath, {
              model: importModel,
              language: importLanguage,
              transcriptMode: importTranscriptMode,
              conversation: importConversation,
            });
            setSessions((prev) => [created, ...prev]);
            lastCreated = created;
          } catch (err) {
            if (importCancelledRef.current || String(err).includes('Cancelled')) {
              importCancelledRef.current = true;
              break;
            }
            showError(err);
          }
        }
        if (importCancelledRef.current) {
          toast(t('Import stopped'));
        }
        if (lastCreated) {
          selectSession(lastCreated.id, 'import');
        }
      } finally {
        importingRef.current = false;
        importCancelledRef.current = false;
        setIsImporting(false);
        setIsStoppingImport(false);
        setImportProgress(null);
      }
    },
    [
      selectSession,
      showError,
      importLanguage,
      importModel,
      importConversation,
      importTranscriptMode,
    ],
  );

  const transcribeNativePathsRef = useRef(transcribeNativePaths);
  useEffect(() => {
    transcribeNativePathsRef.current = transcribeNativePaths;
  }, [transcribeNativePaths]);

  const handlePickNativeAudioFiles = useCallback(async () => {
    try {
      const paths = await backend.pickAudioFiles();
      if (paths.length > 0) {
        await transcribeNativePaths(paths);
      }
    } catch (err) {
      showError(err);
    }
  }, [showError, transcribeNativePaths]);

  // Files dropped on the Import view (marked data-file-drop-target) arrive
  // from Go as a "files-dropped" event. The hover highlight is pure CSS:
  // Wails adds the class "file-drop-target-active" while a file is over it.
  useEffect(() => {
    if (!native || mode !== 'import') {
      setIsDraggingImport(false);
      return;
    }
    let disposed = false;
    let unlistenFn: (() => void) | null = null;
    void backend.onFilesDropped((paths) => {
      if (disposed) return;
      setIsDraggingImport(false);
      void transcribeNativePathsRef.current(paths);
    }).then((unlisten) => {
      if (disposed) unlisten();
      else unlistenFn = unlisten;
    });
    return () => {
      disposed = true;
      unlistenFn?.();
    };
  }, [native, mode]);

  const handleCreateSession = useCallback(async (): Promise<Session | null> => {
    const untitledCount =
      liveSessions.filter((s) => s.title.startsWith('Untitled Session')).length + 1;
    const title =
      untitledCount === 1
        ? 'Untitled Session'
        : `Untitled Session ${untitledCount}`;

    if (native) {
      try {
        const created = await backend.createSession({
          title,
          kind: 'live',
          language: settings.defaultLanguage,
          model: settings.defaultModel,
          transcriptMode: settings.defaultTranscriptMode,
          audioSource: 'mic',
        });
        setSessions((prev) => [created, ...prev]);
        selectSession(created.id, 'live');
        return created;
      } catch (err) {
        showError(err);
        return null;
      }
    }

    const newId = `session-${Date.now()}`;
    const created: Session = {
      id: newId,
      kind: 'live',
      title,
      pinned: false,
      createdAt: 'Just now',
      updatedAt: 'Just now',
      durationSec: 0,
      language: settings.defaultLanguage,
      model: settings.defaultModel,
      transcriptMode: settings.defaultTranscriptMode,
      audioSource: 'mic',
      audioPath: null,
      audioFormat: null,
      notes: '',
      conversation: settings.defaultConversation,
      speakerNames: {},
      segments: [],
    };
    setSessions((prev) => [created, ...prev]);
    selectSession(newId, 'live');
    return created;
  }, [liveSessions, native, selectSession, settings, showError]);

  const stopRecording = useCallback(async () => {
    if (native) {
      try {
        await backend.stopRecording();
      } catch (err) {
        showError(err);
      }
      setRecordingSessionId(null);
      setLiveDraft(null);
      setRecordingLevel(0);
      return;
    }

    if (recordingSessionId && liveTextRef.current.trim()) {
      const text = liveTextRef.current.trim();
      const ts = liveTimestampRef.current;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === recordingSessionId
            ? {
                ...s,
                durationSec: Math.max(s.durationSec, ts + 2),
                segments: [
                  ...s.segments,
                  { id: `seg-${Date.now()}`, timestampSec: ts, text },
                ],
              }
            : s,
        ),
      );
    }
    liveTextRef.current = '';
    setLiveDraft(null);
    setRecordingSessionId(null);
  }, [native, recordingSessionId, showError]);

  const startRecording = useCallback(async () => {
    const target = activeLiveSession ?? (await handleCreateSession());
    if (!target) return;

    if (native) {
      try {
        const status = await backend.startRecording(target.id);
        setRecordingSessionId(status.sessionId);
        setRecordingElapsedSec(status.elapsedSec);
        setLiveDraft(null);
        setMode('live');
        setActiveLiveSessionId(target.id);
      } catch (err) {
        showError(err);
      }
      return;
    }

    const lastSeg = target.segments[target.segments.length - 1];
    const nextTs = lastSeg ? lastSeg.timestampSec + 2 : 0;
    liveTimestampRef.current = nextTs;
    setRecordingElapsedSec(target.durationSec);
    liveTextRef.current = '';
    setLiveDraft({ sessionId: target.id, timestampSec: nextTs, text: '', speaker: null });
    demoStateRef.current = { lineIndex: 0, wordIndex: 0 };
    setMode('live');
    setActiveLiveSessionId(target.id);
    setRecordingSessionId(target.id);
  }, [activeLiveSession, handleCreateSession, native, showError]);

  // Every way to start or stop goes through here: the buttons, the shortcuts,
  // the search window and the menu bar. The ref knows about the first click at
  // once, so a second one before React has redrawn the button does nothing.
  const toggleRecording = useCallback(async () => {
    if (recordingChangeRef.current) return;
    const change = recordingSessionId ? 'stopping' : 'starting';
    recordingChangeRef.current = change;
    setRecordingChange(change);
    try {
      await (change === 'stopping' ? stopRecording() : startRecording());
    } finally {
      recordingChangeRef.current = null;
      setRecordingChange(null);
    }
  }, [recordingSessionId, startRecording, stopRecording]);

  const toggleRecordingRef = useRef(toggleRecording);
  useEffect(() => {
    toggleRecordingRef.current = toggleRecording;
  }, [toggleRecording]);

  const updater = useUpdater({
    native,
    // Wait for saved settings so an opted-out user never triggers a check.
    enabled: settingsLoaded && settings.autoCheckUpdates,
    busy: Boolean(recordingSessionId || recordingChange) || isImporting || isRetranscribing,
  });
  const checkForUpdatesRef = useRef(updater.checkForUpdates);
  checkForUpdatesRef.current = updater.checkForUpdates;

  // Subscribe to Tauri real-time events ONCE (safe against StrictMode & async cleanup)
  useEffect(() => {
    if (!native) return;
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    const register = async (promise: Promise<() => void>) => {
      const unlisten = await promise;
      if (disposed) {
        unlisten();
      } else {
        unlisteners.push(unlisten);
      }
    };

    const setup = async () => {
      await register(
        backend.onTranscriptDraft((ev) => {
          setLiveDraft(ev.text ? ev : null);
        }),
      );
      await register(
        backend.onTranscriptCommitted((ev) => {
          setSessions((prev) =>
            prev.map((s) => {
              if (s.id !== ev.sessionId) return s;
              const existingIds = new Set(s.segments.map((seg) => seg.id));
              const fresh = ev.segments.filter((seg) => !existingIds.has(seg.id));
              if (fresh.length === 0) return s;
              return {
                ...s,
                durationSec: Math.max(s.durationSec, ev.durationSec),
                segments: [...s.segments, ...fresh],
              };
            }),
          );
          // What was said after the finished sentence stays live.
          setLiveDraft(ev.draft.text ? ev.draft : null);
        }),
      );
      await register(
        backend.onSpeakersCorrected((ev) => {
          setSessions((prev) =>
            prev.map((s) =>
              s.id === ev.sessionId
                ? {
                    ...s,
                    segments: s.segments.map((seg) =>
                      ev.speakers[seg.id] ? { ...seg, speaker: ev.speakers[seg.id] } : seg,
                    ),
                  }
                : s,
            ),
          );
        }),
      );
      await register(
        backend.onRecordingLevel((ev) => {
          pushPeaks(ev.peaks, ev.level);
          setRecordingLevel(ev.level);
          setRecordingElapsedSec(ev.elapsedSec);
        }),
      );
      await register(
        backend.onRecordingStopped((ev) => {
          setRecordingSessionId(null);
          setLiveDraft(null);
          setRecordingLevel(0);
          setAudioVersion((v) => v + 1);
          setSessions((prev) =>
            prev.map((s) =>
              s.id === ev.sessionId
                ? {
                    ...s,
                    audioPath: ev.audioPath ?? s.audioPath,
                    audioFormat:
                      (ev.audioFormat as Session['audioFormat']) ?? s.audioFormat,
                    durationSec: Math.max(s.durationSec, ev.durationSec),
                  }
                : s,
            ),
          );
        }),
      );
      await register(
        backend.onModelDownloadProgress((ev) => {
          setDownloads((prev) => ({ ...prev, [ev.modelId]: ev }));
          if (ev.status === 'completed' || ev.status === 'cancelled') {
            backend.listModels().then(setModels).catch(() => {});
          }
        }),
      );
      await register(
        backend.onImportProgress((ev) => {
          setImportProgress(ev.percent >= 100 ? null : ev);
        }),
      );
      await register(
        backend.onDataChanged(() => {
          // Another process changed the data.
          Promise.all([
            backend.listSessions(),
            backend.getSettings(),
            backend.listModels(),
          ])
            .then(([loadedSessions, loadedSettings, loadedModels]) => {
              setSessions(loadedSessions);
              setSettings(loadedSettings);
              setModels(loadedModels);
            })
            .catch(() => {});
        }),
      );
      await register(
        backend.onTrayToggleRecording(() => {
          void toggleRecordingRef.current();
        }),
      );
      await register(
        backend.onTrayCheckUpdates(() => {
          void checkForUpdatesRef.current();
        }),
      );
    };

    void setup();
    return () => {
      disposed = true;
      unlisteners.forEach((fn) => fn());
    };
  }, [native]);

  // Browser-only mock live streaming simulation
  useEffect(() => {
    if (native || !recordingSessionId) return;
    const lines =
      recordingSessionId === 'harry-potter'
        ? HARRY_POTTER_DEMO_LINES
        : GENERAL_DEMO_LINES;

    const timerInterval = window.setInterval(() => {
      setRecordingElapsedSec((prev) => prev + 1);
    }, 1000);

    const wordInterval = window.setInterval(() => {
      const state = demoStateRef.current;
      const currentLine = lines[state.lineIndex % lines.length];
      const words = currentLine.split(' ');
      if (state.wordIndex < words.length) {
        const nextText = words.slice(0, state.wordIndex + 1).join(' ');
        liveTextRef.current = nextText;
        setLiveDraft({
          sessionId: recordingSessionId,
          timestampSec: liveTimestampRef.current,
          text: nextText,
          speaker: null,
        });
        state.wordIndex += 1;
      } else {
        const ts = liveTimestampRef.current;
        const text = liveTextRef.current;
        setSessions((prev) =>
          prev.map((s) =>
            s.id === recordingSessionId
              ? {
                  ...s,
                  durationSec: Math.max(s.durationSec, ts + 2),
                  segments: [
                    ...s.segments,
                    { id: `seg-${Date.now()}`, timestampSec: ts, text },
                  ],
                }
              : s,
          ),
        );
        liveTextRef.current = '';
        const nextTs = ts + 3;
        liveTimestampRef.current = nextTs;
        setLiveDraft({
          sessionId: recordingSessionId,
          timestampSec: nextTs,
          text: '',
          speaker: null,
        });
        state.lineIndex += 1;
        state.wordIndex = 0;
      }
    }, 260);

    return () => {
      window.clearInterval(timerInterval);
      window.clearInterval(wordInterval);
    };
  }, [native, recordingSessionId]);

  const handleGoBack = useCallback(() => {
    closePagePopups();
    setNavHistory((prev) => {
      if (prev.index <= 0) return prev;
      const nextIdx = prev.index - 1;
      const entry = prev.entries[nextIdx];
      setMode(entry.mode);
      if (entry.mode === 'import') {
        setActiveImportSessionId(entry.sessionId);
      } else if (entry.sessionId) {
        setActiveLiveSessionId(entry.sessionId);
      }
      return { ...prev, index: nextIdx };
    });
  }, []);

  const handleGoForward = useCallback(() => {
    closePagePopups();
    setNavHistory((prev) => {
      if (prev.index >= prev.entries.length - 1) return prev;
      const nextIdx = prev.index + 1;
      const entry = prev.entries[nextIdx];
      setMode(entry.mode);
      if (entry.mode === 'import') {
        setActiveImportSessionId(entry.sessionId);
      } else if (entry.sessionId) {
        setActiveLiveSessionId(entry.sessionId);
      }
      return { ...prev, index: nextIdx };
    });
  }, []);

  const handleRenameSession = (id: string, title: string) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)));
    if (native) void backend.renameSession(id, title).catch(showError);
  };

  const handleTogglePinSession = (id: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s)),
    );
    if (native) void backend.togglePinSession(id).catch(showError);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (activeLiveSessionId === id) {
        const nextLive = remaining.find((s) => s.kind !== 'import');
        setActiveLiveSessionId(nextLive?.id ?? '');
      }
      if (activeImportSessionId === id) {
        const nextImport = remaining.find((s) => s.kind === 'import');
        setActiveImportSessionId(nextImport?.id ?? null);
      }
      return remaining;
    });
    if (native) void backend.deleteSession(id).catch(showError);
  };

  const handleUpdateSessionMeta = (
    id: string,
    patch: Partial<
      Pick<Session, 'model' | 'language' | 'transcriptMode' | 'audioSource' | 'conversation'>
    >,
  ) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
    if (native) void backend.updateSessionMeta(id, patch).catch(showError);
    if (patch.conversation) downloadSpeakerModel();
    if (patch.conversation === false) triedSpeakersRef.current.delete(id);
  };

  /** Speakers need a model of their own. Fetch it the first time. */
  const downloadSpeakerModel = () => {
    if (!native || canRecognizeSpeakers || speakerDownload?.status === 'downloading') return;
    toast(t('Downloading the speaker model (104 MB)…'));
    void handleDownloadModel(SPEAKER_MODEL_ID);
  };

  const handleRenameSpeaker = (sessionId: string, speaker: string, name: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) return;
    // Several numbers can stand for one person; they all get the new name.
    const numbers = new Set([speaker]);
    for (const n of Object.keys(session.speakerNames)) {
      if (person(n, session.speakerNames) === speaker) numbers.add(n);
    }
    const speakerNames = { ...session.speakerNames };
    for (const n of numbers) {
      if (name) speakerNames[n] = name;
      else delete speakerNames[n];
      if (native) void backend.renameSpeaker(sessionId, n, name).catch(showError);
    }
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, speakerNames } : s)));
  };

  const handleSetSpeaker = (sessionId: string, segmentIds: string[], speaker: string | null) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) return;
    const taken = [
      ...session.segments.map((s) => Number(s.speaker ?? 0)),
      ...Object.keys(session.speakerNames).map(Number),
    ];
    const to = speaker ?? String(Math.max(0, ...taken) + 1);
    const ids = new Set(segmentIds);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              segments: s.segments.map((seg) => (ids.has(seg.id) ? { ...seg, speaker: to } : seg)),
            }
          : s,
      ),
    );
    if (native) void backend.setSpeaker(sessionId, segmentIds, to).catch(showError);
  };

  const handleUpdateNotes = (id: string, notes: string) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, notes } : s)));
    if (native) void backend.updateSessionNotes(id, notes).catch(showError);
  };

  const handleUpdateSegment = (
    sessionId: string,
    segmentId: string,
    text: string,
  ) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              segments: s.segments.map((seg) =>
                seg.id === segmentId ? { ...seg, text } : seg,
              ),
            }
          : s,
      ),
    );
    if (native) {
      void backend
        .updateSegment(sessionId, segmentId, text)
        .catch(showError);
    }
  };

  const handleDeleteSegment = (sessionId: string, segmentId: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              segments: s.segments.filter((seg) => seg.id !== segmentId),
            }
          : s,
      ),
    );
    if (native) {
      void backend
        .deleteSegment(sessionId, segmentId)
        .catch(showError);
    }
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (native) void backend.updateSettings(next).catch(showError);
      return next;
    });
    if (patch.defaultConversation) downloadSpeakerModel();
  };

  const handleDownloadModel = async (modelId: string, quant?: string) => {
    if (!native) return;
    const switching = models.some((m) => m.id === modelId && m.installed);
    try {
      await backend.downloadModel(modelId, quant);
      const updated = await backend.listModels();
      setModels(updated);
      toast.success(switching ? t('Model quality switched') : t('Model downloaded'));
    } catch (err) {
      showError(err);
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    if (!native) return;
    try {
      await backend.deleteModel(modelId);
      setModels(await backend.listModels());
    } catch (err) {
      showError(err);
    }
  };

  const handleDeleteAudio = async (sessionId: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId ? { ...s, audioPath: null, audioFormat: null } : s,
      ),
    );
    setAudioUrl(null);
    setIsPlaying(false);
    if (native) {
      void backend
        .deleteSessionAudio(sessionId)
        .then(() => toast.success(t('Saved audio deleted')))
        .catch(showError);
    }
  };

  const handleRetranscribe = async (sessionId: string) => {
    if (!native) return;
    try {
      setIsRetranscribing(true);
      const updated = await backend.retranscribeSession(sessionId);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
      toast.success(t('Re-transcription complete'));
    } catch (err) {
      showError(err);
    } finally {
      setIsRetranscribing(false);
    }
  };

  const handleSeekAudio = useCallback((sec: number) => {
    const el = audioRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(sec, Number.isFinite(el.duration) ? el.duration : sec));
    el.currentTime = clamped;
    setCurrentTime(clamped);
    if (el.paused) {
      void el.play().catch(() => {});
    }
  }, []);

  const handleTogglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const isInteractiveTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'BUTTON' ||
        target.isContentEditable
      );
    };

    // The progress bar is an <input> too, but Space does nothing in it.
    const isSlider = (target: EventTarget | null) =>
      target instanceof HTMLInputElement && target.type === 'range';

    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        closePopups({ cancelled: true });
        return;
      }

      if (mod && key === 'k') {
        e.preventDefault();
        togglePopup('search');
        return;
      }
      if (mod && key === 'n') {
        e.preventDefault();
        if (mode === 'import') {
          handleOpenNewImport();
        } else {
          void handleCreateSession();
        }
        return;
      }
      if (mod && e.key === '[') {
        e.preventDefault();
        handleGoBack();
        return;
      }
      if (mod && e.key === ']') {
        e.preventDefault();
        handleGoForward();
        return;
      }
      if (mod && e.shiftKey && (e.key === '\\' || e.key === '|')) {
        e.preventDefault();
        handleToggleRightSidebar();
        return;
      }
      if (mod && !e.shiftKey && (key === 'b' || e.key === '\\')) {
        e.preventDefault();
        handleToggleSidebar();
        return;
      }
      if (mod && e.key === '1') {
        e.preventDefault();
        closePagePopups();
        setMode('live');
        return;
      }
      if (mod && e.key === '2') {
        e.preventDefault();
        closePagePopups();
        setMode('import');
        return;
      }
      if (mod && e.shiftKey && key === 'r') {
        e.preventDefault();
        void toggleRecording();
        return;
      }
      if (mod && !e.shiftKey && key === 'e') {
        if (activeSession) {
          e.preventDefault();
          togglePopup('export');
        }
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        setSettingsTab('general');
        setSettingsOpen(true);
        return;
      }
      if (mod && e.key === '/') {
        e.preventDefault();
        setSettingsTab('shortcuts');
        setSettingsOpen(true);
        return;
      }

      // Non-modifier audio playback shortcuts
      if (
        !mod &&
        !e.altKey &&
        audioUrl &&
        !isPopupOpen() &&
        (!isInteractiveTarget(e.target) || (e.code === 'Space' && isSlider(e.target)))
      ) {
        if (e.code === 'Space') {
          e.preventDefault();
          handleTogglePlay();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const cur = audioRef.current?.currentTime ?? currentTime;
          handleSeekAudio(Math.max(0, cur - 5));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          const cur = audioRef.current?.currentTime ?? currentTime;
          handleSeekAudio(Math.min(audioDuration, cur + 5));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeSession,
    audioDuration,
    audioUrl,
    currentTime,
    handleCreateSession,
    handleGoBack,
    handleGoForward,
    handleOpenNewImport,
    handleSeekAudio,
    handleTogglePlay,
    handleToggleSidebar,
    handleToggleRightSidebar,
    mode,
    toggleRecording,
  ]);

  const handleCyclePlaybackRate = () => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate as (typeof PLAYBACK_RATES)[number]);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const handleChangeAudioSource = (source: AudioSource) => {
    if (!activeSession) return;
    handleUpdateSessionMeta(activeSession.id, { audioSource: source });
  };

  const isRecordingActiveSession =
    Boolean(activeSession) && recordingSessionId === activeSession?.id;

  return (
    <BaseTooltip.Provider delay={300}>
    <div
      className="app-shell"
      // The sidebar and the left part of the top bar share this width.
      style={{ '--sidebar-width': `${sidebarWidth}px` } as React.CSSProperties}
    >
      <TopBar
        sidebarOpen={sidebarOpen}
        sidebarToggleDisabled={isCompactWindow}
        onToggleSidebar={handleToggleSidebar}
        onSidebarToggleMouseEnter={handleSidebarPeekEnter}
        onSidebarToggleMouseLeave={leaveSidebarPeek}
        rightSidebarOpen={rightSidebarOpen}
        onToggleRightSidebar={handleToggleRightSidebar}
        onRightSidebarToggleMouseEnter={enterRightPeek}
        onRightSidebarToggleMouseLeave={leaveRightPeek}
        canGoBack={navHistory.index > 0}
        canGoForward={navHistory.index < navHistory.entries.length - 1}
        onGoBack={handleGoBack}
        onGoForward={handleGoForward}
        mode={mode}
        session={activeSession}
        importOptions={{
          model: importModel,
          language: importLanguage,
          transcriptMode: importTranscriptMode,
          conversation: importConversation,
        }}
        importSpeakerStatus={speakerStatus(null, importConversation)}
        onUpdateImportOptions={(patch) => {
          if (patch.model !== undefined) setImportModelOverride(patch.model);
          if (patch.language !== undefined) setImportLanguageOverride(patch.language);
          if (patch.transcriptMode !== undefined) {
            setImportTranscriptModeOverride(patch.transcriptMode);
          }
          if (patch.conversation !== undefined) {
            setImportConversationOverride(patch.conversation);
            if (patch.conversation) downloadSpeakerModel();
          }
        }}
        models={models}
        onRenameSession={handleRenameSession}
        onTogglePinSession={handleTogglePinSession}
        onDeleteSession={handleDeleteSession}
      />

      <div className="app-body">
        <div
          className={clsx(
            'panel-slot panel-slot--left',
            sidebarOpen && 'is-open',
            openedFromPeek && 'from-peek',
          )}
        >
          {showSidebar && (
            <Sidebar
              mode={mode}
              onChangeMode={setMode}
              sessions={visibleSessions}
              activeSessionId={activeSession?.id ?? null}
              recordingSessionId={recordingSessionId}
              isFloating={!sidebarOpen && sidebarPeek}
              isResizing={isResizingSidebar}
              onMouseEnter={handleSidebarPeekEnter}
              onMouseLeave={leaveSidebarPeek}
              onStartResize={handleStartSidebarResize}
              onResetWidth={handleResetSidebarWidth}
              onSelectSession={(id) => selectSession(id, mode)}
              onCreateSession={() => void handleCreateSession()}
              onNewImport={handleOpenNewImport}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenSettings={() => {
                setSettingsTab('general');
                setSettingsOpen(true);
              }}
              onTogglePinSession={handleTogglePinSession}
              onDeleteSession={handleDeleteSession}
            />
          )}
        </div>

        <main className="main-workspace">
          {mode === 'import' && activeImportSession && isDraggingImport && (
            <div className="import-drop-overlay" aria-hidden="true">
              <div className="import-drop-overlay-box">
                <FileAudio size={24} strokeWidth={1.6} />
                <span>{t('Drop audio files to transcribe')}</span>
              </div>
            </div>
          )}

          {mode === 'import' && !activeImportSession ? (
            <ImportAudioView
              importProgress={importProgress}
              isDraggingNative={isDraggingImport}
              busy={isImporting}
              stopping={isStoppingImport}
              onPickNativeFiles={() => void handlePickNativeAudioFiles()}
              onCancelImport={handleCancelImport}
              onMockImportComplete={(title, segments: TranscriptSegment[]) => {
                const newId = `import-${Date.now()}`;
                const created: Session = {
                  id: newId,
                  kind: 'import',
                  title,
                  pinned: false,
                  createdAt: 'Just now',
                  updatedAt: 'Just now',
                  durationSec: 10,
                  language: importLanguage,
                  model: importModel,
                  transcriptMode: importTranscriptMode,
                  audioSource: 'mic',
                  audioPath: null,
                  audioFormat: null,
                  notes: '',
                  conversation: importConversation,
                  speakerNames: {},
                  segments,
                };
                setSessions((prev) => [created, ...prev]);
                selectSession(newId, 'import');
              }}
            />
          ) : activeSession ? (
            <>
              <TranscriptView
                key={activeSession.id}
                session={activeSession}
                showTimestamps={settings.showTimestamps}
                fontSize={settings.fontSize}
                autoScroll={settings.autoScroll}
                isRecording={isRecordingActiveSession}
                liveText={
                  isRecordingActiveSession && liveDraft?.sessionId === activeSession.id
                    ? liveDraft.text
                    : ''
                }
                liveTimestampSec={
                  liveDraft?.sessionId === activeSession.id
                    ? liveDraft.timestampSec
                    : activeSession.durationSec
                }
                liveSpeaker={liveDraft?.sessionId === activeSession.id ? liveDraft.speaker : null}
                canRecognizeSpeakers={canRecognizeSpeakers}
                hasInstalledModel={hasInstalledModel}
                hasSavedAudio={Boolean(audioUrl)}
                currentPlaybackSec={currentTime}
                isPlaying={isPlaying}
                isStarting={recordingChange === 'starting'}
                onStartRecording={() => void toggleRecording()}
                onDownloadStarterModel={() => {
                  setSettingsTab('models');
                  setSettingsOpen(true);
                  void handleDownloadModel('cohere-transcribe-2-nano');
                }}
                onOpenModelsSettings={() => {
                  setSettingsTab('models');
                  setSettingsOpen(true);
                }}
                onSeekAudio={handleSeekAudio}
                onUpdateSegment={handleUpdateSegment}
                onDeleteSegment={handleDeleteSegment}
                onRenameSpeaker={handleRenameSpeaker}
                onSetSpeaker={handleSetSpeaker}
              />

              {(activeSession.kind !== 'import' ||
                Boolean(audioUrl) ||
                Boolean(recordingSessionId)) && (
                <BottomDock
                  isImportSession={activeSession.kind === 'import'}
                  isRecordingThisSession={isRecordingActiveSession}
                  recordingSessionTitle={recordingSession?.title ?? null}
                  recordingElapsedSec={recordingElapsedSec}
                  recordingLevel={recordingLevel}
                  recordingChange={recordingChange}
                  audioSource={activeSession.audioSource}
                  model={activeSession.model}
                  models={models}
                  settings={
                    <SessionSettings
                      key={activeSession.id}
                      side="top"
                      options={activeSession}
                      onChange={(patch) => handleUpdateSessionMeta(activeSession.id, patch)}
                      session={activeSession}
                      models={models}
                      speakerStatus={speakerStatus(
                        activeSession.id,
                        activeSession.conversation,
                      )}
                      isRetranscribing={isRetranscribing}
                      onRetranscribe={() => void handleRetranscribe(activeSession.id)}
                    />
                  }
                  hasInstalledModel={hasInstalledModel}
                  hasSavedAudio={Boolean(audioUrl)}
                  isPlaying={isPlaying}
                  currentTime={currentTime}
                  audioDuration={audioDuration}
                  playbackRate={playbackRate}
                  onTogglePlay={handleTogglePlay}
                  onSeek={handleSeekAudio}
                  onCyclePlaybackRate={handleCyclePlaybackRate}
                  onChangeAudioSource={handleChangeAudioSource}
                  onOpenSessionSettings={() => showPopup('sessionSettings')}
                  onOpenModelsSettings={() => {
                    setSettingsTab('models');
                    setSettingsOpen(true);
                  }}
                  onJumpToRecordingSession={() => {
                    if (recordingSessionId) selectSession(recordingSessionId, 'live');
                  }}
                  onToggleRecord={() => void toggleRecording()}
                />
              )}
            </>
          ) : (
            <div className="transcript-scroll">
              <div className="empty-session">
                <h2 className="empty-session-title">{t('Welcome to Sokgi')}</h2>
                <p className="empty-session-desc">
                  {t('Create a session to start local live transcription on your {device}.', { device: platform.device })}
                </p>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => void handleCreateSession()}
                >
                  <span>{t('New Session')}</span>
                </button>
              </div>
            </div>
          )}
        </main>

        <div className={clsx('panel-slot panel-slot--right', rightSidebarOpen && 'is-open')}>
          {showRightSidebar && (
            <RightSidebar
              session={activeSession}
              models={models}
              isRetranscribing={isRetranscribing}
              isFloating={!rightSidebarOpen && rightPeek}
              onMouseEnter={enterRightPeek}
              onMouseLeave={leaveRightPeek}
              onUpdateNotes={handleUpdateNotes}
              onDeleteAudio={(id) => void handleDeleteAudio(id)}
              onRetranscribe={(id) => void handleRetranscribe(id)}
            />
          )}
        </div>
      </div>

      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setAudioDuration(dur);
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        initialTab={settingsTab}
        settings={settings}
        models={models}
        downloads={downloads}
        onUpdateSettings={handleUpdateSettings}
        onSetGlobalShortcut={(shortcut) => {
          handleUpdateSettings({ globalShortcut: shortcut });
          if (native) {
            void backend.setGlobalShortcut(shortcut).catch(showError);
          }
        }}
        onOpenDataFolder={() => {
          if (native) void backend.openDataFolder().catch(showError);
        }}
        onPickDownloadFolder={() => {
          if (!native) return;
          backend
            .pickDownloadFolder()
            .then((folder) => {
              if (folder) handleUpdateSettings({ downloadLocation: folder });
            })
            .catch(showError);
        }}
        onDownloadModel={(id, quant) => void handleDownloadModel(id, quant)}
        onCancelDownload={(id) => {
          if (native) void backend.cancelModelDownload(id);
        }}
        onDeleteModel={(id) => void handleDeleteModel(id)}
        onOpenModelPage={(id, page) => {
          if (native) void backend.openModelPage(id, page).catch(showError);
          else {
            const source = models.find((m) => m.id === id)?.source;
            const url = page === 'original' ? source?.originalUrl : source?.ggufUrl;
            if (url) window.open(url, '_blank', 'noopener');
          }
        }}
        appVersion={updater.version}
        updateStatus={updater.status}
        onCheckForUpdates={() => void updater.checkForUpdates()}
      />

      <SearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        sessions={sessions}
        isRecording={Boolean(recordingSessionId)}
        onSelectSession={selectSession}
        onCreateSession={() => void handleCreateSession()}
        onToggleRecording={() => void toggleRecording()}
        onOpenSettings={() => {
          setSettingsTab('general');
          setSettingsOpen(true);
        }}
        onToggleTheme={() =>
          handleUpdateSettings({
            theme: resolvedTheme === 'dark' ? 'light' : 'dark',
          })
        }
      />

      <Toaster
        theme={resolvedTheme}
        position="bottom-right"
        toastOptions={{
          style: {
            background: 'var(--bg-popover)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-strong)',
          },
        }}
      />
    </div>
    </BaseTooltip.Provider>
  );
}
