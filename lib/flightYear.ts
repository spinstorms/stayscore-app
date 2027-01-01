/** The year a flight belongs to: the date it leaves, where it leaves. Sydney at 06:00 on 1 January counted for the year before on a phone in London (1 Jan 2027). */
export function flightYear(f: { dep: number; leg?: { date?: string } }): number {
  const y = Number(/^(\d{4})-\d{2}-\d{2}/.exec(f.leg?.date || '')?.[1]);
  return y || new Date(f.dep).getFullYear();
}
