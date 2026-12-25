import { useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';

const FRAME_MS = 33;

/**
 * Show arriving text at an even pace. The network delivers it in bursts; this
 * speeds up with the backlog, so it never falls more than about a second behind.
 */
export function useReveal(text: string, live: boolean): string {
  const still = useReducedMotion();
  const [shown, setShown] = useState(live ? 0 : text.length);
  const behind = !still && shown < text.length;

  useEffect(() => {
    if (!behind) return;
    const timer = setInterval(() => {
      setShown((n) => n + Math.max(2, Math.ceil((text.length - n) / 24)));
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [behind, text.length]);

  // Hold back half a citation marker, so "[1" never flashes by.
  return behind ? text.slice(0, shown).replace(/\[\d*$/, '') : text;
}
