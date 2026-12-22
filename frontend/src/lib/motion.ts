import { useEffect, useState } from 'react';
import type { Animations } from '@sokgi/shared/session';

/**
 * The Animations setting ends up as <html data-motion="vivid"> or "reduced".
 * styles/motion.css reads it for everything CSS can animate; code that moves
 * things itself asks reducedMotion().
 */
const system = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Applies the setting. The system's own Reduce Motion always wins.
    Call the returned function to stop watching the system. */
export function applyMotion(setting: Animations): () => void {
  const apply = () => {
    const reduced = setting === 'reduced' || system.matches;
    document.documentElement.setAttribute('data-motion', reduced ? 'reduced' : 'vivid');
  };
  apply();
  system.addEventListener('change', apply);
  return () => system.removeEventListener('change', apply);
}

export function reducedMotion(): boolean {
  return document.documentElement.getAttribute('data-motion') === 'reduced';
}

/**
 * Stays true for a moment after `open` turns false, so that a panel is still
 * there to be seen while it slides away.
 */
export function useLinger(open: boolean, ms = 300): boolean {
  const [lingering, setLingering] = useState(open);
  useEffect(() => {
    if (open) {
      setLingering(true);
      return;
    }
    const timer = window.setTimeout(() => setLingering(false), ms);
    return () => window.clearTimeout(timer);
  }, [open, ms]);
  return open || lingering;
}
