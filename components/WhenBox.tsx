import { useOnDeviceAI } from '../lib/onDeviceAI';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import {
  bookingComSearchUrl,
  bookingOptions,
  datedBookingUrl,
  isOwnSiteUrl,
  defaultDates,
  findQuickDate,
  isValidRange,
  loadSavedDates,
  quickDates,
  rangeLabel,
  saveDates,
  shortDate,
  type TripDates,
} from '../lib/dates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { openExternalUrl } from '../lib/api';
import {
  DEFAULT_USD_RATES,
  fetchLiveStopRate,
  getCurrencySymbol,
  loadTripFxRates,
  TRIP_CURRENCIES,
  type LiveStopRate,
  type TripCurrencyCode,
} from '../lib/tripExport';
import { DateRangePicker } from './DateRangePicker';
import { LivePriceBreakdown } from './LivePriceBreakdown';
import { Colors, useThemeColors } from '../lib/theme';
import { routes } from '../lib/nav';
import { t } from '../lib/i18n';
import { addPriceWatch, removePriceWatch, usePriceWatches, watchKey } from '../lib/priceWatch';
import WHATAHOTEL_IDS from '../lib/whatahotelIds.json';

/** WhataHotel! (Lorraine Travel, Virtuoso/STARS-style perks) booking page for the chosen dates; referCode=uncharted tracks it to us. */
type PerksRate = { room: string; perks: string; total: number; currency: string; cancelBy: string; url: string };
const perksCache = new Map<string, PerksRate | null>();
/** Live WhataHotel! perks rate from our small Supabase function (key stays on the server; ~1 KB, cached 30 min). */
async function fetchPerksRate(id: number, name: string, city: string, d: TripDates): Promise<PerksRate | null> {
  const k = `${id}|${d.checkin}|${d.checkout}|${d.adults}`;
  if (perksCache.has(k)) return perksCache.get(k) ?? null;
  try {
    // WhataHotel! finds hotels by name + a place. The first location part is often a neighbourhood or island, so try the
    // other parts too (country first) and stop at the first one that returns rates (usually one call).
    const parts = city.split(',').map((x) => x.trim()).filter(Boolean);
    const tries = Array.from(new Set(parts.length > 1 ? [...parts.slice(1).reverse(), parts[0]] : parts)).slice(0, 4);
    let r: PerksRate | null = null;
    for (const place of tries) {
      const q = `id=${id}&name=${encodeURIComponent(name)}&city=${encodeURIComponent(place)}&checkin=${d.checkin}&checkout=${d.checkout}&adults=${d.adults}`;
      const res = await fetch(`https://yfupehkygkkccybefuam.supabase.co/functions/v1/whatahotel-rates?${q}`, { headers: { Accept: 'application/json' } });
      const j = res.ok ? await res.json() : null;
      r = j?.rates?.[0] && typeof j.rates[0].total === 'number' ? j.rates[0] : null;
      if (r) break;
    }
    perksCache.set(k, r);
    return r;
  } catch {
    return null;
  }
}
const CUR: Record<string, string> = { USD: 'US$', EUR: '€', GBP: '£' };
/** The visitor's currency from the phone's region, when they haven't picked one. */
function localeCurrency(): TripCurrencyCode {
  let region = '';
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale || '';
    region = (loc.split(/[-_]/).find((p, i) => i > 0 && /^[A-Z]{2}$/.test(p)) || '').toUpperCase();
  } catch {}
  const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'];
  const MAP: Record<string, TripCurrencyCode> = { GB: 'GBP', US: 'USD', AU: 'AUD', CA: 'CAD', CH: 'CHF', JP: 'JPY', SG: 'SGD', AE: 'AED' };
  if (EURO.includes(region)) return 'EUR';
  return MAP[region] || 'GBP';
}

function whatahotelUrl(id: number, d: TripDates): string {
  return `https://www.whatahotel.com/booking/showRates.cfm?hotelID=${id}&guests=${d.adults}&checkIn=${d.checkin}&checkOut=${d.checkout}&referCode=uncharted`;
}

/**
 * "When are you going?" box from the website's hotel pages: quick dates (weekend, Christmas,
 * New Year, Valentine's, Easter, summer), remembered between hotels, and carried into the
 * booking link. `when` preselects a quick date (from the Holidays screen or a ?when= link).
 */
