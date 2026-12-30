import React, { useEffect, useRef, useState } from 'react';
import { useReduceMotion } from '../../lib/reduceMotion';

/**
 * A figure that runs from what the plane said last to what it says now, over the time between the two, so its height and speed
 * are seen moving (Oliver, 30 Dec 2026). Every value on the way is between two real ones; nothing is run on ahead of the plane.
 */
export function useRolls(v: number, /** when the plane said it */ at: number): { v: number; moving: boolean } {
  const still = useReduceMotion();
  const [now, setNow] = useState(v);
  const cur = useRef({ v, at });
  useEffect(() => {
    const from = cur.current.v, gap = at - cur.current.at;
    cur.current.at = at;
    // a first look, an old one, or a big jump after a quiet spell: simply shown
    if (still || from === v || gap <= 0 || gap > 150_000) {
      cur.current.v = v;
      setNow(v);
      return undefined;
    }
    const start = Date.now(), ms = Math.min(gap, 30_000);
    const id = setInterval(() => {
      const part = Math.min(1, (Date.now() - start) / ms);
      cur.current.v = from + (v - from) * part;
      setNow(cur.current.v);
      if (part >= 1) clearInterval(id);
    }, 200);
    return () => clearInterval(id);
  }, [v, at, still]);
  // (the last few feet are not worth showing one by one: it settles on the figure the plane sent)
  const moving = Math.abs(now - v) > 3;
  return { v: moving ? now : v, moving };
}

/** the same as words, inside a Text */
export default function Rolls({ v, at, show }: { v: number; at: number; show: (v: number, moving: boolean) => string }) {
  const x = useRolls(v, at);
  return <>{show(x.v, x.moving)}</>;
}
