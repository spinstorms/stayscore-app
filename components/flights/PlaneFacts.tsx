import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from '../../lib/TText';
import { t } from '../../lib/i18n';
import { aircraftName } from '../../lib/aircraft';
import { compassWords, countriesUnder } from '../../lib/planeOver';
import type { PlaneNow } from '../../lib/planeMath';
import { countryName, flagEmoji } from '../../lib/regionFlags';
import { showTemp, usesFahrenheit } from '../../lib/temperature';
import LivePanel, { type LivePal } from './LivePanel';

/**
 * Everything the plane itself is sending (Oliver, 27 Dec 2026: "fill out all the info adsb gives. Let's make it data rich"):
 * its height, speed and wind as pictures (LivePanel), then the air outside, the way it flies and which plane it is, then the
 * countries flown over. A figure the plane does not send is left out, never a dash or a guess.
 */
export default function PlaneFacts({ pos, p, width, now, lands }: { pos: PlaneNow; p: LivePal & { TILE: string }; width: number; now: number; /** when it is due down, in ms */ lands: number }) {
  // a figure and its unit stay together, minus first, in Arabic and Farsi
  const ltr = (x: string) => `\u2066${x}\u2069`;
  const said = pos.said ?? {};
  const type = aircraftName(said.name && !/^[A-Z0-9]{3,4}$/.test(said.type || '') ? said.name : said.type);
  const facts = ([
    said.outC != null ? { k: t('Air outside'), v: ltr(showTemp(said.outC)), s: ltr(usesFahrenheit() ? `${said.outC}°C` : `${Math.round((said.outC * 9) / 5 + 32)}°F`) } : null,
    // (with no wind to show, the compass above says it)
    said.track != null && said.windFrom != null && said.windKmh != null ? { k: t('Flying towards'), v: t(compassWords(said.track)), s: said.turn ? t(said.turn === 'left' ? 'Turning left' : 'Turning right') : ltr(`${said.track}°`) } : null,
    said.reg ? { k: t('This plane'), v: said.reg, s: [type, said.built ? t('built {y}', { y: said.built }) : null].filter(Boolean).join(', ') } : null,
  ] as ({ k: string; v: string; s: string | null } | null)[]).filter((x) => !!x);
  const over = useMemo(() => countriesUnder(pos.trail ?? []), [pos.trail]);
  const ago = Math.max(0, Math.round((now - pos.at) / 60000));
  const foot = [said.callsign ? `${t('Call sign')} ${said.callsign}` : null, said.callsign && said.squawk ? t('Radar code {n}', { n: said.squawk }) : null, said.mach ? `Mach ${said.mach.toFixed(2)}` : null].filter(Boolean).join(' · ');
  const source = said.source || 'adsb.lol';
  const small = { fontSize: 14, lineHeight: 18, color: p.SUB } as const;
  return (
    <View style={{ gap: 12 }}>
      <LivePanel pos={pos} p={p} width={width} lands={lands} />
      {facts.length ? (
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: p.LINE }}>
          {facts.map((x, i) => (
            <View key={x.k} accessible style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, paddingVertical: 10 }, i ? { paddingStart: 10, borderStartWidth: 1, borderStartColor: p.LINE } : null, i < facts.length - 1 ? { paddingEnd: 6 } : null]}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: p.SUB }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{x.k}</Text>
              <Text style={{ fontSize: 18.5, fontWeight: '900', letterSpacing: -0.3, color: p.INK, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{x.v}</Text>
              {x.s ? <Text style={{ fontSize: 13, lineHeight: 16, color: p.SUB }}>{x.s}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      {over.length > 1 || foot ? (
        <View accessible style={{ backgroundColor: p.TILE, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 10 }}>
          {over.length > 1 ? (
            <>
              <Text style={{ fontSize: 14, fontWeight: '700', color: p.SUB }}>{t('Flown over so far')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginVertical: 3 }}>
                {over.map((c) => <Text key={c} style={{ fontSize: 15, fontWeight: '700', color: p.INK, paddingRight: 3 }}>{`${flagEmoji(c)}\u00A0${t(countryName(c)).replace(/ /g, '\u00A0')}`}</Text>)}
              </View>
            </>
          ) : null}
          {foot ? <Text style={small}>{foot}</Text> : null}
        </View>
      ) : null}
      <Text style={small}>
        {ago < 1 ? t('Sent by the plane just now, heard by {source}.', { source }) : t(ago === 1 ? 'Sent by the plane 1 minute ago, heard by {source}.' : 'Sent by the plane {n} minutes ago, heard by {source}.', { n: ago, source })}{' '}
        {t('On the map, the solid colour is the way it really flew, the paler part is where nobody could hear it, and white is the likely way ahead.')}
      </Text>
    </View>
  );
}
