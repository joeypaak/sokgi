import { t, getLocale } from '../i18n';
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
import { formatTimestamp, type AppMode, type Session } from '@sokgi/shared/session';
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
  onNewImport: () => void;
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
              title={t('Listening...')}
              aria-label={t('Currently recording')}
            >
              <span className="sidebar-wave-bar" />
              <span className="sidebar-wave-bar" />
              <span className="sidebar-wave-bar" />
            </span>
          )}
          <span className="sidebar-item-body">
            <span className="sidebar-item-title">{session.title}</span>
            <span className="sidebar-item-meta">
              <span className="sidebar-item-preview">
                {session.segments[0]?.text ?? (isRecordingThis ? t('Listening…') : t('Empty'))}
              </span>
              {session.durationSec > 0 && (
                <span className="sidebar-item-time">{formatTimestamp(session.durationSec)}</span>
              )}
            </span>
          </span>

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
                    <span>{t('Delete')}</span>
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
      aria-label={mode === 'import' ? t('Imported audio sessions') : t('Live sessions')}
      onMouseEnter={isFloating ? onMouseEnter : undefined}
      onMouseLeave={isFloating ? onMouseLeave : undefined}
    >
      <div className="sidebar-top">
        <div className="mode-toggle" role="tablist" aria-label={t('Transcription mode')}>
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
        {pinnedSessions.length > 0 && (
        <Collapsible.Root defaultOpen className="sidebar-section">
          <Collapsible.Trigger className="sidebar-section-header">
            <span>{t('Pinned')}</span>
            <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel className="sidebar-list">
            {pinnedSessions.map(renderSessionRow)}
          </Collapsible.Panel>
        </Collapsible.Root>
        )}

        {recentSessions.length === 0 ? (
          <Collapsible.Root defaultOpen className="sidebar-section">
            <Collapsible.Trigger className="sidebar-section-header">
              <span>{t('Recents')}</span>
              <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
            </Collapsible.Trigger>
            <Collapsible.Panel className="sidebar-list">
              <div className="sidebar-empty-hint">
                {mode === 'import' ? t('No imported files yet') : t('No recent sessions')}
              </div>
            </Collapsible.Panel>
          </Collapsible.Root>
        ) : (
          groupByDay(recentSessions).map((group) => (
            <Collapsible.Root defaultOpen className="sidebar-section" key={group.label}>
              <Collapsible.Trigger className="sidebar-section-header">
                <span>{group.label}</span>
                <ChevronDown size={13} strokeWidth={1.7} className="collapsible-chevron" />
              </Collapsible.Trigger>
              <Collapsible.Panel className="sidebar-list">
                {group.sessions.map(renderSessionRow)}
              </Collapsible.Panel>
            </Collapsible.Root>
          ))
        )}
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

// groupByDay buckets sessions (already newest-first) into Today, Yesterday,
// This week and then one group per month, like a dated notebook index.
function groupByDay(sessions: Session[]): { label: string; sessions: Session[] }[] {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(new Date());
  const day = 24 * 60 * 60 * 1000;
  const groups: { label: string; sessions: Session[] }[] = [];
  for (const session of sessions) {
    const when = new Date(session.updatedAt || session.createdAt);
    const ts = Number.isNaN(when.getTime()) ? today : startOfDay(when);
    let label: string;
    if (ts >= today) label = t('Today');
    else if (ts >= today - day) label = t('Yesterday');
    else if (ts >= today - 6 * day) label = t('This week');
    else label = when.toLocaleDateString(getLocale(), { year: 'numeric', month: 'long' });
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.sessions.push(session);
    else groups.push({ label, sessions: [session] });
  }
  return groups;
}
