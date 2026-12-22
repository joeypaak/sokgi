import { t } from '../i18n';
import { shortcut } from '../platform';
import { Collapsible } from '@base-ui/react/collapsible';
import { Menu } from '@base-ui/react/menu';
import clsx from 'clsx';
import {
  AudioLines,
  ChevronDown,
  FileAudio,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Trash2,
  Import,
} from 'lucide-react';
import type { AppMode, Session } from '../domain/session';
import { SlidingPill } from './ui/SlidingPill';
import { Tooltip } from './ui/Tooltip';
import { openContextMenu } from '../lib/contextMenu';
import { usePopup } from '../lib/popups';

interface SidebarProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  sessions: Session[];
  activeSessionId: string | null;
  recordingSessionId: string | null;
  isFloating?: boolean;
  isResizing?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onStartResize?: (e: React.MouseEvent) => void;
  onResetWidth?: () => void;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onNewImport: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onTogglePinSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
}

/** The "⋯" button of one session. */
function SessionMenu({
  session,
  onTogglePin,
  onDelete,
}: {
  session: Session;
  onTogglePin: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = usePopup();

  return (
    <Menu.Root open={open} onOpenChange={(next) => setOpen(next)} modal={false}>
      <Menu.Trigger
        className="sidebar-item-more"
        aria-label={`More options for ${session.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <MoreHorizontal size={14} strokeWidth={1.7} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="ui-positioner">
          <Menu.Popup className="ui-popup" style={{ minWidth: 164 }}>
            <Menu.Item
              className="ui-menu-item"
              onClick={onTogglePin}
            >
              {session.pinned ? (
                <PinOff size={14} strokeWidth={1.65} />
              ) : (
                <Pin size={14} strokeWidth={1.65} />
              )}
              <span>{session.pinned ? t('Unpin session') : t('Pin session')}</span>
            </Menu.Item>
            <Menu.Item
              className="ui-menu-item popover-item--danger"
              onClick={onDelete}
            >
              <Trash2 size={14} strokeWidth={1.65} />
              <span>{t('Delete')}</span>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Sidebar({
  mode,
  onChangeMode,
  sessions,
  activeSessionId,
  recordingSessionId,
  isFloating = false,
  isResizing = false,
  onMouseEnter,
  onMouseLeave,
  onStartResize,
  onResetWidth,
  onSelectSession,
  onCreateSession,
  onNewImport,
  onOpenSearch,
  onOpenSettings,
  onTogglePinSession,
  onDeleteSession,
}: SidebarProps) {
  const pinnedSessions = sessions.filter((s) => s.pinned);
  const recentSessions = sessions.filter((s) => !s.pinned);

  const renderSessionRow = (session: Session) => {
    const isSelected = session.id === activeSessionId;
    const isRecordingThis = session.id === recordingSessionId;

    return (
      <div className="sidebar-item-wrap" key={session.id}>
        <div
          role="button"
          tabIndex={0}
          className={clsx('sidebar-item', isSelected && 'is-selected')}
          // To React, the menu is inside this row, although it is elsewhere on the
          // page. So its clicks arrive here too, but they aren't for the row.
          onClick={(e) => {
            if (e.currentTarget.contains(e.target as Node)) onSelectSession(session.id);
          }}
          onContextMenu={(e) =>
            openContextMenu(e, [
              {
                label: session.pinned ? t('Unpin session') : t('Pin session'),
                onClick: () => onTogglePinSession(session.id),
              },
              'line',
              { label: t('Delete'), onClick: () => onDeleteSession(session.id) },
            ])
          }
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return; // the "⋯" button or its menu
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectSession(session.id);
            }
          }}
        >
          {isRecordingThis && (
            <span
              className="sidebar-recording-indicator"
              title={t('Listening...')}
              aria-label={t('Currently recording')}
            >
              <span className="sidebar-wave-bar" />
              <span className="sidebar-wave-bar" />
              <span className="sidebar-wave-bar" />
            </span>
          )}
          <span className="sidebar-item-title">{session.title}</span>

          <SessionMenu
            session={session}
            onTogglePin={() => onTogglePinSession(session.id)}
            onDelete={() => onDeleteSession(session.id)}
          />
        </div>
      </div>
    );
  };

  return (
    <aside
      className={clsx('sidebar', isFloating && 'is-floating')}
      aria-label={mode === 'import' ? t('Imported audio sessions') : t('Live sessions')}
      onMouseEnter={isFloating ? onMouseEnter : undefined}
      onMouseLeave={isFloating ? onMouseLeave : undefined}
    >
      <div className="sidebar-top">
        <div className="mode-toggle" role="tablist" aria-label={t('Transcription mode')}>
          <SlidingPill />
          <Tooltip label={t('Live transcribe (⌘1)')}>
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
          <Tooltip label={t('Import audio files (⌘2)')}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'import'}
              className={clsx('mode-toggle-btn', mode === 'import' && 'is-active')}
              onClick={() => onChangeMode('import')}
            >
              <FileAudio size={14} strokeWidth={1.75} />
            </button>
          </Tooltip>
        </div>

        {mode === 'import' ? (
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={onNewImport}
          >
            <Import size={15} strokeWidth={1.75} className="sidebar-action-icon" />
            <span>{t('Import Audio')}</span>
            <span className="sidebar-shortcut">{shortcut('⌘N')}</span>
          </button>
        ) : (
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={onCreateSession}
          >
            <Plus size={15} strokeWidth={1.75} className="sidebar-action-icon" />
            <span>{t('New Session')}</span>
            <span className="sidebar-shortcut">{shortcut('⌘N')}</span>
          </button>
        )}

        <button
          type="button"
          className="sidebar-action-btn"
          onClick={onOpenSearch}
        >
          <Search size={15} strokeWidth={1.7} className="sidebar-action-icon" />
          <span>{t('Search')}</span>
          <span className="sidebar-shortcut">{shortcut('⌘K')}</span>
        </button>
      </div>

      <div className="sidebar-divider" />

      <div className="sidebar-scroll">
        <Collapsible.Root defaultOpen className="sidebar-section">
          <Collapsible.Trigger className="sidebar-section-header">
            <span>{t('Pinned')}</span>
            <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel className="sidebar-list">
            {pinnedSessions.length > 0 ? (
              pinnedSessions.map(renderSessionRow)
            ) : (
              <div className="sidebar-empty-hint">
                {mode === 'import' ? t('No pinned imports') : t('No pinned sessions')}
              </div>
            )}
          </Collapsible.Panel>
        </Collapsible.Root>

        <div className="sidebar-divider" />

        <Collapsible.Root defaultOpen className="sidebar-section">
          <Collapsible.Trigger className="sidebar-section-header">
            <span>{t('Recents')}</span>
            <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel className="sidebar-list">
            {recentSessions.length > 0 ? (
              recentSessions.map(renderSessionRow)
            ) : (
              <div className="sidebar-empty-hint">
                {mode === 'import' ? t('No imported files yet') : t('No recent sessions')}
              </div>
            )}
          </Collapsible.Panel>
        </Collapsible.Root>
      </div>

      <div className="sidebar-footer">
        <Tooltip label={t('Settings (⌘,)')} side="right">
          <button
            type="button"
            className="icon-btn"
            aria-label={t('Settings')}
            onClick={onOpenSettings}
          >
            <Settings size={16} strokeWidth={1.65} />
          </button>
        </Tooltip>
      </div>

      {!isFloating && onStartResize && (
        <div
          className={clsx('sidebar-resizer', isResizing && 'is-resizing')}
          role="separator"
          aria-orientation="vertical"
          aria-label={t('Resize sidebar')}
          onMouseDown={onStartResize}
          onDoubleClick={onResetWidth}
        />
      )}
    </aside>
  );
}
