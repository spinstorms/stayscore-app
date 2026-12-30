/** Guests against critics for the widgets and watches: who scores it higher, and by how much.
 *  Until 30 Dec 2026 this was the wrong way round (guests 95%, critics 84% read "Critics +11"). */
export function guestsOrCritics(guest100: number | null | undefined, critic100: number | null | undefined): { who: 'guests' | 'critics' | 'same'; by: number } | null {
  if (guest100 == null || critic100 == null) return null;
  const d = Math.round(guest100 - critic100);
  return { who: d > 0 ? 'guests' : d < 0 ? 'critics' : 'same', by: Math.abs(d) };
}

/** The other side of "vs our stay" or "vs critics" is the guests alone. For our own stays it was guests and critics
 *  mixed, so W Maldives said "Guests −6" with guests and our stay both on 96%. */
export function gapSides(s: { firstHand: boolean; ours100: number | null; critic100: number | null; guest100: number | null }): { left: number | null; right: number | null } {
  return { left: s.firstHand ? s.ours100 : s.critic100, right: s.guest100 };
}
