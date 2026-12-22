import { useEffect, useRef, useState } from 'react';
import { useLinger } from '../lib/motion';
import { isMac } from '../platform';
import { usePeek } from './usePeek';

// The top bar's left half shares the sidebar's width. The macOS window buttons,
// the sidebar toggle and back/forward need 193px, so don't go below that.
const MIN_WIDTH = 200;
const DEFAULT_WIDTH = 264;
// The mode switch is in the top bar too, if there is room. On the Mac the window
// buttons are there as well, so in a narrow sidebar it moves down into it.
const SWITCH_WIDTH = isMac ? 256 : 0;
const MAX_WIDTH = 440;
const WIDTH_KEY = 'sokgi:sidebar-width';

// Narrower than this, a docked side panel leaves too little room for the text.
const COMPACT_WINDOW = window.matchMedia('(width < 880px)');

const allowed = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

function savedWidth(): number {
  try {
    const saved = Number(window.localStorage.getItem(WIDTH_KEY) || NaN);
    if (Number.isFinite(saved)) return allowed(saved);
  } catch {
    // Without storage, the sidebar just starts at its default width.
  }
  return DEFAULT_WIDTH;
}

function saveWidth(width: number) {
  try {
    window.localStorage.setItem(WIDTH_KEY, String(width));
  } catch {
    // See savedWidth.
  }
}

/** The width of the left sidebar, which can be dragged. */
function useWidth() {
  const [width, setWidth] = useState(savedWidth);
  const [resizing, setResizing] = useState(false);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setResizing(true);
    document.body.classList.add('is-resizing-sidebar');

    let latest = width;
    const onMouseMove = (move: MouseEvent) => {
      latest = allowed(Math.round(move.clientX));
      setWidth(latest);
    };
    const onMouseUp = () => {
      setResizing(false);
      document.body.classList.remove('is-resizing-sidebar');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      saveWidth(latest);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const resetWidth = () => {
    setWidth(DEFAULT_WIDTH);
    saveWidth(DEFAULT_WIDTH);
  };

  return { width, resizing, startResize, resetWidth };
}

/**
 * The panels on both sides. Each is open (it has its own place), or it floats
 * out over the page while the mouse is on its button ("peeking").
 */
export function useSidebars() {
  const [compact, setCompact] = useState(COMPACT_WINDOW.matches);
  const [leftOpen, setLeftOpen] = useState(!compact);
  const [rightOpen, setRightOpen] = useState(false);
  // Opened with a click while it was floating: it is there already, so it
  // doesn't slide in once more.
  const [fromPeek, setFromPeek] = useState(false);
  const leftPeek = usePeek(!leftOpen);
  const rightPeek = usePeek(compact);
  const width = useWidth();

  // Closed panels stay a moment longer, so you can see them slide away.
  const showLeft = useLinger(leftOpen || leftPeek.peeking);
  const showRight = useLinger(rightOpen || rightPeek.peeking);

  // In a small window the panels only float. The ones that were open come back
  // when the window is wide enough again.
  const openNow = useRef({ left: true, right: false });
  openNow.current = { left: leftOpen, right: rightOpen };
  const openBefore = useRef({ left: true, right: false });
  const closeLeftPeek = leftPeek.close;
  const closeRightPeek = rightPeek.close;
  useEffect(() => {
    const onChange = (e: MediaQueryListEvent) => {
      setCompact(e.matches);
      closeLeftPeek();
      closeRightPeek();
      if (e.matches) openBefore.current = openNow.current;
      setLeftOpen(!e.matches && openBefore.current.left);
      setRightOpen(!e.matches && openBefore.current.right);
    };
    COMPACT_WINDOW.addEventListener('change', onChange);
    return () => COMPACT_WINDOW.removeEventListener('change', onChange);
  }, [closeLeftPeek, closeRightPeek]);

  return {
    /** The window is too small for panels that have their own place. */
    compact,
    left: {
      ...width,
      hasSwitchInBar: width.width >= SWITCH_WIDTH,
      open: leftOpen,
      fromPeek,
      /** It is there to be seen, even if it is just sliding away. */
      show: showLeft,
      floating: !leftOpen && leftPeek.peeking,
      toggle: () => {
        if (compact) return;
        setFromPeek(leftPeek.peeking);
        leftPeek.close();
        setLeftOpen((open) => !open);
      },
      // Two floating panels would overlap in a small window: one at a time.
      enter: () => {
        rightPeek.close();
        leftPeek.enter();
      },
      leave: leftPeek.leave,
    },
    right: {
      open: rightOpen,
      show: showRight,
      floating: !rightOpen && rightPeek.peeking,
      toggle: () => {
        if (!compact) setRightOpen((open) => !open);
      },
      enter: rightPeek.enter,
      leave: rightPeek.leave,
    },
  };
}
