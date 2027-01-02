import { router } from 'expo-router';
import React from 'react';
import { AIRLINES } from '../../lib/airlineRoutes';
import { t } from '../../lib/i18n';
import { Choice } from '../SimpleHome';

const A380 = require('../../assets/plane-photos-native/EK-airbus-a380.webp') as number;

/** The way to the globe of airlines, routes and airports, by name, for everybody on Flights and on a flights-first Home. It only had a card on
 *  the full flights-first Home and a "Did you know?", so Oliver could not find it on his own iPhone (2 Jan 2027: "I swapped to flights and
 *  can't see it"). A photo, not a second live map on a page that has one. `low`: a short strip, the name alone */
export function AirlinesPhoto({ low }: { low?: boolean }) {
  return <Choice dim title={t('Airline routes')} sub={low ? '' : t('{n} airlines on a globe', { n: AIRLINES.length })} photo={A380} onPress={() => router.push('/airports' as never)} />;
}
