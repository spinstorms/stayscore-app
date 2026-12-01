import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';
import { lightImpact } from './haptics';
import { getBestMonths, isBestInMonth } from './insights';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';

export type TransportMode = 'flight' | 'seaplane' | 'boat' | 'train' | 'transfer';

export interface TransportLeg {
  mode: TransportMode;
  carrier?: string;
  duration?: string;
  cost?: number;
  notes?: string;
}

export interface TripPlanMeta {
  startDate?: string; // YYYY-MM-DD
  nightsByHotel: Record<string, number>;
  rateByHotel: Record<string, number>;
  order: string[];
  legsByPair: Record<string, TransportLeg>;
}

export const TRANSPORT_MODES: { key: TransportMode; label: string; emoji: string; icon: string }[] = [
  { key: 'flight', label: 'Flight', emoji: '✈', icon: 'airplane-outline' },
  { key: 'seaplane', label: 'Seaplane', emoji: '🛩', icon: 'paper-plane-outline' },
  { key: 'boat', label: 'Boat / Ferry', emoji: '⛴', icon: 'boat-outline' },
  { key: 'train', label: 'Train', emoji: '🚄', icon: 'train-outline' },
  { key: 'transfer', label: 'Private Car', emoji: '🚘', icon: 'car-outline' },
];

export function legPairKey(fromId: string, toId: string): string {
  return `${fromId}__${toId}`;
}

