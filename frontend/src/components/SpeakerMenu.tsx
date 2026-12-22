import { t } from '../i18n';
import { useState } from 'react';
import { usePopup } from '../lib/popups';
import { Popover } from '@base-ui/react/popover';
import { UserPlus } from 'lucide-react';
import {
  speakerInitial,
  speakerName,
  type Speaker,
  type SpeakerNames,
} from '@sokgi/shared/speakers';

const COLORS = 8; // --speaker-1 to --speaker-8 in tokens.css

/** The round picture: the first letter of the name, or the speaker's number. */
export function SpeakerAvatar({ speaker, names }: { speaker: Speaker; names: SpeakerNames }) {
  const color = speaker
    ? `var(--speaker-${((Number(speaker) - 1) % COLORS) + 1})`
    : 'var(--text-tertiary)';
  return (
    <span className="speaker-avatar" style={{ backgroundColor: color }} aria-hidden="true">
      {speakerInitial(speaker, names)}
    </span>
  );
}

interface SpeakerMenuProps {
  speaker: Speaker;
  names: SpeakerNames;
  /** Everyone in this session. */
  people: string[];
  onRename: (name: string) => void;
  /** Someone else said this part. null stands for somebody new. */
  onReassign: (speaker: string | null) => void;
}

/** The picture and name above a block. Click it to rename the speaker, or to
    say that this part was someone else. */
export function SpeakerMenu({ speaker, names, people, onRename, onReassign }: SpeakerMenuProps) {
  const [draft, setDraft] = useState('');
  const name = speakerName(speaker, names);
  const saved = speaker ? (names[speaker] ?? '') : '';

  // Closing the box keeps the new name, unless it was closed with Escape.
  const [open, setOpen] = usePopup({
    onClose: (cancelled) => {
      if (!cancelled && speaker && draft.trim() !== saved) onRename(draft.trim());
    },
  });
  const reassign = (to: string | null) => {
    setOpen(false, true);
    onReassign(to);
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, details) => {
        if (next) setDraft(saved);
        setOpen(next, details.reason === 'escape-key');
      }}
    >
      <Popover.Trigger className="speaker-who" title={t('Change speaker')}>
        <SpeakerAvatar speaker={speaker} names={names} />
        <span className="speaker-name">{name}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={6} className="ui-positioner">
          <Popover.Popup className="ui-popup speaker-popup">
            {speaker && (
              <form
                className="popover-field"
                onSubmit={(e) => {
                  e.preventDefault();
                  setOpen(false);
                }}
              >
                <label className="popover-label" htmlFor="speaker-name-input">
                  {t('Name')}
                </label>
                <input
                  id="speaker-name-input"
                  className="popover-input"
                  value={draft}
                  placeholder={t('Speaker {n}', { n: speaker })}
                  autoComplete="off"
                  onChange={(e) => setDraft(e.target.value)}
                />
              </form>
            )}
            <div className="popover-field popover-field--heading">
              <span className="popover-label">{t('This part was someone else')}</span>
            </div>
            {people
              .filter((p) => p !== speaker)
              .map((p) => (
                <button key={p} type="button" className="ui-menu-item" onClick={() => reassign(p)}>
                  <SpeakerAvatar speaker={p} names={names} />
                  <span>{speakerName(p, names)}</span>
                </button>
              ))}
            <button type="button" className="ui-menu-item" onClick={() => reassign(null)}>
              <span className="speaker-avatar speaker-avatar--new">
                <UserPlus size={12} strokeWidth={1.9} />
              </span>
              <span>{t('New speaker')}</span>
            </button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
