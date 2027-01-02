import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { cityPhoto, countryPhoto } from '../lib/countryPhotos';
import { Image } from './SafeImage';

const HOME = 'https://stayodds.com/', TWIN = 'https://uncharteditinerary.com/';
const both = (p: number | { uri: string } | null) => !p ? [] : typeof p === 'number' || !p.uri.startsWith(HOME) ? [p] : [p, { uri: p.uri.replace(HOME, TWIN) }];

/** an airport's town, filling its box. One that does not arrive gives way to the next: our other website's copy, then the country. Never a plain blue box
 *  (Oliver, 2 Jan 2027: "the photo for Helsinki on the airport board seems to have vanished") */
export function TownPhoto({ code, iso }: { code: string; iso: string }) {
  const all = [...both(cityPhoto(code)), ...both(countryPhoto(iso))], [at, setAt] = useState(0), key = `${code}${iso}`, [was, setWas] = useState(key);
  if (was !== key) { setWas(key); setAt(0); }
  const now = all[at];
  return now ? <Image key={at} source={now} onError={() => setAt((n) => n + 1)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" transition={200} /> : null;
}
