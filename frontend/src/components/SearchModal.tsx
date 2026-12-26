import { useEffect, useRef, useState, type ReactNode } from 'react';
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
  type LucideIcon,
} from 'lucide-react';
import type { SearchHit, SearchItem, SearchResults, Session } from '../domain/session';
import { backend, isNative } from '../lib/backend';
import { showError } from '../lib/errors';
import { find } from '../lib/search';
import { saves } from '../lib/saves';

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

export function SearchModal(props: SearchModalProps) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-scrim" />
        <Dialog.Popup className="modal-panel cmdk-dialog-popup" aria-label={t('Search sessions and commands')}>
          <Dialog.Title className="sr-only">{t('Search sessions and commands')}</Dialog.Title>
          <SearchBody {...props} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** lines are more words that find the command, also in English. */
interface AppCommand extends SearchItem {
  Icon: LucideIcon;
  keys?: string;
  run: () => void;
}

/** Everything, for when nothing is typed yet. */
const hit = (id: string, title: string, snippet = ''): SearchHit => ({
  id,
  title,
  titleMarks: [],
  snippet,
  snippetMarks: [],
  score: 0,
});

/** This is made anew each time the window opens, so it always starts empty. */
function SearchBody({
  onOpenChange,
  sessions,
  isRecording,
  onSelectSession,
  onCreateSession,
  onToggleRecording,
  onOpenSettings,
  onToggleTheme,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<SearchResults | null>(null);
  const [chosen, setChosen] = useState('');
  const lastSearch = useRef(0);
  const ready = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    if (isNative()) {
      ready.current = saves.idle().then(() => backend.openSearch()).then(
        () => true,
        (err) => { showError(err); return false; },
      );
    }
  }, []);

  const commands: AppCommand[] = [
    {
      id: 'new',
      title: t('New Session'),
      lines: ['New Session create'],
      Icon: Plus,
      keys: '⌘N',
      run: onCreateSession,
    },
    {
      id: 'record',
      title: isRecording ? t('Stop Recording') : t('Start Recording'),
      lines: ['Start Stop Recording toggle microphone'],
      Icon: Mic,
      keys: '⌘⇧R',
      run: onToggleRecording,
    },
    {
      id: 'theme',
      title: t('Toggle Dark / Light Theme'),
      lines: ['Toggle Theme Dark Light'],
      Icon: SunMoon,
      run: onToggleTheme,
    },
    {
      id: 'settings',
      title: t('Open Settings'),
      lines: ['Open Settings preferences models'],
      Icon: Settings,
      keys: '⌘,',
      run: onOpenSettings,
    },
  ];

  const changeQuery = async (text: string) => {
    setQuery(text);
    const search = ++lastSearch.current;
    let results: SearchResults | null = null;
    if (text.trim()) {
      try {
        if (ready.current && !(await ready.current)) return;
        if (search !== lastSearch.current) return;
        results = await find(text, sessions, commands.map(({ id, title, lines }) => ({ id, title, lines })));
      } catch (err) {
        showError(err);
        return;
      }
    }
    if (search !== lastSearch.current) return; // More was typed in the meantime.
    setFound(results);
    const [first] = results ? inOrder(results) : [];
    setChosen(first?.hits[0] ? `${first.kind}:${first.hits[0].id}` : '');
  };

  const groups = inOrder(
    found ?? {
      sessions: sessions.map((s) => hit(s.id, s.title, s.segments[0]?.text)),
      commands: commands.map((c) => hit(c.id, c.title)),
    },
  );
  const close = () => onOpenChange(false);

  const sessionRow = (result: SearchHit) => {
    const session = sessions.find((s) => s.id === result.id);
    if (!session) return null; // Deleted since the window opened.
    const Icon = session.kind === 'import' ? FileAudio : FileText;
    return (
      <Command.Item
        key={result.id}
        value={`sessions:${result.id}`}
        className="search-result-item"
        onSelect={() => {
          onSelectSession(result.id);
          close();
        }}
      >
        <div className="cmdk-item-row">
          <Icon size={14} strokeWidth={1.65} className="cmdk-item-icon" />
          <div className="cmdk-item-text">
            <span className="search-result-title">{marked(result.title, result.titleMarks)}</span>
            <span className="search-result-snippet">
              {result.snippet ? marked(result.snippet, result.snippetMarks) : t('Empty session')}
            </span>
          </div>
        </div>
      </Command.Item>
    );
  };

  const commandRow = (result: SearchHit) => {
    const command = commands.find((c) => c.id === result.id);
    if (!command) return null;
    const { Icon, keys, run } = command;
    return (
      <Command.Item
        key={result.id}
        value={`commands:${result.id}`}
        className="search-result-item"
        onSelect={() => {
          close();
          run();
        }}
      >
        <div className="cmdk-item-row">
          <Icon size={14} strokeWidth={1.7} className="cmdk-item-icon" />
          <span className="search-result-title">{marked(result.title, result.titleMarks)}</span>
          {keys && <kbd className="kbd cmdk-kbd">{shortcut(keys)}</kbd>}
        </div>
      </Command.Item>
    );
  };

  return (
    <Command className="cmdk-root" loop shouldFilter={false} value={chosen} onValueChange={setChosen}>
      <div className="search-input-row">
        <Search
          size={16}
          strokeWidth={1.7}
          style={{ color: 'var(--text-secondary)', flexShrink: 0 }}
        />
        <Command.Input
          className="search-input"
          placeholder={t('Search sessions, transcripts, or commands...')}
          autoFocus
          value={query}
          onValueChange={(text) => void changeQuery(text)}
        />
      </div>

      <Command.List className="search-results">
        <Command.Empty className="cmdk-empty">
          {t('No matching sessions or commands.')}
        </Command.Empty>
        {groups.map(({ kind, hits }) => (
          <Command.Group key={kind} heading={kind === 'sessions' ? 'Sessions' : 'Actions'} className="cmdk-group">
            {hits.map(kind === 'sessions' ? sessionRow : commandRow)}
          </Command.Group>
        ))}
      </Command.List>
    </Command>
  );
}

/** The groups that have anything. The one with the best match comes first. */
function inOrder({ sessions, commands }: SearchResults) {
  const groups = [
    { kind: 'sessions' as const, hits: sessions },
    { kind: 'commands' as const, hits: commands },
  ].filter((group) => group.hits.length > 0);
  // With the same score, a command is more likely meant than a session.
  if (groups.length === 2 && commands[0].score > 0 && commands[0].score >= sessions[0].score) groups.reverse();
  return groups;
}

/** The text with the letters at these places set off from the others. */
function marked(text: string, places: number[]): ReactNode {
  if (places.length === 0) return text;
  const on = new Set(places);
  const parts: { text: string; on: boolean }[] = [];
  // Array.from splits a text into the same letters as Go, also with emoji.
  Array.from(text).forEach((letter, i) => {
    const last = parts.at(-1);
    if (last?.on === on.has(i)) last.text += letter;
    else parts.push({ text: letter, on: on.has(i) });
  });
  return parts.map((part, i) => (part.on ? <mark key={i}>{part.text}</mark> : part.text));
}
