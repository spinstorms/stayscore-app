import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { routes } from '../../lib/nav';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { baseHotelId } from '../../lib/tripExport';
import type { Hotel } from '../../lib/types';
import { BrandPlate } from '../BrandPlate';
import { Group, LineRow } from '../FullPage';
import { Private } from '../Private';
import { Image } from '../SafeImage';
import type { TripCardColors } from './tripCardColors';

export type CostStop = { hotel: Hotel; when: string; price: string; live: boolean; onEdit: () => void; paid: React.ReactNode };

/** The trip's money in one place: the total, what makes it up, each stay's price and what you paid (Oliver, 27 Dec 2026). */
export function TripCosts({ w, c, total, note, stays, travel, stops, checking, currency, onCurrency, onRefresh }: {
  /** the column's own width */
  w: number;
  c: TripCardColors;
  /** "£8,689", or null while there is none; `note` then says why */
  total: string | null;
  note: string;
  stays?: string;
  travel?: string;
  stops: CostStop[];
  checking: boolean;
  currency: string;
  onCurrency: () => void;
  onRefresh?: () => void;
}) {
  const two = w >= 700;
  const card = two ? Math.floor((w - 14) / 2) : w;
  return (
    <View style={{ gap: 14 }}>
      <View style={two ? { flexDirection: 'row', gap: 14, alignItems: 'flex-start' } : { gap: 14 }}>
        <Group style={{ width: card }}>
          <View style={{ padding: 16, gap: 1 }}>
            <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '600' }} maxFontSizeMultiplier={1.5}>{t('The whole trip')}</Text>
            {total ? <Private><Text style={{ color: c.ink, fontSize: 38, lineHeight: 45, fontWeight: '900', letterSpacing: -1 }} maxFontSizeMultiplier={1.3}>{total}</Text></Private> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {checking ? <ActivityIndicator size="small" color={c.green} /> : null}
              <Text style={{ flexShrink: 1, color: total ? c.green : c.ink, fontSize: total ? 16 : 20, lineHeight: total ? 21 : 26, fontWeight: '700' }} maxFontSizeMultiplier={1.5}>{note}</Text>
            </View>
          </View>
          {stays ? <LineRow icon="bed-outline" title={t('Stays')} value={stays} /> : null}
          {travel ? <LineRow icon="swap-horizontal" title={t('Travel between stays')} value={travel} /> : null}
        </Group>
        <Group style={{ width: card }}>
          {onRefresh ? <LineRow icon="refresh" title={t('Check prices again')} end={checking ? <ActivityIndicator color="#E8501A" /> : undefined} onPress={() => { lightImpact(); onRefresh(); }} /> : null}
          <LineRow icon="cash-outline" title={t('Currency')} value={currency} onPress={() => { lightImpact(); onCurrency(); }} />
          <LineRow icon="pricetag-outline" title={t('Deals')} onPress={() => { lightImpact(); router.push(routes.deals() as never); }} />
        </Group>
      </View>
      {stops.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {stops.map((s) => {
            const photo = resolveHotelPhotoSource(baseHotelId(s.hotel.id), s.hotel.thumbnail);
            return (
              <Group key={s.hotel.id} style={{ width: card }}>
                <View>
                  <LineRow
                    lead={<View style={{ width: 60, height: 60, borderRadius: 14, overflow: 'hidden', backgroundColor: '#2A231E' }}>{photo ? <Image source={photo} style={{ width: 60, height: 60 }} contentFit="cover" cachePolicy="memory-disk" /> : null}</View>}
                    title={s.hotel.name}
                    sub={s.when}
                    end={<BrandPlate brand={s.hotel.brand} hotelId={baseHotelId(s.hotel.id)} height={14} maxWidth={76} />}
                    onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(s.hotel.id) } })}
                  />
                  <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 4 }}>
                    <PriceLine s={s} c={c} />
                    {s.paid}
                  </View>
                </View>
              </Group>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** the stay's price, live or typed in; a tap changes it */
function PriceLine({ s, c }: { s: CostStop; c: TripCardColors }) {
  return (
    <Private>
      <Text
        onPress={() => { lightImpact(); s.onEdit(); }}
        accessibilityRole="button"
        accessibilityHint={t('Change the price')}
        style={{ color: s.live ? c.okText : c.deep, fontSize: 16, lineHeight: 22, fontWeight: '800', paddingVertical: 11 }}
        maxFontSizeMultiplier={1.5}
      >
        {`${s.price}  `}
        <Ionicons name="create-outline" size={16} color={s.live ? c.okText : c.deep} />
      </Text>
    </Private>
  );
}
