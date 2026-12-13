import { useEffect, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import clsx from 'clsx';
import {
  AudioLines,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileAudio,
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
import { Tooltip } from './ui/Tooltip';
import { isTauri } from '../lib/backend';
import {
  AUDIO_SOURCE_LABELS,
  LANGUAGE_OPTIONS,
  formatSrtTimestamp,
  formatTimestamp,
  getModelLabel,
  supportsCleanMode,
  type AppMode,
  type AudioSource,
  type LocalModel,
  type ModelInfo,
  type Session,
  type TranscriptMode,
} from '../types/session';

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
  onChangeMode: (mode: AppMode) => void;
  session: Session | null;
  uploadOptions: {
    model: LocalModel;
    language: string;
    transcriptMode: TranscriptMode;
  };
  onUpdateUploadOptions: (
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
  onChangeMode,
  session,
  uploadOptions,
  onUpdateUploadOptions,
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
  const nativeMac = isTauri();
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
    const text = session.segments.map((s) => s.text).join('\n');
    await navigator.clipboard?.writeText(text).catch(() => {});
    toast.success('Copied plain text');
  };

  const handleCopyWithTimestamps = async () => {
    if (!session) return;
    const text = session.segments
      .map((s) => `${formatTimestamp(s.timestampSec)}  ${s.text}`)
      .join('\n');
    await navigator.clipboard?.writeText(text).catch(() => {});
    toast.success('Copied with timestamps');
  };

  const handleDownloadMarkdown = () => {
    if (!session) return;
    const lines = [
      `# ${session.title}`,
      '',
      ...session.segments.map(
        (s) => `- **${formatTimestamp(s.timestampSec)}** ${s.text}`,
      ),
    ];
    const safeName = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'transcript';
    triggerDownload(`${safeName}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    toast.success(`Exported ${safeName}.md`);
  };

  const handleDownloadSrt = () => {
    if (!session) return;
    const blocks = session.segments.map((s, idx) => {
      const nextSec = session.segments[idx + 1]?.timestampSec ?? s.timestampSec + 3;
      return `${idx + 1}\n${formatSrtTimestamp(s.timestampSec)} --> ${formatSrtTimestamp(nextSec)}\n${s.text}\n`;
    });
    const safeName = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'transcript';
    triggerDownload(`${safeName}.srt`, blocks.join('\n'), 'text/plain;charset=utf-8');
    toast.success(`Exported ${safeName}.srt`);
  };

  return (
    <header className="topbar">
      <div
        className={clsx('topbar-left', sidebarOpen && 'sidebar-open')}
        data-tauri-drag-region=""
      >
        {nativeMac ? (
          <div className="traffic-lights-spacer" data-tauri-drag-region="" />
        ) : (
          <div className="traffic-lights" aria-hidden="true">
            <span className="traffic-dot traffic-dot--close" />
            <span className="traffic-dot traffic-dot--min" />
            <span className="traffic-dot traffic-dot--max" />
          </div>
        )}

        <Tooltip label="Toggle sidebar (⌘B)">
          <button
            type="button"
            className={clsx('icon-btn', sidebarOpen && 'is-active')}
            onClick={onToggleSidebar}
            onMouseEnter={onSidebarToggleMouseEnter}
            onMouseLeave={onSidebarToggleMouseLeave}
            disabled={sidebarToggleDisabled}
            aria-label="Toggle sidebar"
          >
            <PanelLeft size={16} strokeWidth={1.65} />
          </button>
        </Tooltip>

        <div className="topbar-nav-group">
          <Tooltip label="Back (⌘[)">
            <button
              type="button"
              className="icon-btn"
              onClick={onGoBack}
              disabled={!canGoBack}
              aria-label="Previous session"
            >
              <ChevronLeft size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
          <Tooltip label="Forward (⌘])">
            <button
              type="button"
              className="icon-btn"
              onClick={onGoForward}
              disabled={!canGoForward}
              aria-label="Next session"
            >
              <ChevronRight size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
        </div>

        <div className="mode-toggle" role="tablist" aria-label="Transcription mode">
          <Tooltip label="Live transcribe (⌘1)">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              className={clsx('mode-toggle-btn', mode === 'live' && 'is-active')}
              onClick={() => onChangeMode('live')}
            >
              <AudioLines size={14} strokeWidth={1.75} />
            </button>
          </Tooltip>
          <Tooltip label="Upload audio files (⌘2)">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'upload'}
              className={clsx('mode-toggle-btn', mode === 'upload' && 'is-active')}
              onClick={() => onChangeMode('upload')}
            >
              <FileAudio size={14} strokeWidth={1.75} />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="topbar-main" data-tauri-drag-region="">
        <div className="topbar-title-wrap">
          {mode === 'upload' && !session ? (
            <span className="topbar-title-btn" style={{ cursor: 'default' }}>
              Upload audio files
            </span>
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
                        Session name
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
                      <span>{session.pinned ? 'Unpin session' : 'Pin session'}</span>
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
                      <span>Delete session</span>
                    </button>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          ) : null}
        </div>

        <div className="topbar-actions">
          {(session || mode === 'upload') && (() => {
            const effectiveModel = session ? session.model : uploadOptions.model;
            const effectiveLanguage = session ? session.language : uploadOptions.language;
            const effectiveTranscriptMode = session
              ? session.transcriptMode
              : uploadOptions.transcriptMode;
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
                onUpdateUploadOptions(patch);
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
                <Tooltip label={session ? 'Session settings' : 'Upload settings'}>
                  <Popover.Trigger
                    className={clsx(
                      'icon-btn',
                      openPopover === 'sessionSettings' && 'is-active',
                    )}
                    aria-label={session ? 'Session settings' : 'Upload settings'}
                  >
                    <Settings size={15} strokeWidth={1.65} />
                  </Popover.Trigger>
                </Tooltip>
                <Popover.Portal>
                  <Popover.Positioner align="end" sideOffset={6} className="ui-positioner">
                    <Popover.Popup className="ui-popup" style={{ minWidth: 264 }}>
                      <div className="popover-field">
                        <span className="popover-label">Local model</span>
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
                            <Select.Positioner sideOffset={4} className="ui-positioner">
                              <Select.Popup className="ui-popup" style={{ minWidth: 248 }}>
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
                        <span className="popover-label">Language</span>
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
                            <Select.Positioner sideOffset={4} className="ui-positioner">
                              <Select.Popup className="ui-popup" style={{ minWidth: 200 }}>
                                {LANGUAGE_OPTIONS.map((lang) => (
                                  <Select.Item
                                    key={lang}
                                    value={lang}
                                    className="ui-menu-item"
                                  >
                                    <Select.ItemText>{lang}</Select.ItemText>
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
                          <span className="popover-label">Transcript style</span>
                          <div className="segmented-control" style={{ width: '100%' }}>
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
                                {style === 'clean' ? 'Clean' : 'Verbatim'}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {session && session.kind !== 'upload' && (
                        <div className="popover-field">
                          <span className="popover-label">Audio input</span>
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
                                {AUDIO_SOURCE_LABELS[session.audioSource]}
                              </Select.Value>
                              <Select.Icon>
                                <ChevronDown size={13} strokeWidth={1.7} />
                              </Select.Icon>
                            </Select.Trigger>
                            <Select.Portal>
                              <Select.Positioner sideOffset={4} className="ui-positioner">
                                <Select.Popup className="ui-popup" style={{ minWidth: 200 }}>
                                  {(Object.keys(AUDIO_SOURCE_LABELS) as AudioSource[]).map(
                                    (key) => (
                                      <Select.Item
                                        key={key}
                                        value={key}
                                        className="ui-menu-item"
                                      >
                                        <Select.ItemText>
                                          {AUDIO_SOURCE_LABELS[key]}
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
                                Replace current transcript?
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
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  className="dock-pill-btn"
                                  style={{ height: 28 }}
                                  onClick={() => setConfirmRetranscribe(false)}
                                >
                                  Cancel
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
                                  ? 'Re-transcribing...'
                                  : 'Re-transcribe audio'}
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
              <Tooltip label="Export transcript (⌘E)">
                <Menu.Trigger
                  className={clsx(
                    'icon-btn',
                    openPopover === 'export' && 'is-active',
                  )}
                  aria-label="Export transcript"
                >
                  <Share size={15} strokeWidth={1.65} />
                </Menu.Trigger>
              </Tooltip>
              <Menu.Portal>
                <Menu.Positioner align="end" sideOffset={6} className="ui-positioner">
                  <Menu.Popup className="ui-popup" style={{ minWidth: 214 }}>
                    <Menu.Item className="ui-menu-item" onClick={handleCopyPlain}>
                      <Copy size={14} strokeWidth={1.65} />
                      <span>Copy plain text</span>
                    </Menu.Item>
                    <Menu.Item
                      className="ui-menu-item"
                      onClick={handleCopyWithTimestamps}
                    >
                      <Copy size={14} strokeWidth={1.65} />
                      <span>Copy with timestamps</span>
                    </Menu.Item>
                    <Menu.Separator className="popover-sep" />
                    <Menu.Item
                      className="ui-menu-item"
                      onClick={handleDownloadMarkdown}
                    >
                      <Download size={14} strokeWidth={1.65} />
                      <span>Export as Markdown (.md)</span>
                    </Menu.Item>
                    <Menu.Item className="ui-menu-item" onClick={handleDownloadSrt}>
                      <Download size={14} strokeWidth={1.65} />
                      <span>Export as Subtitles (.srt)</span>
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          )}

          <Tooltip label="Toggle right sidebar (⌘⇧\)">
            <button
              type="button"
              className={clsx('icon-btn', rightSidebarOpen && 'is-active')}
              onClick={onToggleRightSidebar}
              aria-label="Toggle right sidebar"
            >
              <PanelRight size={16} strokeWidth={1.65} />
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
