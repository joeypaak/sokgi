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
  Upload,
} from 'lucide-react';
import type { AppMode, Session } from '../../../core/session';
import { Tooltip } from './ui/Tooltip';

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
  onNewUpload: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onTogglePinSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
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
  onNewUpload,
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
          onClick={() => onSelectSession(session.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectSession(session.id);
            }
          }}
        >
          {isRecordingThis && (
            <span
              className="sidebar-recording-indicator"
              title="Listening..."
              aria-label="Currently recording"
            >
              <span className="sidebar-wave-bar" />
              <span className="sidebar-wave-bar" />
              <span className="sidebar-wave-bar" />
            </span>
          )}
          <span className="sidebar-item-title">{session.title}</span>

          <Menu.Root>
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
                    onClick={() => onTogglePinSession(session.id)}
                  >
                    {session.pinned ? (
                      <PinOff size={14} strokeWidth={1.65} />
                    ) : (
                      <Pin size={14} strokeWidth={1.65} />
                    )}
                    <span>{session.pinned ? 'Unpin' : 'Pin'}</span>
                  </Menu.Item>
                  <Menu.Item
                    className="ui-menu-item popover-item--danger"
                    onClick={() => onDeleteSession(session.id)}
                  >
                    <Trash2 size={14} strokeWidth={1.65} />
                    <span>Delete</span>
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </div>
    );
  };

  return (
    <aside
      className={clsx('sidebar', isFloating && 'is-floating')}
      aria-label={mode === 'upload' ? 'Uploaded audio sessions' : 'Live sessions'}
      onMouseEnter={isFloating ? onMouseEnter : undefined}
      onMouseLeave={isFloating ? onMouseLeave : undefined}
    >
      <div className="sidebar-top">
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

        {mode === 'upload' ? (
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={onNewUpload}
          >
            <Upload size={15} strokeWidth={1.75} className="sidebar-action-icon" />
            <span>Upload Audio</span>
            <span className="sidebar-shortcut">{shortcut('⌘N')}</span>
          </button>
        ) : (
          <button
            type="button"
            className="sidebar-action-btn"
            onClick={onCreateSession}
          >
            <Plus size={15} strokeWidth={1.75} className="sidebar-action-icon" />
            <span>New Session</span>
            <span className="sidebar-shortcut">{shortcut('⌘N')}</span>
          </button>
        )}

        <button
          type="button"
          className="sidebar-action-btn"
          onClick={onOpenSearch}
        >
          <Search size={15} strokeWidth={1.7} className="sidebar-action-icon" />
          <span>Search</span>
          <span className="sidebar-shortcut">{shortcut('⌘K')}</span>
        </button>
      </div>

      <div className="sidebar-divider" />

      <div className="sidebar-scroll">
        <Collapsible.Root defaultOpen className="sidebar-section">
          <Collapsible.Trigger className="sidebar-section-header">
            <span>Pinned</span>
            <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel className="sidebar-list">
            {pinnedSessions.length > 0 ? (
              pinnedSessions.map(renderSessionRow)
            ) : (
              <div className="sidebar-empty-hint">
                {mode === 'upload' ? 'No pinned uploads' : 'No pinned sessions'}
              </div>
            )}
          </Collapsible.Panel>
        </Collapsible.Root>

        <div className="sidebar-divider" />

        <Collapsible.Root defaultOpen className="sidebar-section">
          <Collapsible.Trigger className="sidebar-section-header">
            <span>Recents</span>
            <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel className="sidebar-list">
            {recentSessions.length > 0 ? (
              recentSessions.map(renderSessionRow)
            ) : (
              <div className="sidebar-empty-hint">
                {mode === 'upload' ? 'No uploaded files yet' : 'No recent sessions'}
              </div>
            )}
          </Collapsible.Panel>
        </Collapsible.Root>
      </div>

      <div className="sidebar-footer">
        <Tooltip label="Settings (⌘,)" side="right">
          <button
            type="button"
            className="icon-btn"
            aria-label="Settings"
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
          aria-label="Resize sidebar"
          onMouseDown={onStartResize}
          onDoubleClick={onResetWidth}
        />
      )}
    </aside>
  );
}
