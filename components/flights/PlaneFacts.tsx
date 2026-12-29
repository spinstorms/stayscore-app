import { Ionicons } from '@expo/vector-icons';
import { fmtNum } from '../../lib/format';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from '../../lib/TText';
import { t } from '../../lib/i18n';
import { aircraftName } from '../../lib/aircraft';
import { compassWords, countriesUnder, windOnNose } from '../../lib/planeOver';
import type { PlaneNow } from '../../lib/planeMath';
import { countryName, flagEmoji } from '../../lib/regionFlags';
import { showTemp, usesFahrenheit } from '../../lib/temperature';
import { usesMiles } from '../../lib/weatherDetail';

type Pal = { INK: string; SUB: string; LINE: string; TILE: string };

/**
 * Everything the plane itself is sending (Oliver, 27 Dec 2026: "fill out all the info adsb gives. Let's make it data rich"):
 * height, speeds, the air outside, wind, direction, which plane it is, its height all the way and the countries flown over.
 * A figure the plane does not send has no tile, never a dash or a guess.
 */
export default function PlaneFacts({ pos, p, width, now, part }: { /** 'top': height, speed and the air outside in one slim row; 'rest': everything else. The flight card puts the airports between them */ part?: 'top' | 'rest'; pos: PlaneNow; p: Pal; width: number; now: number }) {
  const mi = usesMiles();
  const n = (v: number, step: number) => fmtNum(Math.round(v / step) * step);
  // a figure and its unit stay together, minus first, in Arabic and Farsi
  const ltr = (x: string) => `\u2066${x}\u2069`;
  const high = (m: number) => ltr(mi ? `${n(m * 3.28084, 100)} ft` : `${n(m, 100)} m`);
  const fast = (k: number) => ltr(mi ? `${n(k / 1.609344, 1)} mph` : `${n(k, 1)} km/h`);
  const said = pos.said ?? {};
  const up = said.climbM ?? 0;
  const moving = Math.abs(up) >= 90;
  const rate = mi ? `${n(Math.abs(up) * 3.28084, 100)} ft` : `${n(Math.abs(up), 10)} m`;
  const aim = said.aimM != null && pos.altM != null && Math.abs(said.aimM - pos.altM) > 250 && moving && up > 0 === said.aimM > pos.altM ? high(said.aimM) : null;
  const wind = said.windFrom != null && said.windKmh != null && said.track != null ? windOnNose(said.windFrom, said.windKmh, said.track) : null;
  const type = aircraftName(said.name && !/^[A-Z0-9]{3,4}$/.test(said.type || '') ? said.name : said.type);
  const all = ([
    pos.altM ? { icon: 'cloud-outline', k: t('Height'), v: high(pos.altM), s: moving ? t(up > 0 ? 'Climbing {n} a minute' : 'Coming down {n} a minute', { n: rate }) + (aim ? `, ${t('to {h}', { h: aim })}` : '') : said.climbM == null ? null : t('Flying level') } : null,
    pos.kmh ? { icon: 'speedometer-outline', k: t('Speed'), v: fast(pos.kmh), s: said.airKmh ? t('{s} through the air', { s: fast(said.airKmh) }) : null } : null,
    wind != null ? { icon: 'flag-outline', k: t('Wind'), v: fast(said.windKmh as number), s: Math.abs(wind) < 15 ? t('From the side') : t(wind > 0 ? 'Slowing it down by {s}' : 'Pushing it along by {s}', { s: fast(Math.abs(wind)) }) } : null,
    said.outC != null ? { icon: 'thermometer-outline', k: t('Air outside'), v: ltr(showTemp(said.outC)), s: ltr(usesFahrenheit() ? `${said.outC}°C` : `${Math.round((said.outC * 9) / 5 + 32)}°F`) } : null,
    said.track != null ? { icon: 'compass-outline', k: t('Flying towards'), v: t(compassWords(said.track)), s: said.turn ? t(said.turn === 'left' ? 'Turning left' : 'Turning right') : ltr(`${said.track}°`) } : null,
    said.reg ? { icon: 'airplane-outline', k: t('This plane'), v: said.reg, s: [type, said.built ? t('built {y}', { y: said.built }) : null].filter(Boolean).join(', ') } : null,
  ] as ({ icon: string; k: string; v: string; s: string | null } | null)[]).filter((x) => !!x);
  const isTop = (x: { icon: string }) => /^(cloud|speedometer|thermometer)/.test(x.icon);
  // everything the plane says together, straight under where it is (Oliver, 29 Dec 2026): height, speed and air, then wind, way and plane
  const tiles = part === 'rest' ? [] : all;
  const cols = width >= 400 ? 3 : 2;
  const profile = pos.profile ?? [];
  const top = Math.max(1, pos.altM ?? 0, ...profile.map((x) => x[1]));
  const lands = useMemo(() => countriesUnder(pos.trail ?? []), [pos.trail]);
  const ago = Math.max(0, Math.round((now - pos.at) / 60000));
  const rows = Array.from({ length: Math.ceil(tiles.length / cols) }, (_, i) => tiles.slice(i * cols, i * cols + cols));
  const foot = [said.callsign ? `${t('Call sign')} ${said.callsign}` : null, said.callsign && said.squawk ? t('Radar code {n}', { n: said.squawk }) : null, said.mach ? `Mach ${said.mach.toFixed(2)}` : null].filter(Boolean).join(' · ');
  const source = said.source || 'adsb.lol';
  const line = { borderTopWidth: 1, borderTopColor: p.LINE } as const;
  const pad = { paddingHorizontal: 13, paddingVertical: 9 } as const;
  const small = { fontSize: 14, lineHeight: 18, color: p.SUB } as const;
  if (part === 'top') {
    const lines = [all.filter(isTop), all.filter((x) => !isTop(x))].filter((x) => x.length);
    return lines.length ? (
      <View style={{ marginTop: 12, borderBottomWidth: 1, borderColor: p.LINE }}>
        {lines.map((row) => (
          <View key={row[0].k} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: p.LINE }}>
            {row.map((x, i) => (
              <View key={x.k} accessible style={[{ flex: 1, minWidth: 0, paddingVertical: 10 }, i ? { paddingStart: 10, borderStartWidth: 1, borderStartColor: p.LINE } : null, i < row.length - 1 ? { paddingEnd: 6 } : null]}>
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: p.SUB }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{x.k}</Text>
                <Text style={{ fontSize: 18.5, fontWeight: '900', letterSpacing: -0.3, color: p.INK, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{x.v}</Text>
                {x.s ? <Text style={{ fontSize: 13, lineHeight: 16, color: p.SUB }}>{x.s}</Text> : null}
              </View>
            ))}
            {/* the same three columns in every row */}
            {Array.from({ length: Math.max(0, (lines[0].length === 3 ? 3 : 0) - row.length) }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
          </View>
        ))}
      </View>
    ) : null;
  }
  return (
    <View style={{ marginTop: 12 }}>
      {/* one panel, not a page of boxes, so most of it is seen without scrolling (Oliver, 27 Dec 2026) */}
      <View style={{ backgroundColor: p.TILE, borderRadius: 18, overflow: 'hidden' }}>
        {rows.map((row, r) => (
          <View key={row[0].k} style={[{ flexDirection: 'row' }, r ? line : null]}>
            {row.map((x, i) => (
              <View key={x.k} accessible style={[{ flex: 1 }, pad, i ? { borderStartWidth: 1, borderStartColor: p.LINE } : null]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name={x.icon as never} size={15} color="#E8501A" />
                  <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: p.SUB }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{x.k}</Text>
                </View>
                <Text style={{ fontSize: 20, fontWeight: '900', letterSpacing: -0.4, color: p.INK, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{x.v}</Text>
                {x.s ? <Text style={small}>{x.s}</Text> : null}
              </View>
            ))}
          </View>
        ))}
        {profile.length >= 8 ? (
          <View accessible style={[pad, rows.length ? line : null]}>
            {/* each bar a moment heard; the way the flight goes, so never mirrored in Arabic or Farsi */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: p.SUB }}>{t('Height so far')}</Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: p.INK }}>{t('Highest {h}', { h: high(top) })}</Text>
            </View>
            <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'flex-end', height: 40, gap: 1, marginTop: 6 }}>
              {profile.map((x, i) => <View key={i} style={{ flex: 1, height: Math.max(3, (x[1] / top) * 40), borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: i === profile.length - 1 ? '#E8501A' : '#F3A27F' }} />)}
            </View>
            <View style={{ flexDirection: 'row', direction: 'ltr', justifyContent: 'space-between', marginTop: 3 }}>
              <Text style={small}>{span(profile[profile.length - 1][0] - profile[0][0])}</Text>
              <Text style={small}>{t('Now')}</Text>
            </View>
          </View>
        ) : null}
        {lands.length > 1 || foot ? (
          <View accessible style={[pad, rows.length || profile.length >= 8 ? line : null]}>
            {lands.length > 1 ? (
              <>
                <Text style={{ fontSize: 14, fontWeight: '700', color: p.SUB }}>{t('Flown over so far')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginVertical: 3 }}>
                  {lands.map((c) => <Text key={c} style={{ fontSize: 15, fontWeight: '700', color: p.INK }}>{`${flagEmoji(c)} ${t(countryName(c))}`}</Text>)}
                </View>
              </>
            ) : null}
            {foot ? <Text style={small}>{foot}</Text> : null}
          </View>
        ) : null}
      </View>
      <Text style={[small, { marginTop: 9 }]}>
        {ago < 1 ? t('Sent by the plane just now, heard by {source}.', { source }) : t(ago === 1 ? 'Sent by the plane 1 minute ago, heard by {source}.' : 'Sent by the plane {n} minutes ago, heard by {source}.', { n: ago, source })}{' '}
        {t('On the map, the solid colour is the way it really flew, the paler part is where nobody could hear it, and white is the likely way ahead.')}
      </Text>
    </View>
  );
  function span(m: number) {
    return t('{t} ago', { t: ltr(`${m >= 60 ? `${Math.floor(m / 60)}h ` : ''}${m % 60}m`) });
  }
}
