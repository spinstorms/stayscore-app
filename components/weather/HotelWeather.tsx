/**
 * A hotel's year of weather: its photo, one big month, and the year as a coloured line to slide along (WeatherRibbon). Averages of
 * past years; the real forecast is on the trip's weather.
 */
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { bestTime, goodMonths } from '../../lib/climateMath';
import { useHotelClimate } from '../../lib/climateYear';
import { t } from '../../lib/i18n';
import { getBestMonths } from '../../lib/insights';
import { monthLong, monthShort, num1, useGuideMoney, useHotelYear } from '../../lib/priceYear';
import { monthRatios } from '../../lib/priceYearMath';
import { Ionicons } from '../../lib/SystemIcon';
import { showTemp, useTempUnit } from '../../lib/temperature';
import { STRONG } from '../../lib/theme';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { brandLogoSource } from '../../lib/widgetSync';
import { BrandPlate } from '../BrandPlate';
import { type Photo } from '../HotelPhotoWall';
import type { SectionColors } from '../HotelSections';
import { monthNames } from '../WeatherYearCard';
import { monthShade } from '../../lib/weatherColours';
import { widePhotoUri } from '../../lib/widePhotos';
import { monthIcon } from './dayLook';
import { RibbonScene, sayRibbon } from './WeatherRibbon';

export function HotelWeather({ hotel, c, photo, height, name }: { hotel: Hotel; c: SectionColors; photo: Photo; height: number; name: string }) {
  const w = useHotelClimate(hotel.id);
  const y = useHotelYear(hotel.id);
  const money = useGuideMoney();
  const unit = useTempUnit();
  const [m, setM] = useState(() => new Date().getMonth());
  const [wide, setWide] = useState(0);
  const best = useMemo(() => (w ? bestTime(goodMonths(getBestMonths(hotel).months, w), y ? monthRatios(y) : null) : null), [w, y, hotel]);
  if (!w) return null;
  // the usual price that month, from the same weeks as the price chart (Oliver, 28 Dec 2026)
  const ratios = y ? monthRatios(y) : null;
  const cost = (k: number) => (y && ratios?.[k] != null && money ? `~${money(ratios[k] * y.usual)}` : null);
  const inches = unit === 'F';
  const rainText = (mm: number) => (inches ? num1(mm / 25.4) : String(mm));
  const more = y && best ? Math.abs(best.diff) * y.usual : 0;
  const off = more ? money?.(more >= 20 ? Math.round(more / 5) * 5 : more) : null;
  const same = !best || Math.abs(best.diff) < 0.04;
  // a starred month can still be a showery one where the whole year is: then it says so
  const showers = !!best?.months.some((k) => w.rain[k] >= 80 && w.high[k] > 8);
  const why = !best || best.kind === 'weather' ? null : same ? t(showers ? 'Some rain, at about the usual price.' : 'Good weather, at about the usual price.') : off ? t(best.kind === 'both' ? showers ? 'Some rain, and about {0} a night less than usual.' : 'Good weather, and about {0} a night less than usual.' : 'Good weather costs more here: about {0} a night above usual.', { 0: off }) : null;
  const head = best ? t(best.kind === 'both' ? 'Best for price and weather' : best.kind === 'least' ? 'Cheapest months with good weather' : 'Best months for weather') : '';
  const marked = new Set(best?.months);
  const rain = (k: number) => `${rainText(w.rain[k])} ${inches ? 'in' : 'mm'}`;
  const big = widePhotoUri(hotel.id);
  const months = w.high.map((h, k) => {
    const shade = monthShade(h, w.rain[k]);
    return {
      key: String(k), label: wide >= 560 ? monthShort(k) : monthShort(k).slice(0, 1), shade, icon: monthIcon(h, w.rain[k]), star: marked.has(k),
      say: sayRibbon(monthLong(k), [t(shade.word), showTemp(h), `${rain(k)} ${t('of rain')}`, w.sea ? `${t('Sea')} ${showTemp(w.sea[k])}` : undefined, cost(k) ? `${cost(k)} ${t('a night')}` : undefined, marked.has(k) ? t('one of the best months') : undefined]),
    };
  });
  // the scene fills the open screen, with the best months just under it
  const sceneH = wide >= 560 ? Math.round(Math.max(380, height - (best ? 100 : 20))) : Math.round(Math.min(600, Math.max(500, height * 0.9)));
  return (
    <View style={{ gap: 12 }} onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
      <RibbonScene
        photo={big ? { source: { uri: big }, placeholder: photo.placeholder ?? (photo.source as Photo['placeholder']), backup: photo.source } : photo}
        height={sceneH}
        small={!big}
        badge={brandLogoSource(hotel.brand, hotel.id) ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={26} maxWidth={140} /> : null}
        kicker={name}
        title={monthLong(m)}
        big={showTemp(w.high[m], false)}
        word={t(months[m].shade.word)}
        facts={[...(cost(m) ? [{ v: cost(m)!, l: t('a night') }] : []), ...(w.sea ? [{ v: showTemp(w.sea[m], false), l: t('sea') }] : []), { v: rain(m), l: t('rain') }]}
        items={months}
        at={m}
        onAt={setM}
      />
      {best ? (
        // a white card with the star from the line (Oliver, 28 Dec 2026, about a green one: "I'm not sure I like how it looks")
        <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F9C74F' }}>
            <Ionicons name="star" size={24} color="#16323C" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 21, lineHeight: 26, fontWeight: STRONG, color: c.ink }}>{monthNames(best.months)}</Text>
            <Text style={{ fontSize: 15, lineHeight: 20, color: c.sub }}>{why ?? head}</Text>
          </View>
        </View>
      ) : null}
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted }}>{t(ratios ? 'Typical weather and prices. Check both before you travel.' : 'Typical weather from past years. Check the forecast before you travel.')}</Text>
    </View>
  );
}
