import { useState } from 'react';
import clsx from 'clsx';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { toast, Toaster } from 'sonner';
import { BottomDock } from './components/BottomDock';
import { ImportAudioView } from './components/ImportAudioView';
import { MissingModelDialog } from './components/MissingModelDialog';
import { RightSidebar } from './components/RightSidebar';
import { SearchModal } from './components/SearchModal';
import { SessionSettings } from './components/SessionSettings';
import { SettingsModal, type SettingsTab } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { Onboarding } from './components/Onboarding';
import { Tips } from './components/Tips';
import { TopBar } from './components/TopBar';
import { WindowButtons } from './components/WindowButtons';
import { isWindows } from './platform';
import { TranscriptView } from './components/TranscriptView';
import { demoSession } from './demo/sessions';
import type { AudioSource, Session, TranscribeOptions } from './domain/session';
import { useAppearance } from './hooks/useAppearance';
import { useImport } from './hooks/useImport';
import { useMissingModel } from './hooks/useMissingModel';
import { useOnboarding } from './hooks/useOnboarding';
import { members, onboardingModels } from './domain/models';
import { useModels } from './hooks/useModels';
import { useNavigation } from './hooks/useNavigation';
import { usePlayback } from './hooks/usePlayback';
import { useRecording } from './hooks/useRecording';
import { useSavedData } from './hooks/useSavedData';
import { useSessions } from './hooks/useSessions';
import { useSettings } from './hooks/useSettings';
import { useShortcuts } from './hooks/useShortcuts';
import { useSidebars } from './hooks/useSidebars';
import { useSpeakers } from './hooks/useSpeakers';
import { useWords } from './hooks/useWords';
import { useUpdater } from './hooks/useUpdater';
import { resolveLocale, t, useT } from './i18n';
import { backend, isNative } from './lib/backend';
import { showError } from './lib/errors';
import { showPopup, usePopup } from './lib/popups';
import { platform } from './platform';

/**
 * The whole window. Each hook takes care of one job; this file connects them to
 * each other and to the components.
 */
