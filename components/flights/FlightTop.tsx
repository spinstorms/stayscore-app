import React from 'react';
import { airportTimeZone } from '../../lib/airports';
import { calendarDaysUntil, inTime, timeLength } from '../../lib/countdown';
import { cityPhoto } from '../../lib/countryPhotos';
import { getLanguage, t } from '../../lib/i18n';
import { airportTown } from '../../lib/legSlots';
import { placeAt, usePlacePhoto } from '../../lib/placeGuide';
import type { TransportLeg } from '../../lib/tripExport';
import { AirlineBadge } from '../AirlineBadge';
import { PhotoTop } from '../PhotoTop';

const GLOBE = require('../../assets/images/home-flights.webp') as number;
/** with no flight coming up, one of these each day: real places with a wide photo of their own */
const IDEAS = ['LIS', 'HND', 'VCE', 'IST', 'BCN', 'ATH', 'VIE', 'SFO', 'NCE', 'EDI'];

/**
 * The top of Flights, and of Home for people who came for the flights: where you fly next, never a hotel (Oliver, 2 Jan 2027: "We
 * don't want them to see Hotel Christopher ... because now they've clicked on the flights option"). No flight: a city and "Where next?".
 */
export function FlightTop({ leg, count, who, status, wait, onPress, onAdd, ...at }: {
  leg?: TransportLeg | null;
  /** the days left lead the page; otherwise the place does, as the card under it counts */
  count?: boolean;
  who?: string;
  status?: string;
  /** the flights are still being read */
  wait?: boolean;
  onPress?: () => void;
  onAdd?: () => void;
} & Pick<React.ComponentProps<typeof PhotoTop>, 'top' | 'left' | 'right' | 'minHeight' | 'actions' | 'lead' | 'quick' | 'foot'>) {
  // eslint-disable-next-line react-hooks/purity
  const idea = IDEAS[Math.floor(Date.now() / 86400000) % IDEAS.length];
  const { photo } = usePlacePhoto(placeAt(leg?.toCode), Boolean(leg));
  if (!leg) return <PhotoTop {...at} photo={wait ? GLOBE : cityPhoto(idea) ?? GLOBE} placeholder={GLOBE} title={wait ? t('My Flights') : t('Where next?')} onPress={wait ? undefined : onAdd} label={t('Add a flight')} />;
  const town = airportTown(leg.toCode) || leg.toCode || '', days = Math.max(0, calendarDaysUntil(leg.date) ?? 0);
  const date = leg.date ? new Intl.DateTimeFormat(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: airportTimeZone(leg.fromCode) || undefined }).format(new Date(`${leg.date}T${leg.departTime && /^\d\d:\d\d/.test(leg.departTime) ? leg.departTime.slice(0, 5) : '12:00'}:00`)).replace(',', '') : '';
  const note = [who, date, (leg.carrier || '').toUpperCase(), status].filter(Boolean).join(', ');
  return (
    <PhotoTop
      {...at}
      photo={(photo as React.ComponentProps<typeof PhotoTop>['photo']) ?? GLOBE}
      placeholder={GLOBE}
      big={count}
      title={count ? (days < 2 ? inTime(days) : timeLength(days)) : town}
      sub={count ? t('to {place}', { place: town }) : note}
      note={count ? note : undefined}
      /* the card under it carries the airline's logo when the days do not lead */
      end={count ? <AirlineBadge carrier={leg.carrier} height={34} /> : undefined}
      onPress={onPress}
      label={[town, inTime(days), note].filter(Boolean).join(', ')}
    />
  );
}
