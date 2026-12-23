import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import type { Session } from '../domain/session';
import { hasSpeakers } from '../domain/speakers';
import { t } from '../i18n';
import { isPopupOpen, usePopup } from '../lib/popups';
import { shortcut } from '../platform';

interface Tip {
  /** Saved in the settings when it was seen, so don't change it. */
  id: string;
  /** Whether it is useful for this session. */
  fits: (session: Session) => boolean;
  /** What it points at: the last element on the page that matches. */
  target: string;
  title: string;
  text: string;
}

const LONG = 20; // lines

/** In the order in which they are useful. */
const TIPS: Tip[] = [
  {
    id: 'edit',
    fits: () => true,
    target: '.transcript-text--editable',
    title: 'Click a line to correct it',
    text: 'Click the words to change them. Click the time to listen from there.',
  },
  {
    id: 'speakers',
    fits: hasSpeakers,
    target: 'button.speaker-who',
    title: 'Give the speakers names',
    text: 'Click a speaker to type a name. It changes everywhere in this session.',
  },
  {
    id: 'find',
    fits: (session) => session.segments.length >= LONG,
    target: '.topbar-main .export-btn',
    title: 'Find it again, or take it with you',
    text: 'Press ⌘K to search all your sessions. Here you can export the text and the audio.',
  },
];

const WAIT = 1200; // ms, so that a tip doesn't fall into the opening of a page

interface TipsProps {
  session: Session | null;
  /** Not while recording, for example. */
  quiet: boolean;
  seen: string[];
  onSeen: (seen: string[]) => void;
}

/** Short explanations next to what they are about. Each one shows once. */
export function Tips({ session, quiet, seen, onSeen }: TipsProps) {
  const next =
    session && !quiet && session.segments.length > 0
      ? TIPS.find((tip) => !seen.includes(tip.id) && tip.fits(session))
      : undefined;

  const [shown, setShown] = useState<Tip | null>(null);
  const target = useRef<Element | null>(null);
  // However it closes, it was seen: with its button, by a click somewhere else,
  // or because something else opened.
  const [open, setOpen] = usePopup({
    id: 'tip',
    onClose: () => {
      if (shown) onSeen([...seen, shown.id]);
    },
  });

  const show = useEffectEvent((tip: Tip) => {
    const element = [...document.querySelectorAll(tip.target)].at(-1);
    if (!element || isPopupOpen()) return;
    target.current = element;
    setShown(tip);
    setOpen(true);
  });
  const sessionId = session?.id;
  useEffect(() => {
    if (!next || open) return;
    const timer = setTimeout(() => show(next), WAIT);
    return () => clearTimeout(timer);
  }, [next, open, sessionId]);

  return (
    <Popover.Root open={open} onOpenChange={(to) => setOpen(to)}>
      <Popover.Portal>
        <Popover.Positioner anchor={target} align="start" sideOffset={8} collisionPadding={12} className="ui-positioner">
          <Popover.Popup className="ui-popup tip" initialFocus={false} finalFocus={false}>
            {shown && (
              <>
                <Popover.Title className="tip-title">{t(shown.title)}</Popover.Title>
                <Popover.Description className="tip-text">{shortcut(t(shown.text))}</Popover.Description>
                <button type="button" className="dock-pill-btn tip-button" onClick={() => setOpen(false)}>
                  {t('Got it')}
                </button>
              </>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