export function App() {
  useT();
  const sidebars = useSidebars();
  const {
    settings,
    loaded: settingsLoaded,
    load: loadSettings,
    update: updateSettings,
    setGlobalShortcut,
    pickDownloadFolder,
  } = useSettings();
  const theme = useAppearance(settings, settingsLoaded);
  const models = useModels(settings.device);
  const sessions = useSessions();
  const page = useNavigation(sessions.all);
  const { session } = page;
  const playback = usePlayback(session);

  const createSession = async () => {
    const created = await sessions.create(settings);
    if (created) page.openSession(created.id, 'live');
    return created;
  };

  const missingModel = useMissingModel({ models, defaultModel: settings.defaultModel, sessions });

  const recording = useRecording({
    session: page.liveSession,
    createSession,
    showSession: (id) => page.show({ mode: 'live', sessionId: id }),
    prepare: missingModel.prepareRecording,
    sessions,
    onSaved: playback.reload,
  });
  const isRecordingHere = session !== null && recording.sessionId === session.id;
  // A recording is starting, running or stopping, in whichever session.
  const isRecordingBusy = recording.sessionId !== null || recording.change !== null;
  // The words that are being said, if they belong to the session on the page.
  const draft = session && recording.draft?.sessionId === session.id ? recording.draft : null;

  const onboarding = useOnboarding({
    sessions: sessions.all,
    settings,
    updateSettings,
    createSession: (title) => sessions.create(settings, title),
    openSession: (id) => page.openSession(id, 'live'),
  });

  const words = useWords(session, sessions);

  const speakers = useSpeakers({
    session,
    isRecording: isRecordingHere,
    models,
    updateSession: sessions.update,
  });

  const importing = useImport({
    settings,
    isOpen: page.mode === 'import',
    withModel: missingModel.withModel,
    onStart: () => page.show({ mode: 'import', sessionId: null }),
    onCreated: sessions.add,
    onDone: (created) => page.openSession(created.id, 'import'),
  });

  const updater = useUpdater({
    // Wait for saved settings so an opted-out user never triggers a check.
    enabled: settingsLoaded && settings.autoCheckUpdates,
    busy:
      isRecordingBusy ||
      importing.busy ||
      sessions.isRetranscribing,
  });

  useSavedData({
    onStart: (data, status) => {
      sessions.setSessions(data.sessions);
      loadSettings(data.settings);
      models.setModels(data.models);
      const first = data.sessions.find((s) => s.kind !== 'import');
      if (first) page.start(first.id);
      onboarding.start(data);
      if (status.isRecording) recording.resume(status);
    },
    onChange: (data) => {
      sessions.setSessions(data.sessions);
      loadSettings(data.settings);
      models.setModels(data.models);
    },
  });

  const [searchOpen, setSearchOpen] = usePopup({ id: 'search' });
  const [settingsOpen, setSettingsOpen] = usePopup({ id: 'settings' });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const openSettings = (tab: SettingsTab = 'general') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  /** For the onboarding: uses this model for new sessions, and fetches it. */
  const chooseModel = (id: string) => {
    if (settings.defaultModel !== id) updateSettings({ defaultModel: id });
    const installed = members(models.all, id).every((m) => m.installed);
    if (!installed && models.downloads[id]?.status !== 'downloading') {
      void models.download(id, { quiet: true }); // The page shows it already.
    }
  };

  const retranscribe = ({ id, model }: Session) => {
    if (isRecordingBusy || importing.busy || sessions.isRetranscribing) {
      toast.warning(t('Finish recording or transcribing first'));
      return;
    }
    missingModel.withModel(model, {
      label: t('Re-transcribe'),
      run: (chosen) => void sessions.retranscribe(id, chosen),
    });
  };

  const deleteSession = async (id: string) => {
    if (await sessions.remove(id)) page.leave(id);
  };

  const changeOptions = (
    { id }: Session,
    patch: Partial<TranscribeOptions & { audioSource: AudioSource }>,
  ) => {
    sessions.changeOptions(id, patch);
    if (patch.conversation) models.downloadSpeakerModel();
    if (patch.conversation === false) speakers.retry(id);
  };

  const speechLanguage = session?.language ?? (page.mode === 'import' ? importing.options.language : settings.defaultLanguage);
  const starter = onboardingModels(models.all, resolveLocale(settings.uiLanguage), '', null, speechLanguage);

  useShortcuts({
    off: onboarding.open,
    createNew: () => (page.mode === 'import' ? page.openNewImport() : void createSession()),
    goBack: page.goBack,
    goForward: page.goForward,
    openMode: page.openMode,
    toggleLeftSidebar: sidebars.left.toggle,
    toggleRightSidebar: sidebars.right.toggle,
    toggleRecording: recording.toggle,
    openSettings,
    canExport: session !== null,
    playback,
  });

  return (
    <BaseTooltip.Provider delay={300}>
      <div
        className="app-shell"
        // The sidebar and the left part of the top bar share this width.
        style={{ '--sidebar-width': `${sidebars.left.width}px` } as React.CSSProperties}
      >
        {isWindows && <WindowButtons />}
        {onboarding.open ? (
          <Onboarding
            uiLanguage={settings.uiLanguage || 'system'}
            onChangeUiLanguage={(uiLanguage) => updateSettings({ uiLanguage })}
            models={models.all}
            language={speechLanguage}
            defaultModel={settings.defaultModel}
            downloads={models.downloads}
            onChooseModel={chooseModel}
            audioSource={settings.defaultAudioSource}
            onChangeAudioSource={(defaultAudioSource) => updateSettings({ defaultAudioSource })}
            session={onboarding.session}
            liveText={(recording.draft && recording.draft.sessionId === onboarding.session?.id && recording.draft.text) || ''}
            isRecording={recording.sessionId !== null}
            recordingChange={recording.change}
            onToggleRecording={() => recording.toggleIn(onboarding.recordInto)}
            onDone={onboarding.finish}
          />
        ) : (
          <>
            <TopBar
              sidebarOpen={sidebars.left.open}
              sidebarToggleDisabled={sidebars.compact}
              onToggleSidebar={sidebars.left.toggle}
              onSidebarToggleMouseEnter={sidebars.left.enter}
              onSidebarToggleMouseLeave={sidebars.left.leave}
              onToggleRightSidebar={sidebars.right.toggle}
              onRightSidebarToggleMouseEnter={sidebars.right.enter}
              onRightSidebarToggleMouseLeave={sidebars.right.leave}
              mode={page.mode}
              onChangeMode={page.setMode}
              session={session}
              importOptions={importing.options}
              importSpeakerStatus={speakers.status(importing.options)}
              onUpdateImportOptions={(patch) => {
                importing.changeOptions(patch);
                if (patch.conversation) models.downloadSpeakerModel();
              }}
              models={models.all}
              onRenameSession={sessions.rename}
              onTogglePinSession={sessions.togglePin}
              onDeleteSession={deleteSession}
            />

            <div className="app-body">
              <div
                className={clsx(
                  'panel-slot panel-slot--left',
                  sidebars.left.open && 'is-open',
                  sidebars.left.fromPeek && 'from-peek',
                )}
              >
                {sidebars.left.show && (
                  <Sidebar
                    mode={page.mode}
                    onChangeMode={page.setMode}
                    sessions={page.listed}
                    activeSessionId={session?.id ?? null}
                    recordingSessionId={recording.sessionId}
                    isFloating={sidebars.left.floating}
                    isResizing={sidebars.left.resizing}
                    onMouseEnter={sidebars.left.enter}
                    onMouseLeave={sidebars.left.leave}
                    onStartResize={sidebars.left.startResize}
                    onResetWidth={sidebars.left.resetWidth}
                    onSelectSession={(id) => page.openSession(id, page.mode)}
                    onCreateSession={() => void createSession()}
                    onNewImport={page.openNewImport}
                    onOpenSearch={() => setSearchOpen(true)}
                    onOpenSettings={() => openSettings()}
                    onTogglePinSession={sessions.togglePin}
                    onDeleteSession={deleteSession}
                  />
                )}
              </div>

              <main className="main-workspace">
                {session ? (
                  <>
                    <TranscriptView
                      key={session.id}
                      session={session}
                      showTimestamps={settings.showTimestamps}
                      fontSize={settings.fontSize}
                      autoScroll={settings.autoScroll}
                      isRecording={isRecordingHere}
                      liveText={(isRecordingHere && draft?.text) || ''}
                      liveTimestampSec={draft?.timestampSec ?? session.durationSec}
                      liveSpeaker={draft?.speaker ?? null}
                      canRecognizeSpeakers={models.canRecognizeSpeakers}
                      hasInstalledModel={models.hasInstalledModel}
                      hasSavedAudio={playback.hasAudio}
                      currentPlaybackSec={playback.currentTime}
                      isPlaying={playback.isPlaying}
                      isStarting={recording.change === 'starting'}
                      onStartRecording={recording.toggle}
                      starterModel={starter.modelId}
                      onDownloadStarterModel={() => {
                        openSettings('models');
                        void models.download(starter.modelId);
                      }}
                      onOpenModelsSettings={() => openSettings('models')}
                      onSeekAudio={playback.seek}
                      onUpdateSegment={sessions.changeLine}
                      onDeleteSegment={sessions.removeLine}
                      onRenameSpeaker={sessions.renameSpeaker}
                      onSetSpeaker={sessions.setSpeaker}
                    />

                    {(session.kind !== 'import' || playback.hasAudio || recording.sessionId) && (
                      <BottomDock
                        isImportSession={session.kind === 'import'}
                        isRecordingThisSession={isRecordingHere}
                        recordingSessionTitle={
                          sessions.all.find((s) => s.id === recording.sessionId)?.title ?? null
                        }
                        recordingElapsedSec={recording.elapsedSec}
                        recordingLevel={recording.level}
                        recordingChange={recording.change}
                        audioSource={session.audioSource}
                        model={session.model}
                        models={models.all}
                        settings={
                          <SessionSettings
                            key={session.id}
                            side="top"
                            options={session}
                            onChange={(patch) => changeOptions(session, patch)}
                            session={session}
                            models={models.all}
                            speakerStatus={speakers.status(session)}
                            isRetranscribing={sessions.isRetranscribing}
                            onRetranscribe={() => retranscribe(session)}
                          />
                        }
                        hasInstalledModel={models.hasInstalledModel}
                        hasSavedAudio={playback.hasAudio}
                        isPlaying={playback.isPlaying}
                        currentTime={playback.currentTime}
                        audioDuration={playback.duration}
                        playbackRate={playback.rate}
                        onTogglePlay={playback.toggle}
                        onSeek={playback.seek}
                        onCyclePlaybackRate={playback.nextRate}
                        onChangeAudioSource={(audioSource) => changeOptions(session, { audioSource })}
                        onOpenSessionSettings={() => showPopup('sessionSettings')}
                        onOpenModelsSettings={() => openSettings('models')}
                        onJumpToRecordingSession={() => {
                          if (recording.sessionId) page.openSession(recording.sessionId, 'live');
                        }}
                        onToggleRecord={recording.toggle}
                      />
                    )}
                  </>
                ) : page.mode === 'import' ? (
                  <ImportAudioView
                    importProgress={importing.progress}
                    busy={importing.busy}
                    stopping={importing.stopping}
                    onPickNativeFiles={importing.pickFiles}
                    onCancelImport={importing.cancel}
                    onMockImportComplete={(title, segments) => {
                      const created = demoSession({
                        ...importing.options,
                        kind: 'import',
                        title,
                        segments,
                        durationSec: 10,
                      });
                      sessions.add(created);
                      page.openSession(created.id, 'import');
                    }}
                  />
                ) : (
                  <div className="transcript-scroll">
                    <div className="empty-session">
                      <h2 className="empty-session-title">{t('Welcome to Sokgi')}</h2>
                      <p className="empty-session-desc">
                        {t('Create a session to start local live transcription on your {device}.', { device: platform.device })}
                      </p>
                      <button type="button" className="primary-btn" onClick={() => void createSession()}>
                        <span>{t('New Session')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </main>

              <div className={clsx('panel-slot panel-slot--right', sidebars.right.open && 'is-open')}>
                {sidebars.right.show && (
                  <RightSidebar
                    session={session}
                    models={models.all}
                    words={words}
                    isRetranscribing={sessions.isRetranscribing}
                    isFloating={sidebars.right.floating}
                    onMouseEnter={sidebars.right.enter}
                    onMouseLeave={sidebars.right.leave}
                    onUpdateNotes={sessions.changeNotes}
                    onDeleteAudio={sessions.removeAudio}
                    onRetranscribe={retranscribe}
                  />
                )}
              </div>
            </div>
          </>
        )}

        <Tips
          session={session}
          quiet={onboarding.open || !settings.onboarded || isRecordingBusy}
          seen={settings.seenTips}
          onSeen={(seenTips) => updateSettings({ seenTips })}
        />

        {playback.hasAudio && <audio {...playback.audio} />}

        <SettingsModal
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initialTab={settingsTab}
          language={speechLanguage}
          settings={settings}
          models={models.all}
          downloads={models.downloads}
          onUpdateSettings={(patch) => {
            updateSettings(patch);
            if (patch.defaultConversation) models.downloadSpeakerModel();
          }}
          onSetGlobalShortcut={setGlobalShortcut}
          onOpenDataFolder={() => {
            if (isNative()) void backend.openDataFolder().catch(showError);
          }}
          onShowOnboarding={
            isRecordingBusy
              ? null
              : () => {
                  setSettingsOpen(false);
                  onboarding.showAgain();
                }
          }
          onPickDownloadFolder={pickDownloadFolder}
          onDownloadModel={(id, quant) => void models.download(id, { quant })}
          onCancelDownload={models.cancelDownload}
          onDeleteModel={(id) => void models.remove(id)}
          onOpenModelPage={models.openPage}
          appVersion={updater.version}
          updateStatus={updater.status}
          onCheckForUpdates={() => void updater.checkForUpdates()}
        />

        <MissingModelDialog {...missingModel.dialog} />

        <SearchModal
          open={searchOpen}
          onOpenChange={setSearchOpen}
          sessions={sessions.all}
          isRecording={recording.sessionId !== null}
          onSelectSession={page.openSession}
          onCreateSession={() => void createSession()}
          onToggleRecording={recording.toggle}
          onOpenSettings={() => openSettings()}
          onToggleTheme={() => updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
        />

        <Toaster
          theme={theme}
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
