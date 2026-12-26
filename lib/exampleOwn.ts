import type { TransportLeg, TripPlanMeta } from './tripExport';

/** True when a plan differs from the example's: another date, order, nights, a price, a booking or a flight of theirs. */
export function planChanged(plan: Partial<TripPlanMeta> | null | undefined, example: TripPlanMeta, note: string): boolean {
  if (!plan) return false;
  const legsOf = (p: Partial<TripPlanMeta>) => [p.arrivalLeg, p.departureLeg, ...Object.values(p.legsByPair || {})].filter(Boolean) as TransportLeg[];
  const was = legsOf(example);
  return (
    (!!plan.startDate && plan.startDate !== example.startDate) ||
    (!!plan.order?.length && plan.order.join() !== example.order.join()) ||
    Object.entries(plan.nightsByHotel || {}).some(([id, n]) => example.nightsByHotel[id] !== n) ||
    Object.keys(plan.rateByHotel || {}).length > 0 ||
    Object.keys(plan.bookedCheckIn || {}).length > 0 ||
    legsOf(plan).some((l) => l.notes !== note || !!l.connections?.length || !was.some((w) => w.carrier === l.carrier && w.date === l.date))
  );
}
