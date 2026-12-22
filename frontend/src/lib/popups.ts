import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from 'react';

// Which popup is open. There is room for only one, so opening a menu, a panel
// or a dialog always closes the one before it.
//
// A dropdown list is a second layer: it opens from inside a panel or a dialog,
// and that has to stay. There is also only one list at a time.
type Layer = 'popup' | 'list';
type Open = Record<Layer, string | null>;

/** cancelled = closed with Escape: forget what was typed. */
type OnClose = (cancelled: boolean) => void;

let current: Open = { popup: null, list: null };
const listeners = new Set<() => void>();
const onCloseOf = new Map<string, OnClose>();

function change(next: Open, cancelled = false) {
  const closed = [current.list, current.popup].filter(
    (id) => id !== null && id !== next.list && id !== next.popup,
  );
  current = next;
  for (const id of closed) onCloseOf.get(id!)?.(cancelled);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const showPopup = (id: string) => change({ popup: id, list: null });

export const togglePopup = (id: string) =>
  change({ popup: current.popup === id ? null : id, list: null });

/** Closes everything, except the popups named in keep. */
export function closePopups({ keep = [], cancelled = false }: { keep?: string[]; cancelled?: boolean } = {}) {
  if (current.popup === null || !keep.includes(current.popup)) {
    change({ popup: null, list: null }, cancelled);
  }
}

export const isPopupOpen = () => current.popup !== null || current.list !== null;

/**
 * The open/closed state of one popup, used like useState(false). Give it an id
 * if something else has to open it too. onClose runs whenever it closes, also
 * when that is because another one opened.
 */
export function usePopup({ id, layer = 'popup', onClose }: { id?: string; layer?: Layer; onClose?: OnClose } = {}) {
  const ownId = useId();
  const key = id ?? ownId;
  const open = useSyncExternalStore(subscribe, () => current[layer] === key);

  // Always the newest onClose, without closing and opening again for it.
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });

  const setOpen = useCallback(
    (next: boolean, cancelled = false) => {
      if (next === (current[layer] === key)) return;
      if (layer === 'list') change({ ...current, list: next ? key : null }, cancelled);
      else change({ popup: next ? key : null, list: null }, cancelled);
    },
    [key, layer],
  );

  useEffect(() => {
    onCloseOf.set(key, (cancelled) => latest.current?.(cancelled));
    return () => {
      setOpen(false);
      onCloseOf.delete(key);
    };
  }, [key, setOpen]);

  return [open, setOpen] as const;
}