export function WhenBox({
  bookingUrl,
  priceFrom,
  when,
  nuiteeHotelId,
  searchQuery,
  hotelName,
  brand,
  hotelId,
  city,
}: {
  bookingUrl?: string;
  priceFrom?: string;
  when?: string;
  /** when set, shows the live room price for the chosen dates */
  nuiteeHotelId?: string;
  /** "Hotel name, town, country": used to search a booking site when there's no partner link */
  searchQuery?: string;
  hotelName?: string;
  brand?: string;
  /** town for the WhataHotel! live perks lookup */
  city?: string;
  /** turns on the "alert me if the price drops" switch */
  hotelId?: string;
}) {
  // follows Light/Dark (white chips and pale green boxes looked out of place in Dark Mode)
  const { isDark, colors: c } = useThemeColors();
  const dk = isDark
    ? {
        ink: { color: c.inkPrimary },
        ink2: { color: c.inkSecondary },
        muted: { color: c.inkMuted },
        chip: { backgroundColor: c.charcoalCard, borderColor: c.border },
        live: { backgroundColor: '#24201C' },
        green: { color: '#F5EFE8' },
        greenMuted: { color: '#CFC4B8' },
        card: { backgroundColor: c.charcoalCard, borderColor: c.border },
      }
    : null;
  const router = useRouter();
  const quick = useMemo(() => quickDates(), []);
  const [dates, setDates] = useState<TripDates>(() => {
    const q = findQuickDate(when);
    return q ? { checkin: q.checkin, checkout: q.checkout, adults: 2 } : defaultDates();
  });
  const [picked, setPicked] = useState(Boolean(findQuickDate(when)));

  useEffect(() => {
    const q = findQuickDate(when);
    if (q) {
      const d = { checkin: q.checkin, checkout: q.checkout, adults: dates.adults };
      setDates(d);
      setPicked(true);
      saveDates(d);
      return;
    }
    let active = true;
    loadSavedDates().then((s) => {
      if (active && s) {
        setDates(s);
        setPicked(true);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [when]);

  const update = (d: TripDates) => {
    setDates(d);
    setPicked(true);
    saveDates(d);
  };

  const [pickerOpen, setPickerOpen] = useState(false);
  const [currency, setCurrency] = useState<TripCurrencyCode>('GBP');
  const [live, setLive] = useState<{ state: 'idle' | 'loading' | 'none' | 'ok'; rate?: LiveStopRate }>({ state: 'idle' });

  // live ECB rates (free, from Frankfurter) so a perks rate quoted in another currency shows in the visitor's own
  const [fx, setFx] = useState<Record<TripCurrencyCode, number>>(DEFAULT_USD_RATES);
  useEffect(() => {
    loadTripFxRates().then(setFx).catch(() => undefined);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('stayodds_trip_currency_v1')
      .then((c) => {
        if (c && TRIP_CURRENCIES.some((x) => x.code === c)) setCurrency(c as TripCurrencyCode);
        else setCurrency(localeCurrency());
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!nuiteeHotelId || !picked || !isValidRange(dates)) {
      setLive({ state: 'idle' });
      return;
    }
    let alive = true;
    setLive({ state: 'loading' });
    fetchLiveStopRate(nuiteeHotelId, dates.checkin, dates.checkout, currency, dates.adults)
      .then((r) => {
        if (alive) setLive(r ? { state: 'ok', rate: r } : { state: 'none' });
      })
      .catch(() => alive && setLive({ state: 'none' }));
    return () => {
      alive = false;
    };
  }, [nuiteeHotelId, picked, dates.checkin, dates.checkout, dates.adults, currency]);

  const label = picked ? rangeLabel(dates) : '';
  const isCustom = picked && !quick.some((q) => q.checkin === dates.checkin && q.checkout === dates.checkout);
  const watches = usePriceWatches();
  const wKey = hotelId && picked ? watchKey({ hotelId, checkIn: dates.checkin, checkOut: dates.checkout }) : '';
  const watching = wKey ? watches.find((w) => watchKey(w) === wKey) : undefined;
  const toggleWatch = () => {
    if (!hotelId || !nuiteeHotelId || live.state !== 'ok' || !live.rate) return;
    if (watching) removePriceWatch(wKey);
    else
      addPriceWatch({
        hotelId,
        hotelName: hotelName || hotelId,
        nuiteeId: nuiteeHotelId,
        checkIn: dates.checkin,
        checkOut: dates.checkout,
        adults: dates.adults,
        currency,
        startTotal: live.rate.total,
      });
  };
  const money = (n: number) => `${getCurrencySymbol(currency)}${Math.round(n).toLocaleString('en-GB')}`;
  // perks rate: in the visitor's currency (approximate, live ECB rate) with what WhataHotel! actually charges kept small
  const perksPrice = (r: PerksRate): { main: string; charged: string } => {
    const from = r.currency as TripCurrencyCode;
    const orig = `${CUR[r.currency] || (TRIP_CURRENCIES.some((c) => c.code === from) ? getCurrencySymbol(from) : r.currency + ' ')}${Math.round(r.total).toLocaleString('en-GB')}`;
    if (from === currency || !(from in fx) || !fx[from]) return { main: orig, charged: '' };
    const usd = r.total / fx[from];
    return { main: `≈${money(usd * (fx[currency] || 1))}`, charged: orig };
  };
  /** perks total in the visitor's currency (null when it can't be converted) */
  const perksInCurrency = (r: PerksRate): number | null => {
    const from = r.currency as TripCurrencyCode;
    if (from === currency) return r.total;
    if (!(from in fx) || !fx[from]) return null;
    return (r.total / fx[from]) * (fx[currency] || 1);
  };
  // N74 "Is the perks rate worth it?": the real difference against the standard rate for the same dates
  const ai = useOnDeviceAI();
  const [worth, setWorth] = useState<{ busy?: boolean; text?: string }>({});
  useEffect(() => setWorth({}), [dates.checkin, dates.checkout, currency]);
  // our own hotel page can't take a booking, so search Booking.com for the hotel on these dates instead
  const perksId: number | undefined = hotelId ? (WHATAHOTEL_IDS as Record<string, number>)[hotelId] : undefined;
  const [perks, setPerks] = useState<{ state: 'idle' | 'loading' | 'ok' | 'none'; rate?: PerksRate | null }>({ state: 'idle' });
  // loads by itself for the dates shown (default dates until the person picks their own); ~1 KB per hotel opened
  useEffect(() => {
    if (!perksId || !isValidRange(dates) || !hotelName) {
      setPerks({ state: 'idle' });
      return;
    }
    let live = true;
    setPerks({ state: 'loading' });
    const timer = setTimeout(() => {
      fetchPerksRate(perksId, hotelName, city || '', dates).then((r) => {
        if (live) setPerks(r ? { state: 'ok', rate: r } : { state: 'none' });
      });
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [perksId, dates.checkin, dates.checkout, dates.adults, hotelName, city]);
  const ownSite = isOwnSiteUrl(bookingUrl);
  const url = !ownSite && bookingUrl ? datedBookingUrl(bookingUrl, dates) : searchQuery ? bookingComSearchUrl(searchQuery, dates) : '';
  const partnerLabel = ownSite ? 'Booking.com' : bookingUrl && /marriott|prf\.hn/i.test(bookingUrl) ? 'Marriott.com' : t('partner site');

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={[styles.title, dk?.ink]}>{t("When are you going?")}</Text>
        {label ? <Text style={[styles.picked, dk?.green]}>{label}</Text> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Pick your own dates')}
          onPress={() => setPickerOpen(true)}
          style={[styles.chip, dk?.chip, isCustom && styles.chipOn]}
        >
          <Text style={[styles.chipLabel, dk?.ink, isCustom && styles.chipLabelOn]}>
            <Ionicons name="calendar-outline" size={13} /> {t('Your dates')}
          </Text>
          <Text style={[styles.chipDates, dk?.muted, isCustom && styles.chipDatesOn]}>
            {isCustom ? `${shortDate(dates.checkin)} – ${shortDate(dates.checkout)}` : t('Pick any dates')}
          </Text>
        </Pressable>
        {quick.map((q) => {
          const on = picked && q.checkin === dates.checkin && q.checkout === dates.checkout;
          return (
            <Pressable
              key={q.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => update({ checkin: q.checkin, checkout: q.checkout, adults: dates.adults })}
              style={[styles.chip, dk?.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipLabel, dk?.ink, on && styles.chipLabelOn]}>{q.label}</Text>
              <Text style={[styles.chipDates, dk?.muted, on && styles.chipDatesOn]}>
                {shortDate(q.checkin)} – {shortDate(q.checkout)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.adultsRow}>
        <Text style={[styles.adultsLabel, dk?.ink2]}>{t("Adults")}</Text>
        <Pressable accessibilityRole="button"
          accessibilityLabel="Fewer adults"
          hitSlop={8}
          onPress={() => update({ ...dates, adults: Math.max(1, dates.adults - 1) })}
          style={[styles.stepBtn, dk?.chip]}
        >
          <Ionicons name="remove" size={16} color={Colors.navy} />
        </Pressable>
        <Text style={[styles.adultsValue, dk?.ink]}>{dates.adults}</Text>
        <Pressable accessibilityRole="button"
          accessibilityLabel="More adults"
          hitSlop={8}
          onPress={() => update({ ...dates, adults: Math.min(8, dates.adults + 1) })}
          style={[styles.stepBtn, dk?.chip]}
        >
          <Ionicons name="add" size={16} color={Colors.navy} />
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.holidaysLink} onPress={() => router.push(routes.holidays() as never)}>
          <Text style={styles.holidaysLinkText}>{t("Holiday ideas →")}</Text>
        </Pressable>
      </View>
      {perksId ? (
        <View style={[styles.rateCard, styles.rateCardVip, isDark && { backgroundColor: '#2A1E16', borderColor: '#7C3A1A' }]}>
          <Text style={[styles.rateKicker, { color: isDark ? '#FB923C' : '#B8400F' }]}>{t('VIP perks rate')}</Text>
          <Text style={[styles.rateSub, dk?.muted]}>{t('Through our partner WhataHotel!: usually breakfast for two, a hotel credit and an upgrade if available')}</Text>
          <Pressable
            style={styles.btnPerks}
            onPress={() => openExternalUrl(perks.state === 'ok' && perks.rate ? perks.rate.url : whatahotelUrl(perksId, isValidRange(dates) ? dates : defaultDates()))}
            accessibilityRole="link"
            accessibilityLabel={t('Book VIP perks rate')}
          >
            <Text style={styles.btnPerksText}>
              <Ionicons name="gift-outline" size={15} color="#FFFFFF" />{' '}
              {perks.state === 'ok' && perks.rate
                ? `${t('Book VIP perks rate')} · ${perksPrice(perks.rate).main}`
                : t('Book VIP perks rate')}{' '}↗
            </Text>
          </Pressable>
          {perks.state === 'loading' ? (
            <Text style={[styles.liveMuted, dk?.greenMuted]}>{t('Checking live perks prices')}</Text>
          ) : perks.state === 'ok' && perks.rate ? (
            <Text style={[styles.perksLive, isDark && { color: '#F5E6DA' }]}>
              {`${picked ? t('Total for your dates') : `${t('Total for')} ${shortDate(dates.checkin)}–${shortDate(dates.checkout)}`} · ${perks.rate.room}`}
              {perks.rate.perks ? `\n${t('Includes')}: ${perks.rate.perks.replace(/(WhataHotel!\s*)+/g, 'WhataHotel! ').trim()}` : ''}
              {perks.rate.cancelBy ? `\n${t('Free cancellation until')} ${shortDate(perks.rate.cancelBy)}` : ''}
              {perksPrice(perks.rate).charged ? `\n${t('Charged by WhataHotel! as')} ${perksPrice(perks.rate).charged}` : ''}
            </Text>
          ) : null}
          {perks.state === 'ok' && perks.rate && picked && live.state === 'ok' && live.rate && perksInCurrency(perks.rate) != null ? (
            (() => {
              const p = perksInCurrency(perks.rate!) as number;
              const diff = Math.round(p - live.rate!.total);
              const nights = Math.max(1, Math.round((Date.parse(dates.checkout) - Date.parse(dates.checkin)) / 86400000));
              const line =
                Math.abs(diff) < 5
                  ? t('Same price as the standard rate, with the perks included.')
                  : diff > 0
                    ? t('{0} more than the standard rate ({1} a night) for the perks.', { 0: money(diff), 1: money(diff / nights) })
                    : t('{0} less than the standard rate, and the perks are included.', { 0: money(-diff) });
              const ask = async () => {
                setWorth({ busy: true });
                try {
                  // eslint-disable-next-line @typescript-eslint/no-require-imports
                  const { generate, languageName } = require('../lib/onDeviceAI') as typeof import('../lib/onDeviceAI');
                  const lang = languageName();
                  const txt = await generate(
                    `You help a hotel guest decide between two rates. Use only the facts given and keep every number exactly as given. Two sentences at most, practical, no hype. Answer in the app language (${lang}).`,
                    `Standard rate: ${money(live.rate!.total)} for ${nights} nights.\nVIP perks rate: ${money(p)} for the same dates.\nPerks included: ${perks.rate!.perks || 'not listed'}.\nFree cancellation until: ${perks.rate!.cancelBy || 'not stated'}.\nIs the perks rate worth it for two adults?`,
                    140,
                    0.3
                  );
                  setWorth({ text: txt });
                } catch {
                  setWorth({});
                }
              };
              return (
                <View style={{ marginTop: 6 }}>
                  <Text style={[styles.perksLive, { fontWeight: '700' }, isDark && { color: '#F5E6DA' }]}>{line}</Text>
                  {ai.available && !worth.text ? (
                    <Pressable onPress={ask} hitSlop={8} accessibilityRole="button">
                      <Text style={{ color: isDark ? '#FB923C' : '#B8400F', fontSize: 15, fontWeight: '700', marginTop: 4 }}>
                        {worth.busy ? t('Thinking…') : `✦ ${t('Is it worth it?')}`}
                      </Text>
                    </Pressable>
                  ) : null}
                  {worth.text ? <Text style={[styles.perksLive, isDark && { color: '#F5E6DA' }]}>{worth.text}</Text> : null}
                </View>
              );
            })()
          ) : perks.state === 'none' ? (
            <Text style={[styles.liveMuted, dk?.greenMuted]}>{t('No live perks rate came back for these dates. The button still opens WhataHotel! to check.')}</Text>
          ) : null}
          <Text style={[styles.liveMuted, dk?.greenMuted]}>{t('The VIP perks rate adds extras like breakfast and can cost more than the standard rate.')}</Text>
        </View>
      ) : null}
      <View style={[styles.rateCard, dk?.card]}>
        <Text style={[styles.rateKicker, dk?.ink]}>{t('Standard rate')}</Text>
        <Text style={[styles.rateSub, dk?.muted]}>{t('Room only, booked on Booking.com or our partner sites')}</Text>
      {!picked ? (
        // say what happens: live rooms and rates show right here once dates are picked (for hotels with live prices);
        // otherwise the partner buttons below are the way to see prices
        <Pressable
          style={[styles.liveBox, dk?.live]}
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={nuiteeHotelId ? t('Pick dates to see live prices here') : t('Pick dates')}
        >
          <Text style={[styles.liveMuted, dk?.greenMuted]}>
            {nuiteeHotelId
              ? t('Live prices: pick your dates above and today\'s rooms and rates appear right here.')
              : t('Live prices aren\'t available for this hotel yet. Pick dates and the buttons below open the partner sites on those dates.')}
          </Text>
        </Pressable>
      ) : null}
      {nuiteeHotelId && picked ? (
        <View style={[styles.liveBox, dk?.live]} accessibilityLiveRegion="polite">
          {live.state === 'loading' ? (
            <Text style={[styles.liveMuted, dk?.greenMuted]}>{t('Checking live prices')}</Text>
          ) : live.state === 'ok' && live.rate ? (
            <>
              <LivePriceBreakdown
                rate={live.rate}
                adults={dates.adults}
                rangeLabel={`${shortDate(dates.checkin)} – ${shortDate(dates.checkout)}`}
                dark={isDark}
              />
              {hotelId ? (
                <Pressable
                  onPress={toggleWatch}
                  style={[styles.watchBtn, watching && styles.watchBtnOn]}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: Boolean(watching) }}
                  accessibilityLabel={t('Alert me if this price drops')}
                >
                  <Ionicons name={watching ? 'notifications' : 'notifications-outline'} size={17} color={watching ? '#FFFFFF' : '#166534'} />
                  <Text style={[styles.watchText, dk?.green, watching && { color: '#FFFFFF' }]}>
                    {watching
                      ? watching.lastTotal < watching.startTotal
                        ? `${t('Price alert on')} · ${t('down from')} ${money(watching.startTotal)}`
                        : t('Price alert on: we\'ll tell you if it drops')
                      : t('Alert me if this price drops')}
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : live.state === 'none' ? (
            <Text style={[styles.liveMuted, dk?.greenMuted]}>{t('No live rooms returned for these dates. Try other dates or check prices below.')}</Text>
          ) : null}
        </View>
      ) : null}
      <DateRangePicker
        visible={pickerOpen}
        checkin={picked ? dates.checkin : undefined}
        checkout={picked ? dates.checkout : undefined}
        onClose={() => setPickerOpen(false)}
        onDone={(ci, co) => {
          setPickerOpen(false);
          update({ checkin: ci, checkout: co, adults: dates.adults });
        }}
      />
      {url ? (
        <Pressable style={[styles.btnPrice, perksId ? styles.btnPriceAlt : null]} onPress={() => openExternalUrl(url)} accessibilityRole="link">
          <Text style={[styles.btnPriceText, perksId ? styles.btnPriceAltText : null]}>
            {isValidRange(dates) && picked
              ? `${t('Book standard rate')} · ${partnerLabel} ↗`
              : `${t('Check prices on')} ${partnerLabel}${priceFrom ? ` · from ${priceFrom}` : ''} ↗`}
          </Text>
        </Pressable>
      ) : null}
      </View>
      {hotelName ? (
        <View style={{ gap: 6 }}>
          <Text style={[styles.adultsLabel, dk?.ink2]}>{t('Or see rooms on')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {bookingOptions(hotelName, (searchQuery || '').replace(hotelName, '').replace(/^,\s*/, ''), brand || '', dates)
              .filter((o) => !url.includes(o.url.split('/')[2] || '@'))
              .map((o) => (
                <Pressable
                  key={o.label}
                  onPress={() => openExternalUrl(o.url)}
                  style={styles.altBtn}
                  accessibilityRole="link"
                  accessibilityLabel={`${t('See rooms on')} ${o.label}`}
                >
                  <Text style={[styles.altBtnText, dk?.green]}>{o.label} ↗</Text>
                </Pressable>
              ))}
          </View>
          <Text style={[styles.liveMuted, dk?.greenMuted]}>
            {t('Each site has its own rooms: if one is sold out for your dates, another may still have them.')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, marginTop: 4 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  title: { fontSize: 15, fontWeight: '800', color: Colors.inkPrimary },
  picked: { fontSize: 13, fontWeight: '700', color: '#15803D' },
  quickRow: { gap: 8, paddingRight: 4 },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  chipLabel: { fontSize: 13.5, fontWeight: '800', color: Colors.inkPrimary },
  chipLabelOn: { color: '#FFFFFF' },
  chipDates: { fontSize: 11.5, color: Colors.inkMuted, marginTop: 1 },
  chipDatesOn: { color: '#DCFCE7' },
  adultsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  adultsLabel: { fontSize: 13, fontWeight: '700', color: Colors.inkSecondary },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  adultsValue: { fontSize: 15, fontWeight: '800', color: Colors.inkPrimary, minWidth: 14, textAlign: 'center' },
  holidaysLink: { marginLeft: 'auto' },
  holidaysLinkText: { fontSize: 13, fontWeight: '700', color: Colors.accentDark },
  btnPrice: { backgroundColor: '#16A34A', borderRadius: 12, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPriceAlt: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#16A34A' },
  btnPriceAltText: { color: '#16A34A' },
  btnPriceText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  btnPerks: { backgroundColor: '#E8501A', borderRadius: 12, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPerksText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  perksLive: { fontSize: 14, lineHeight: 20, color: '#1D1916' },
  altBtn: { borderWidth: 1, borderColor: '#16A34A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  altBtnText: { color: '#166534', fontWeight: '800', fontSize: 13 },
  liveBox: { backgroundColor: '#F7F3EE', borderRadius: 12, padding: 11, gap: 3 },
  liveBig: { fontSize: 16, fontWeight: '900', color: '#166534' },
  liveSmall: { fontSize: 13, fontWeight: '700', color: '#166534' },
  watchBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#16A34A', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, minHeight: 38 },
  watchBtnOn: { backgroundColor: '#16A34A' },
  watchText: { fontSize: 13.5, fontWeight: '800', color: '#166534' },
  liveMuted: { fontSize: 13, color: '#4A3F38', lineHeight: 18 },
  rateCard: { borderWidth: 1.5, borderColor: '#E2DAD0', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, gap: 8 },
  rateCardVip: { borderColor: '#F0B48E', backgroundColor: '#FFF8F2' },
  rateKicker: { fontSize: 12, fontWeight: '900', letterSpacing: 0.9, textTransform: 'uppercase', color: '#1D1916' },
  rateSub: { fontSize: 12.5, lineHeight: 17, color: '#6B5E55', marginTop: -4 },
});