/** Straight-line Haversine distance in kilometres between two hotels with coordinates. */
export function distanceKmBetween(a: Hotel, b: Hotel): number | null {
  if (
    typeof a.lat !== 'number' ||
    typeof a.lng !== 'number' ||
    typeof b.lat !== 'number' ||
    typeof b.lng !== 'number' ||
    !Number.isFinite(a.lat) ||
    !Number.isFinite(a.lng) ||
    !Number.isFinite(b.lat) ||
    !Number.isFinite(b.lng)
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** Parse indicative numeric nightly rate from priceRange text like "$850+" or "£620–£900". */
export function parseIndicativeRate(priceRange?: string): number | null {
  if (!priceRange) return null;
  const m = priceRange.replace(/,/g, '').match(/(\d{2,5})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 50 && n <= 25000 ? n : null;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function defaultStartDateForMonth(month?: number): string {
  const now = new Date();
  const targetM = month && month >= 1 && month <= 12 ? month : now.getMonth() + 2;
  const normalizedM = ((targetM - 1) % 12) + 1;
  const year = normalizedM <= now.getMonth() + 1 ? now.getFullYear() + 1 : now.getFullYear();
  const mm = String(normalizedM).padStart(2, '0');
  return `${year}-${mm}-10`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || new Date().getFullYear(), (m || 1) - 1, d || 1));
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDateIso(iso: string): string {
  const dt = parseIsoDate(iso);
  return `${MONTHS_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

export function formatFullDateIso(iso: string): string {
  const dt = parseIsoDate(iso);
  return `${MONTHS_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
}

export interface ScheduledStop {
  hotel: Hotel;
  stopNumber: number;
  nights: number;
  checkIn: string;
  checkOut: string;
  rangeLabel: string;
  nightlyRate: number | null;
  stopCost: number | null;
}

export function computeTripSchedule(
  startDateIso: string,
  stops: Hotel[],
  nightsByHotel: Record<string, number>,
  rateByHotel: Record<string, number>
): ScheduledStop[] {
  let cursor = startDateIso;
  return stops.map((hotel, idx) => {
    const nights = Math.max(1, nightsByHotel[hotel.id] ?? 3);
    const checkIn = cursor;
    const checkOut = addDaysIso(cursor, nights);
    cursor = checkOut;
    const customRate = rateByHotel[hotel.id];
    const nightlyRate =
      typeof customRate === 'number' && customRate > 0 ? customRate : parseIndicativeRate(hotel.priceRange);
    return {
      hotel,
      stopNumber: idx + 1,
      nights,
      checkIn,
      checkOut,
      rangeLabel: `${formatShortDateIso(checkIn)} – ${formatShortDateIso(checkOut)}`,
      nightlyRate,
      stopCost: nightlyRate != null ? nightlyRate * nights : null,
    };
  });
}

function icsEscape(s: string): string {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(iso: string): string {
  return iso.replace(/-/g, '');
}

/**
 * Generates an RFC 5545 `.ics` calendar string containing all hotel stays
 * (dates, address, StayOdds %, price estimate, link) plus transport legs between stops.
 */
export function generateTripIcs(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  targetMonth?: number;
}): string {
  const { tripName, schedule, legsByPair, targetMonth } = opts;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StayOdds//Trip Builder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(tripName)}`,
  ];

  schedule.forEach((item, idx) => {
    const { hotel, stopNumber, nights, checkIn, checkOut, nightlyRate, stopCost } = item;
    const odds = computeStayOdds(hotel).greatStayOdds;
    const best = getBestMonths(hotel);
    const seasonNote = targetMonth
      ? isBestInMonth(hotel, targetMonth)
        ? 'Best Season ✓'
        : `Off-Peak (Best: ${best.shortLabel})`
      : `Best Months: ${best.shortLabel}`;
    const hotelUrl = `https://stayodds.com/stayodds/${encodeURIComponent(hotel.id)}/`;

    const descParts = [
      `Trip: ${tripName} (Stop ${stopNumber} of ${schedule.length})`,
      `Stay: ${nights} night${nights === 1 ? '' : 's'} (${formatFullDateIso(checkIn)} – ${formatFullDateIso(checkOut)})`,
      odds != null ? `StayOdds: ${odds}%` : null,
      seasonNote,
      nightlyRate != null && stopCost != null
        ? `Estimated Rate: $${nightlyRate.toLocaleString()}/night · Total ~$${stopCost.toLocaleString()}`
        : hotel.priceRange
          ? `Indicative Rate: ${hotel.priceRange}`
          : null,
      `Breakdown & live prices: ${hotelUrl}`,
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:stayodds-stop-${hotel.id}-${icsDate(checkIn)}@stayodds.com`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${icsDate(checkIn)}`,
      `DTEND;VALUE=DATE:${icsDate(checkOut)}`,
      `SUMMARY:${icsEscape(`🏨 ${hotel.name} (${nights}n)`)}`,
      `LOCATION:${icsEscape(`${hotel.name}, ${hotel.location}, ${hotel.country}`)}`,
      `DESCRIPTION:${icsEscape(descParts.join('\n'))}`,
      `URL:${hotelUrl}`,
      'END:VEVENT'
    );

    const next = schedule[idx + 1];
    if (next) {
      const leg = legsByPair[legPairKey(hotel.id, next.hotel.id)];
      const dist = distanceKmBetween(hotel, next.hotel);
      if (leg) {
        const modeObj = TRANSPORT_MODES.find((m) => m.key === leg.mode) || TRANSPORT_MODES[0];
        const legDesc = [
          `${modeObj.emoji} ${modeObj.label}: ${hotel.location} → ${next.hotel.location}`,
          leg.carrier ? `Carrier / Details: ${leg.carrier}` : null,
          leg.duration ? `Duration: ${leg.duration}` : null,
          dist != null ? `Distance: ~${dist.toLocaleString()} km` : null,
          leg.cost ? `Estimated Cost: $${leg.cost.toLocaleString()}` : null,
          leg.notes ? `Notes: ${leg.notes}` : null,
        ].filter(Boolean);

        lines.push(
          'BEGIN:VEVENT',
          `UID:stayodds-leg-${hotel.id}-${next.hotel.id}-${icsDate(checkOut)}@stayodds.com`,
          `DTSTAMP:${nowStamp}`,
          `DTSTART;VALUE=DATE:${icsDate(checkOut)}`,
          `DTEND;VALUE=DATE:${icsDate(addDaysIso(checkOut, 1))}`,
          `SUMMARY:${icsEscape(`${modeObj.emoji} Transfer: ${hotel.location} → ${next.hotel.location}${leg.carrier ? ` (${leg.carrier})` : ''}`)}`,
          `DESCRIPTION:${icsEscape(legDesc.join('\n'))}`,
          'END:VEVENT'
        );
      }
    }
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function buildTripSummaryText(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
}): { text: string; compareUrl: string } {
  const { tripName, schedule, legsByPair } = opts;
  const top = schedule.slice(0, 3).map((s) => s.hotel);
  const compareUrl =
    top.length === 1
      ? `https://stayodds.com/stayodds/${encodeURIComponent(top[0].id)}/`
      : top.length >= 2
        ? `https://stayodds.com/?${top
            .map((h, i) => `${['a', 'b', 'c'][i]}=${encodeURIComponent(h.id)}`)
            .join('&')}`
        : 'https://stayodds.com/';

  let hotelTotal = 0;
  let transportTotal = 0;
  const totalNights = schedule.reduce((s, x) => s + x.nights, 0);
  const lines: string[] = [
    `✈️ ${tripName.toUpperCase()} — StayOdds Itinerary`,
    `${schedule.length} stops · ${totalNights} nights${schedule[0] ? ` · Starts ${formatFullDateIso(schedule[0].checkIn)}` : ''}`,
    '',
  ];

  schedule.forEach((item, idx) => {
    const odds = computeStayOdds(item.hotel).greatStayOdds;
    if (item.stopCost != null) hotelTotal += item.stopCost;
    lines.push(
      `STOP ${item.stopNumber}: ${item.hotel.name} (${item.hotel.location}, ${item.hotel.country})`,
      `  Dates: ${item.rangeLabel} (${item.nights} night${item.nights === 1 ? '' : 's'})`,
      `  StayOdds: ${odds != null ? `${odds}%` : '—'}${item.stopCost != null ? ` · Est. $${item.stopCost.toLocaleString()} ($${item.nightlyRate}/nt)` : ''}`,
      `  Link: https://stayodds.com/stayodds/${encodeURIComponent(item.hotel.id)}/`
    );
    const next = schedule[idx + 1];
    if (next) {
      const leg = legsByPair[legPairKey(item.hotel.id, next.hotel.id)];
      const dist = distanceKmBetween(item.hotel, next.hotel);
      if (leg) {
        if (leg.cost) transportTotal += leg.cost;
        const m = TRANSPORT_MODES.find((x) => x.key === leg.mode) || TRANSPORT_MODES[0];
        lines.push(
          `  ↳ ${m.emoji} ${m.label}: ${[leg.carrier, leg.duration, dist != null ? `~${dist} km` : null, leg.cost ? `$${leg.cost}` : null].filter(Boolean).join(' · ')}`
        );
      } else if (dist != null) {
        lines.push(`  ↳ Transfer: ~${dist.toLocaleString()} km to ${next.hotel.location}`);
      }
    }
    lines.push('');
  });

  if (hotelTotal > 0 || transportTotal > 0) {
    lines.push(
      `Estimated Total: $${(hotelTotal + transportTotal).toLocaleString()}` +
        (transportTotal > 0 ? ` (Hotels $${hotelTotal.toLocaleString()} + Transport $${transportTotal.toLocaleString()})` : '')
    );
  }
  lines.push(`Compare on StayOdds: ${compareUrl}`);
  return { text: lines.join('\n'), compareUrl };
}

export async function exportTripToCalendarIcs(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  targetMonth?: number;
}): Promise<boolean> {
  if (!opts.schedule.length) return false;
  lightImpact();
  const ics = generateTripIcs(opts);
  const slug = opts.tripName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
  const filename = `stayodds-${slug}.ics`;

  if (Platform.OS === 'web') {
    try {
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const file = new File(Paths.cache, filename);
    if (!file.exists) file.create();
    await file.write(ics);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/calendar',
        UTI: 'com.apple.ical.ics',
        dialogTitle: `Save ${opts.tripName} to Calendar`,
      });
      return true;
    }
    await Share.share({ title: `${opts.tripName}.ics`, message: ics });
    return true;
  } catch {
    return false;
  }
}

export async function exportTripItinerary(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
}): Promise<boolean> {
  if (!opts.schedule.length) return false;
  lightImpact();
  const { text, compareUrl } = buildTripSummaryText(opts);
  await Clipboard.setStringAsync(text).catch(() => {});

  if (Platform.OS === 'web') {
    try {
      const slug = opts.tripName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `stayodds-${slug}-itinerary.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return true;
    }
  }

  try {
    await Share.share({
      title: `${opts.tripName} — StayOdds Itinerary`,
      message: text,
      url: compareUrl,
    });
    return true;
  } catch {
    return true;
  }
}
