import { t } from '../i18n';
import { shortcut } from '../platform';
import { Dialog } from '@base-ui/react/dialog';
import { Command } from 'cmdk';
import {
  FileAudio,
  FileText,
  Mic,
  Plus,
  Search,
  Settings,
  SunMoon,
} from 'lucide-react';
import { sessionSearchText, type Session } from '@sokgi/shared/session';

interface SearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessions: Session[];
  isRecording: boolean;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onToggleRecording: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
}

export function SearchModal({
  open,
  onOpenChange,
  sessions,
  isRecording,
  onSelectSession,
  onCreateSession,
  onToggleRecording,
  onOpenSettings,
  onToggleTheme,
}: SearchModalProps) {
  const close = () => onOpenChange(false);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-scrim" />
        <Dialog.Popup className="modal-panel cmdk-dialog-popup" aria-label={t('Search sessions and commands')}>
          <Dialog.Title className="sr-only">{t('Search sessions and commands')}</Dialog.Title>
          <Command className="cmdk-root" loop>
            <div className="search-input-row">
              <Search
                size={15}
                strokeWidth={1.7}
                style={{ color: 'var(--text-secondary)', flexShrink: 0 }}
              />
              <Command.Input
                className="search-input"
                placeholder={t('Search sessions, transcripts, or commands...')}
                autoFocus
              />
            </div>

            <Command.List className="search-results">
              <Command.Empty className="cmdk-empty">
                {t('No matching sessions or commands.')}
              </Command.Empty>

              <Command.Group heading="Sessions" className="cmdk-group">
                {sessions.map((session) => {
                  const snippet =
                    session.segments[0]?.text ?? t('Empty session');
                  const searchableValue = sessionSearchText(session);
                  return (
                    <Command.Item
                      key={session.id}
                      value={searchableValue}
                      className="search-result-item"
                      onSelect={() => {
                        onSelectSession(session.id);
                        close();
                      }}
                    >
                      <div className="cmdk-item-row">
                        {session.kind === 'import' ? (
                          <FileAudio size={14} strokeWidth={1.65} className="cmdk-item-icon" />
                        ) : (
                          <FileText size={14} strokeWidth={1.65} className="cmdk-item-icon" />
                        )}
                        <div className="cmdk-item-text">
                          <span className="search-result-title">{session.title}</span>
                          <span className="search-result-snippet">{snippet}</span>
                        </div>
                      </div>
                    </Command.Item>
                  );
                })}
              </Command.Group>

              <Command.Group heading="Actions" className="cmdk-group">
                <Command.Item
                  value="New Session create"
                  className="search-result-item"
                  onSelect={() => {
                    onCreateSession();
                    close();
                  }}
                >
                  <div className="cmdk-item-row">
                    <Plus size={14} strokeWidth={1.7} className="cmdk-item-icon" />
                    <span className="search-result-title">{t('New Session')}</span>
                    <kbd className="kbd cmdk-kbd">{shortcut('⌘N')}</kbd>
                  </div>
                </Command.Item>

                <Command.Item
                  value="Start Stop Recording toggle microphone"
                  className="search-result-item"
                  onSelect={() => {
                    onToggleRecording();
                    close();
                  }}
                >
                  <div className="cmdk-item-row">
                    <Mic size={14} strokeWidth={1.7} className="cmdk-item-icon" />
                    <span className="search-result-title">
                      {isRecording ? t('Stop Recording') : t('Start Recording')}
                    </span>
                    <kbd className="kbd cmdk-kbd">{shortcut('⌘⇧R')}</kbd>
                  </div>
                </Command.Item>

                <Command.Item
                  value="Toggle Theme Dark Light Nord"
                  className="search-result-item"
                  onSelect={() => {
                    onToggleTheme();
                    close();
                  }}
                >
                  <div className="cmdk-item-row">
                    <SunMoon size={14} strokeWidth={1.7} className="cmdk-item-icon" />
                    <span className="search-result-title">{t('Toggle Dark / Light Theme')}</span>
                  </div>
                </Command.Item>

                <Command.Item
                  value="Open Settings preferences models"
                  className="search-result-item"
                  onSelect={() => {
                    close();
                    onOpenSettings();
                  }}
                >
                  <div className="cmdk-item-row">
                    <Settings size={14} strokeWidth={1.7} className="cmdk-item-icon" />
                    <span className="search-result-title">{t('Open Settings')}</span>
                    <kbd className="kbd cmdk-kbd">{shortcut('⌘,')}</kbd>
                  </div>
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
