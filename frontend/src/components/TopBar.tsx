import { t } from '../i18n';
import { transcriptText, transcriptMarkdown, transcriptSrt } from '@sokgi/shared/transcript';
import { isMac } from '../platform';
import { useEffect, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import clsx from 'clsx';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  Share,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { SessionSettings, type TranscribeOptions } from './SessionSettings';
import { Tooltip } from './ui/Tooltip';
import { isNative } from '../lib/backend';
import type { AppMode, ModelInfo, Session } from '@sokgi/shared/session';

interface TopBarProps {
  sidebarOpen: boolean;
  sidebarToggleDisabled?: boolean;
  onToggleSidebar: () => void;
  onSidebarToggleMouseEnter?: () => void;
  onSidebarToggleMouseLeave?: () => void;
  rightSidebarOpen: boolean;
  onToggleRightSidebar: () => void;
  onRightSidebarToggleMouseEnter?: () => void;
  onRightSidebarToggleMouseLeave?: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  mode: AppMode;
  session: Session | null;
  importOptions: TranscribeOptions;
  onUpdateImportOptions: (patch: Partial<TranscribeOptions>) => void;
  importSpeakerStatus: string | null;
  models: ModelInfo[];
  onRenameSession: (id: string, title: string) => void;
  onTogglePinSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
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
  onRightSidebarToggleMouseEnter,
  onRightSidebarToggleMouseLeave,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  mode,
  session,
  importOptions,
  onUpdateImportOptions,
  importSpeakerStatus,
  models,
  onRenameSession,
  onTogglePinSession,
  onDeleteSession,
  openPopover,
  onSetOpenPopover,
}: TopBarProps) {
  const [titleDraft, setTitleDraft] = useState(session?.title ?? '');
  const nativeMac = isNative() && isMac;

  useEffect(() => {
    setTitleDraft(session?.title ?? '');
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
          {/* A session has these in the bottom dock. The Import screen has no dock. */}
          {!session && mode === 'import' && (
            <SessionSettings
              options={importOptions}
              onChange={onUpdateImportOptions}
              session={null}
              models={models}
              speakerStatus={importSpeakerStatus}
              open={openPopover === 'sessionSettings'}
              onOpenChange={(open) => onSetOpenPopover(open ? 'sessionSettings' : null)}
            />
          )}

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

          <span
            className="sidebar-toggle"
            onMouseEnter={onRightSidebarToggleMouseEnter}
            onMouseLeave={onRightSidebarToggleMouseLeave}
          >
            <Tooltip label={t('Toggle right sidebar (⌘⇧\\)')}>
              <button
                type="button"
                className={clsx('icon-btn', rightSidebarOpen && 'is-active')}
                onClick={onToggleRightSidebar}
                disabled={sidebarToggleDisabled}
                aria-label={t('Toggle right sidebar')}
              >
                <PanelRight size={16} strokeWidth={1.65} />
              </button>
            </Tooltip>
          </span>
        </div>
      </div>
    </header>
  );
}
