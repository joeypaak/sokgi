// Right-click menus: the system's own, opened by Go with our items.
import type { MouseEvent as ReactMouseEvent } from 'react';
import { toast } from 'sonner';
import { backend, isNative } from './backend';
import { closePopups } from './popups';

/** false leaves the item out; 'line' separates groups. */
type MenuEntry = { label: string; onClick: () => void } | 'line' | false;

let open = { menu: 0, entries: [] as Exclude<MenuEntry, false>[] };
let selectionBefore: Range | null = null;

/** Text boxes keep the menu they have: Paste and spelling corrections are in it. */
const isTextBox = (target: EventTarget | null) =>
  target instanceof Element && target.closest('textarea, input') !== null;

export function startContextMenus() {
  if (!isNative()) return;

  // Without this, the menu of a web page opens ("Reload", and so on).
  window.addEventListener('contextmenu', (e) => {
    if (!isTextBox(e.target)) e.preventDefault();
  });

  // A right-click on a word selects it before the contextmenu event comes, so
  // remember here what the person had selected.
  window.addEventListener(
    'mousedown',
    () => {
      const selection = window.getSelection();
      selectionBefore = selection && !selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : null;
    },
    true,
  );

  void backend.onMenuPicked(({ menu, item }) => {
    const entry = menu === open.menu ? open.entries[item] : undefined;
    if (entry && entry !== 'line') entry.onClick();
  });
}

/** For onContextMenu. The element stays highlighted while its menu is open. */
export function openContextMenu(e: ReactMouseEvent<HTMLElement>, entries: MenuEntry[]) {
  if (!isNative() || isTextBox(e.target)) return;
  closePopups();

  open = { menu: open.menu + 1, entries: entries.filter((entry) => entry !== false) };
  const labels = open.entries.map((entry) => (entry === 'line' ? '' : entry.label));
  const element = e.currentTarget;
  element.dataset.menuOpen = '';
  backend
    .showMenu(open.menu, labels, Math.round(e.clientX), Math.round(e.clientY))
    .catch((err) => toast.error(String(err)))
    .finally(() => delete element.dataset.menuOpen);
}

/**
 * The selected text, if the right-click was on it. Otherwise "", and the word
 * that WebKit has just selected by itself is let go.
 */
export function clickedSelection(e: ReactMouseEvent): string {
  const onIt = [...(selectionBefore?.getClientRects() ?? [])].some(
    (r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom,
  );
  if (onIt) return selectionBefore!.toString();
  window.getSelection()?.removeAllRanges();
  return '';
}
