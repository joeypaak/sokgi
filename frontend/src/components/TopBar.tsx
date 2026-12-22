import { t } from '../i18n';
import { transcriptText, transcriptMarkdown, transcriptSrt } from '@sokgi/shared/transcript';
import { isMac, platform } from '../platform';
import { useEffect, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import clsx from 'clsx';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  RotateCcw,
  Settings,
  Share,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { SlidingPill } from './ui/SlidingPill';
import { Tooltip } from './ui/Tooltip';
import { isNative } from '../lib/backend';
import {
  AUDIO_SOURCE_LABELS,
  LANGUAGE_OPTIONS,
  getModelLabel,
  supportsCleanMode,
  type AppMode,
  type AudioSource,
  type LocalModel,
  type ModelInfo,
  type Session,
  type TranscriptMode,
} from '@sokgi/shared/session';

interface TopBarProps {
  sidebarOpen: boolean;
  sidebarToggleDisabled?: boolean;
  onToggleSidebar: () => void;
  onSidebarToggleMouseEnter?: () => void;
  onSidebarToggleMouseLeave?: () => void;
  rightSidebarOpen: boolean;
  onToggleRightSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  mode: AppMode;
  session: Session | null;
  importOptions: {
    model: LocalModel;
    language: string;
    transcriptMode: TranscriptMode;
  };
  onUpdateImportOptions: (
    patch: Partial<{
      model: LocalModel;
      language: string;
      transcriptMode: TranscriptMode;
    }>,
  ) => void;
  models: ModelInfo[];
  isRetranscribing: boolean;
  onRenameSession: (id: string, title: string) => void;
  onTogglePinSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onUpdateSessionMeta: (
    id: string,
    patch: Partial<
      Pick<Session, 'model' | 'language' | 'transcriptMode' | 'audioSource'>
    >,
  ) => void;
  onRetranscribeSession: (id: string) => void;
  openPopover: 'title' | 'sessionSettings' | 'export' | null;
  onSetOpenPopover: (popover: 'title' | 'sessionSettings' | 'export' | null) => void;
}

export function TopBar({
  sidebarOpen,
  sidebarToggleDisabled = false,
  onToggleSidebar,
  onSidebarToggleMouseEnter,
  onSidebarToggleMouseLeave,
  rightSidebarOpen,
  onToggleRightSidebar,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  mode,
  session,
  importOptions,
  onUpdateImportOptions,
  models,
  isRetranscribing,
  onRenameSession,
  onTogglePinSession,
  onDeleteSession,
  onUpdateSessionMeta,
  onRetranscribeSession,
  openPopover,
  onSetOpenPopover,
}: TopBarProps) {
  const [titleDraft, setTitleDraft] = useState(session?.title ?? '');
  const [confirmRetranscribe, setConfirmRetranscribe] = useState(false);
  const nativeMac = isNative() && isMac;
  const asrModels = models.filter((m) => !m.isVad);

  useEffect(() => {
    setTitleDraft(session?.title ?? '');
    setConfirmRetranscribe(false);
  }, [session?.id, session?.title]);

  const commitTitleRename = () => {
    if (!session) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== session.title) {
      onRenameSession(session.id, trimmed);
    }
  };

  const handleTitleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitTitleRename();
    onSetOpenPopover(null);
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPlain = async () => {
    if (!session) return;
    const text = transcriptText(session);
    await navigator.clipboard?.writeText(text).catch(() => {});
    toast.success(t('Copied plain text'));
  };

  const handleCopyWithTimestamps = async () => {
    if (!session) return;
    const text = transcriptText(session, true);
    await navigator.clipboard?.writeText(text).catch(() => {});
    toast.success(t('Copied with timestamps'));
  };

  const handleDownloadMarkdown = () => {
    if (!session) return;
    const safeName = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'transcript';
    triggerDownload(`${safeName}.md`, transcriptMarkdown(session), 'text/markdown;charset=utf-8');
    toast.success(t('Exported {name}', { name: `${safeName}.md` }));
  };

  const handleDownloadSrt = () => {
    if (!session) return;
    const safeName = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'transcript';
    triggerDownload(`${safeName}.srt`, transcriptSrt(session), 'text/plain;charset=utf-8');
    toast.success(t('Exported {name}', { name: `${safeName}.srt` }));
  };

  return (
    <header className="topbar">
      <div
        className={clsx('topbar-left', sidebarOpen && 'sidebar-open')}
        data-tauri-drag-region=""
      >
        {isMac && (nativeMac ? (
          <div className="traffic-lights-spacer" data-tauri-drag-region="" />
        ) : (
          <div className="traffic-lights" aria-hidden="true">
            <span className="traffic-dot traffic-dot--close" />
            <span className="traffic-dot traffic-dot--min" />
            <span className="traffic-dot traffic-dot--max" />
          </div>
        ))}

        <span
          className="sidebar-toggle"
          onMouseEnter={onSidebarToggleMouseEnter}
          onMouseLeave={onSidebarToggleMouseLeave}
        >
          <Tooltip label={t('Toggle sidebar (⌘B)')}>
            <button
              type="button"
              className={clsx('icon-btn', sidebarOpen && 'is-active')}
              onClick={onToggleSidebar}
              disabled={sidebarToggleDisabled}
              aria-label={t('Toggle sidebar')}
            >
              <PanelLeft size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
        </span>

        <div className="topbar-nav-group">
          <Tooltip label={t('Back (⌘[)')}>
            <button
              type="button"
              className="icon-btn"
              onClick={onGoBack}
              disabled={!canGoBack}
              aria-label={t('Previous session')}
            >
              <ChevronLeft size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
          <Tooltip label={t('Forward (⌘])')}>
            <button
              type="button"
              className="icon-btn"
              onClick={onGoForward}
              disabled={!canGoForward}
              aria-label={t('Next session')}
            >
              <ChevronRight size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="topbar-main" data-tauri-drag-region="">
        <div className="topbar-title-wrap">
          {mode === 'import' && !session ? (
            <span className="topbar-title-text">{t('Import audio files')}</span>
          ) : session ? (
            <Popover.Root
              open={openPopover === 'title'}
              onOpenChange={(open) => {
                if (!open) commitTitleRename();
                onSetOpenPopover(open ? 'title' : null);
              }}
            >
              <Popover.Trigger className="topbar-title-btn">
                <span className="topbar-title-text">{session.title}</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.7}
                  className="topbar-title-chevron"
                />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner align="start" sideOffset={6} className="ui-positioner">
                  <Popover.Popup className="ui-popup" style={{ minWidth: 236 }}>
                    <form className="popover-field" onSubmit={handleTitleSubmit}>
                      <label className="popover-label" htmlFor="session-rename-input">
                        {t('Session name')}
                      </label>
                      <input
                        id="session-rename-input"
                        className="popover-input"
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setTitleDraft(session.title);
                            onSetOpenPopover(null);
                          }
                        }}
                        autoFocus
                      />
                    </form>
                    <div className="popover-sep" />
                    <button
                      type="button"
                      className="ui-menu-item"
                      onClick={() => {
                        onTogglePinSession(session.id);
                        onSetOpenPopover(null);
                      }}
                    >
                      {session.pinned ? (
                        <PinOff size={14} strokeWidth={1.65} />
                      ) : (
                        <Pin size={14} strokeWidth={1.65} />
                      )}
                      <span>{session.pinned ? t('Unpin session') : t('Pin session')}</span>
                    </button>
                    <button
                      type="button"
                      className="ui-menu-item popover-item--danger"
                      onClick={() => {
                        onDeleteSession(session.id);
                        onSetOpenPopover(null);
                      }}
                    >
                      <Trash2 size={14} strokeWidth={1.65} />
                      <span>{t('Delete session')}</span>
                    </button>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          ) : null}
        </div>

        <div className="topbar-actions">
          {(session || mode === 'import') && (() => {
            const effectiveModel = session ? session.model : importOptions.model;
            const effectiveLanguage = session ? session.language : importOptions.language;
            const effectiveTranscriptMode = session
              ? session.transcriptMode
              : importOptions.transcriptMode;
            const updateMeta = (
              patch: Partial<{
                model: LocalModel;
                language: string;
                transcriptMode: TranscriptMode;
              }>,
            ) => {
              if (session) {
                onUpdateSessionMeta(session.id, patch);
              } else {
                onUpdateImportOptions(patch);
              }
            };

            return (
              <Popover.Root
                open={openPopover === 'sessionSettings'}
                onOpenChange={(open) => {
                  setConfirmRetranscribe(false);
                  onSetOpenPopover(open ? 'sessionSettings' : null);
                }}
              >
                <Tooltip label={session ? t('Session settings') : t('Import settings')}>
                  <Popover.Trigger
                    className={clsx(
                      'icon-btn',
                      openPopover === 'sessionSettings' && 'is-active',
                    )}
                    aria-label={session ? t('Session settings') : t('Import settings')}
                  >
                    <Settings size={15} strokeWidth={1.65} />
                  </Popover.Trigger>
                </Tooltip>
                <Popover.Portal>
                  <Popover.Positioner align="end" sideOffset={6} className="ui-positioner">
                    <Popover.Popup className="ui-popup" style={{ minWidth: 264 }}>
                      <div className="popover-field">
                        <span className="popover-label">{t('Local model')}</span>
                        <Select.Root
                          value={effectiveModel}
                          onValueChange={(val) => {
                            if (val) updateMeta({ model: val });
                          }}
                        >
                          <Select.Trigger className="ui-select-trigger">
                            <Select.Value>
                              {getModelLabel(effectiveModel, models)}
                            </Select.Value>
                            <Select.Icon>
                              <ChevronDown size={13} strokeWidth={1.7} />
                            </Select.Icon>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Positioner
                              alignItemWithTrigger={false}
                              sideOffset={4}
                              className="ui-positioner"
                            >
                              <Select.Popup className="ui-popup ui-select-popup">
                                {asrModels.map((m) => (
                                  <Select.Item
                                    key={m.id}
                                    value={m.id}
                                    className="ui-menu-item"
                                  >
                                    <Select.ItemText>
                                      {m.name}
                                      {m.installed ? '' : ' (not downloaded)'}
                                    </Select.ItemText>
                                    <Select.ItemIndicator className="ui-check">
                                      <Check size={13} strokeWidth={1.9} />
                                    </Select.ItemIndicator>
                                  </Select.Item>
                                ))}
                              </Select.Popup>
                            </Select.Positioner>
                          </Select.Portal>
                        </Select.Root>
                      </div>

                      <div className="popover-field">
                        <span className="popover-label">{t('Language')}</span>
                        <Select.Root
                          value={effectiveLanguage}
                          onValueChange={(val) => {
                            if (val) updateMeta({ language: val });
                          }}
                        >
                          <Select.Trigger className="ui-select-trigger">
                            <Select.Value>{effectiveLanguage}</Select.Value>
                            <Select.Icon>
                              <ChevronDown size={13} strokeWidth={1.7} />
                            </Select.Icon>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Positioner
                              alignItemWithTrigger={false}
                              sideOffset={4}
                              className="ui-positioner"
                            >
                              <Select.Popup className="ui-popup ui-select-popup">
                                {LANGUAGE_OPTIONS.map((lang) => (
                                  <Select.Item
                                    key={lang}
                                    value={lang}
                                    className="ui-menu-item"
                                  >
                                    <Select.ItemText>{t(lang)}</Select.ItemText>
                                    <Select.ItemIndicator className="ui-check">
                                      <Check size={13} strokeWidth={1.9} />
                                    </Select.ItemIndicator>
                                  </Select.Item>
                                ))}
                              </Select.Popup>
                            </Select.Positioner>
                          </Select.Portal>
                        </Select.Root>
                      </div>

                      {supportsCleanMode(effectiveModel, models) && (
                        <div className="popover-field">
                          <span className="popover-label">{t('Transcript style')}</span>
                          <div className="segmented-control" style={{ width: '100%' }}>
                            <SlidingPill />
                            {(['clean', 'verbatim'] as TranscriptMode[]).map((style) => (
                              <button
                                key={style}
                                type="button"
                                style={{ flex: 1 }}
                                className={clsx(
                                  'segmented-option',
                                  effectiveTranscriptMode === style && 'is-active',
                                )}
                                onClick={() => updateMeta({ transcriptMode: style })}
                              >
                                {t(style === 'clean' ? 'Clean' : 'Verbatim')}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {session && session.kind !== 'import' && (
                        <div className="popover-field">
                          <span className="popover-label">{t('Audio input')}</span>
                          <Select.Root
                            value={session.audioSource}
                            onValueChange={(val) => {
                              if (val) {
                                onUpdateSessionMeta(session.id, {
                                  audioSource: val as AudioSource,
                                });
                              }
                            }}
                          >
                            <Select.Trigger className="ui-select-trigger">
                              <Select.Value>
                                {t(AUDIO_SOURCE_LABELS[session.audioSource])}
                              </Select.Value>
                              <Select.Icon>
                                <ChevronDown size={13} strokeWidth={1.7} />
                              </Select.Icon>
                            </Select.Trigger>
                            <Select.Portal>
                              <Select.Positioner
                                alignItemWithTrigger={false}
                                sideOffset={4}
                                className="ui-positioner"
                              >
                                <Select.Popup className="ui-popup ui-select-popup">
                                  {platform.audioSources.map(
                                    (key) => (
                                      <Select.Item
                                        key={key}
                                        value={key}
                                        className="ui-menu-item"
                                      >
                                        <Select.ItemText>
                                          {t(AUDIO_SOURCE_LABELS[key])}
                                        </Select.ItemText>
                                        <Select.ItemIndicator className="ui-check">
                                          <Check size={13} strokeWidth={1.9} />
                                        </Select.ItemIndicator>
                                      </Select.Item>
                                    ),
                                  )}
                                </Select.Popup>
                              </Select.Positioner>
                            </Select.Portal>
                          </Select.Root>
                        </div>
                      )}

                      {session?.audioPath && (
                        <>
                          <div className="popover-sep" />
                          {confirmRetranscribe ? (
                            <div className="popover-field">
                              <span className="popover-label">
                                {t('Replace current transcript?')}
                              </span>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="primary-btn"
                                  style={{ height: 28, fontSize: 12, flex: 1, justifyContent: 'center' }}
                                  disabled={isRetranscribing}
                                  onClick={() => {
                                    onRetranscribeSession(session.id);
                                    setConfirmRetranscribe(false);
                                    onSetOpenPopover(null);
                                  }}
                                >
                                  {t('Confirm')}
                                </button>
                                <button
                                  type="button"
                                  className="dock-pill-btn"
                                  style={{ height: 28 }}
                                  onClick={() => setConfirmRetranscribe(false)}
                                >
                                  {t('Cancel')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="ui-menu-item"
                              disabled={isRetranscribing}
                              onClick={() => {
                                if (session.segments.length > 0) {
                                  setConfirmRetranscribe(true);
                                } else {
                                  onRetranscribeSession(session.id);
                                  onSetOpenPopover(null);
                                }
                              }}
                            >
                              <RotateCcw size={14} strokeWidth={1.65} />
                              <span>
                                {isRetranscribing
                                  ? t('Re-transcribing...')
                                  : t('Re-transcribe audio')}
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            );
          })()}

          {session && (
            <Menu.Root
              open={openPopover === 'export'}
              onOpenChange={(open) => onSetOpenPopover(open ? 'export' : null)}
            >
              <Tooltip label={t('Export transcript (⌘E)')}>
                <Menu.Trigger
                  className={clsx(
                    'icon-btn',
                    openPopover === 'export' && 'is-active',
                  )}
                  aria-label={t('Export transcript')}
                >
                  <Share size={15} strokeWidth={1.65} />
                </Menu.Trigger>
              </Tooltip>
              <Menu.Portal>
                <Menu.Positioner align="end" sideOffset={6} className="ui-positioner">
                  <Menu.Popup className="ui-popup" style={{ minWidth: 214 }}>
                    <Menu.Item className="ui-menu-item" onClick={handleCopyPlain}>
                      <Copy size={14} strokeWidth={1.65} />
                      <span>{t('Copy plain text')}</span>
                    </Menu.Item>
                    <Menu.Item
                      className="ui-menu-item"
                      onClick={handleCopyWithTimestamps}
                    >
                      <Copy size={14} strokeWidth={1.65} />
                      <span>{t('Copy with timestamps')}</span>
                    </Menu.Item>
                    <Menu.Separator className="popover-sep" />
                    <Menu.Item
                      className="ui-menu-item"
                      onClick={handleDownloadMarkdown}
                    >
                      <Download size={14} strokeWidth={1.65} />
                      <span>{t('Export as Markdown (.md)')}</span>
                    </Menu.Item>
                    <Menu.Item className="ui-menu-item" onClick={handleDownloadSrt}>
                      <Download size={14} strokeWidth={1.65} />
                      <span>{t('Export as Subtitles (.srt)')}</span>
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          )}

          <Tooltip label={t('Toggle right sidebar (⌘⇧\)')}>
            <button
              type="button"
              className={clsx('icon-btn', rightSidebarOpen && 'is-active')}
              onClick={onToggleRightSidebar}
              aria-label={t('Toggle right sidebar')}
            >
              <PanelRight size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
