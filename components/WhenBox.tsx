import { useOnDeviceAI } from '../lib/onDeviceAI';
import { fmtNum } from '../lib/format';
import { Ionicons } from '../lib/SystemIcon';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { FitRow } from './FitRow';
import { Text } from '../lib/TText';
import { privateText, usePrivacyFold } from '../lib/privacyFold';
import { Private } from './Private';
import { Pic, type Photo } from './HotelPhotoWall';
import { TAP } from '../lib/palette';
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
  liveRatesBusy,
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
import { regionCurrency as localeCurrency } from '../lib/deviceCurrency';
import { loadAllFx, fetchPerksRate, perksIdFor, whatahotelUrl, type PerksRate } from '../lib/perksRates';

const CUR: Record<string, string> = { USD: 'US$', EUR: '€', GBP: '£' };


/**
 * "When are you going?" box from the website's hotel pages: quick dates (weekend, Christmas,
 * New Year, Valentine's, Easter, summer), remembered between hotels, and carried into the
 * booking link. `when` preselects a quick date (from the Holidays screen or a ?when= link).
 */
const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

export function WhenBox({
  photo,
  bookingUrl,
  priceFrom,
  when,
  nuiteeHotelId,
  searchQuery,
  hotelName,
  brand,
  hotelId,
  city,
  onDatesChange,
}: {
  /** the dates picked here and the live total when there is one, for the page's bottom bar (it still said "Pick your
   * dates" after "Next weekend" was picked, QA 12 Dec) */
  onDatesChange?: (v: { checkin: string; checkout: string; nights: number; total?: string } | null) => void;
  /** the hotel, behind the VIP price */
  photo?: Photo;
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
        divider: { borderTopColor: c.border },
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
  // privacy fold: amounts masked while a foldable is partly closed
  const { hidden: priceHidden } = usePrivacyFold();
  const [currency, setCurrency] = useState<TripCurrencyCode>('GBP');
  const [live, setLive] = useState<{ state: 'idle' | 'loading' | 'none' | 'ok'; rate?: LiveStopRate }>({ state: 'idle' });

  // live ECB rates (free, from Frankfurter) so a perks rate quoted in another currency shows in the visitor's own
  const [fx, setFx] = useState<Record<TripCurrencyCode, number>>(DEFAULT_USD_RATES);
  useEffect(() => {
    loadTripFxRates().then(setFx).catch(() => undefined);
    // every currency (baht, yen, rufiyaa...), so a hotel's own currency always converts to the visitor's
    loadAllFx().then((all) => setFx((cur) => ({ ...all, ...cur }) as Record<TripCurrencyCode, number>)).catch(() => undefined);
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

  useEffect(() => {
    if (!onDatesChange) return;
    if (!picked || !isValidRange(dates)) {
      onDatesChange(null);
      return;
    }
    const nights = Math.round((Date.parse(`${dates.checkout}T12:00:00Z`) - Date.parse(`${dates.checkin}T12:00:00Z`)) / 86400000);
    onDatesChange({
      checkin: dates.checkin,
      checkout: dates.checkout,
      nights,
      total: live.state === 'ok' && live.rate ? privateText(`${getCurrencySymbol(currency)}${fmtNum(Math.round(live.rate.total))}`, priceHidden) : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, dates.checkin, dates.checkout, live.state, live.rate?.total, currency, priceHidden]);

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
  const moneyRaw = (n: number) => `${getCurrencySymbol(currency)}${fmtNum(Math.round(n))}`;
  const money = (n: number) => privateText(moneyRaw(n), priceHidden);
  // the big tile prices: shown raw inside <Private>, which draws the mask itself
  const perksPrice = (r: PerksRate): { main: string; charged: string } => {
    const p = perksPriceRaw(r);
    return { main: privateText(p.main, priceHidden), charged: privateText(p.charged, priceHidden) };
  };
  // perks rate: in the visitor's currency (approximate, live ECB rate) with what WhataHotel! actually charges kept small
  const perksPriceRaw = (r: PerksRate): { main: string; charged: string } => {
    const from = r.currency as TripCurrencyCode;
    const orig = `${CUR[r.currency] || (TRIP_CURRENCIES.some((c) => c.code === from) ? getCurrencySymbol(from) : r.currency + ' ')}${fmtNum(Math.round(r.total))}`;
    if (from === currency) return { main: orig, charged: '' };
    // no rate for the hotel's currency yet: point to the booking page rather than show baht or yen
    if (!(from in fx) || !fx[from]) return { main: t('price on the booking page'), charged: '' };
    const usd = r.total / fx[from];
    // your currency only (Oliver 9 Dec): the booking page has the exact amount
    return { main: `≈${moneyRaw(usd * (fx[currency] || 1))}`, charged: '' };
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
  const perksId: number | undefined = perksIdFor(hotelId);
  const [perks, setPerks] = useState<{ state: 'idle' | 'loading' | 'ok' | 'none'; rate?: PerksRate | null }>({ state: 'idle' });
  // the rate cards show only the price and the button; everything else opens with a tap
  const [perksOpen, setPerksOpen] = useState(false);
  // iPad / open Duo: no button runs the full width of the screen (Oliver, 10 Dec 2026, mock-up approved)
  const { width: winW, fontScale } = useWindowDimensions();
  const wide = winW >= 600;
  // very large text: the price boxes stand one under the other, each the full width, and their words wrap
  const bigText = fontScale >= (wide ? 1.7 : 1.3);
  const [stdOpen, setStdOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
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

  const alertBtn = hotelId && live.state === 'ok' && live.rate ? (
                <Pressable
                  onPress={toggleWatch}
                  style={[styles.watchBtn, watching && styles.watchBtnOn]}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: Boolean(watching) }}
                  accessibilityLabel={t('Alert me if this price drops')}
                >
                  <Ionicons name={watching ? 'notifications' : 'notifications-outline'} size={17} color={watching ? '#FFFFFF' : '#C2410C'} />
                  <Text style={[styles.watchText, dk?.green, watching && { color: '#FFFFFF' }]}>
                    {watching
                      ? watching.lastTotal < watching.startTotal
                        ? `${t('Price alert on')} · ${t('down from')} ${money(watching.startTotal)}`
                        : t('Price alert on: we\'ll tell you if it drops')
                      : t('Alert me if this price drops')}
                  </Text>
                </Pressable>
  ) : null;
  const standardBody = (
    <>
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
              <Pressable
                onPress={() => setStdOpen((o) => !o)}
                accessibilityRole="button"
                accessibilityState={{ expanded: stdOpen }}
                style={styles.moreRow}
              >
                <Text style={[styles.moreText, dk?.green]}>{`${t('Total for your dates')} · ${money(live.rate.total)}`}</Text>
                <Ionicons name={stdOpen ? 'chevron-up' : 'chevron-down'} size={15} color="#C2410C" />
              </Pressable>
              {stdOpen ? (
                <>
                  <Text style={[styles.rateSub, dk?.muted]}>{t('Room only, booked on Booking.com or our partner sites')}</Text>
                  <LivePriceBreakdown
                    rate={live.rate}
                    adults={dates.adults}
                    rangeLabel={t('{0} to {1}', { 0: shortDate(dates.checkin), 1: shortDate(dates.checkout) })}
                    dark={isDark}
                  />
                </>
              ) : null}
              {alertBtn}
            </>
          ) : live.state === 'none' ? (
            <Text style={[styles.liveMuted, dk?.greenMuted]}>{liveRatesBusy() ? t('Live prices are busy right now. Try again later or check prices below.') : t('No live rooms returned for these dates. Try other dates or check prices below.')}</Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
  const standardBtn = (
    <>
      {url ? (
        <Pressable style={[styles.btnPrice, perksId ? styles.btnPriceAlt : null]} onPress={() => openExternalUrl(url)} accessibilityRole="link">
          <Text style={[styles.btnPriceText, perksId ? styles.btnPriceAltText : null]}>
            {isValidRange(dates) && picked
              ? `${t('Book standard rate')} · ${partnerLabel} ↗`
              : `${t('Check prices on')} ${partnerLabel}${priceFrom ? ` · from ${priceFrom}` : ''} ↗`}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
  const otherSites = (
    <>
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
    </>
  );
  // Oliver 10 Dec 2026 (Greg at WhataHotel! found the old card confusing): when the perks rate is cheaper than or the
  // same as the standard rate, both prices sit side by side; when it costs more, the perks rate shows alone and the
  // standard rate moves under More options
  const pTotal = perks.state === 'ok' && perks.rate ? perksInCurrency(perks.rate) : null;
  const sTotal = picked && live.state === 'ok' && live.rate ? live.rate.total : null;
  const saving = pTotal != null && sTotal != null ? Math.round(sTotal - pTotal) : null;
  const sideBySide = saving != null && saving >= -4;

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={[styles.title, dk?.ink]}>{t("When are you going?")}</Text>
        {label ? <Text style={[styles.picked, dk?.green]}>{label}</Text> : null}
      </View>
      <FitRow
        value={isCustom ? 'own' : (quick.find((q) => picked && q.checkin === dates.checkin && q.checkout === dates.checkout)?.key ?? null)}
        onPick={(k) => {
          const q = quick.find((x) => x.key === k);
          if (q) update({ checkin: q.checkin, checkout: q.checkout, adults: dates.adults });
          else setPickerOpen(true);
        }}
        items={[
          {
            k: 'own' as string,
            name: t('Your dates'),
            el: (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Pick your own dates')} onPress={() => setPickerOpen(true)} style={[styles.chip, dk?.chip, isCustom && styles.chipOn]}>
                <Text style={[styles.chipLabel, dk?.ink, isCustom && styles.chipLabelOn]} numberOfLines={1}>
                  <Ionicons name="calendar-outline" size={14} color={isCustom ? '#FFFFFF' : isDark ? '#F5EFE8' : '#1D1916'} /> {t('Your dates')}
                </Text>
                <Text style={[styles.chipDates, dk?.muted, isCustom && styles.chipDatesOn]} numberOfLines={1}>
                  {isCustom ? t('{0} to {1}', { 0: shortDate(dates.checkin), 1: shortDate(dates.checkout) }) : t('Pick any dates')}
                </Text>
              </Pressable>
            ),
          },
          ...quick.map((q) => {
            const on = picked && q.checkin === dates.checkin && q.checkout === dates.checkout;
            const when = t('{0} to {1}', { 0: shortDate(q.checkin), 1: shortDate(q.checkout) });
            return {
              k: q.key as string,
              name: `${q.label}, ${when}`,
              el: (
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => update({ checkin: q.checkin, checkout: q.checkout, adults: dates.adults })} style={[styles.chip, dk?.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipLabel, dk?.ink, on && styles.chipLabelOn]} numberOfLines={1}>{q.label}</Text>
                  <Text style={[styles.chipDates, dk?.muted, on && styles.chipDatesOn]} numberOfLines={1}>{when}</Text>
                </Pressable>
              ),
            };
          }),
        ]}
        more={(name, on, open) => {
          const [label, when] = name.split(', ');
          return (
            <Pressable accessibilityRole="button" onPress={open} style={[styles.chip, dk?.chip, on && styles.chipOn]}>
              <Text style={[styles.chipLabel, dk?.ink, on && styles.chipLabelOn]} numberOfLines={1}>
                {label} <Ionicons name="chevron-down" size={13} color={on ? '#FFFFFF' : isDark ? '#F5EFE8' : '#1D1916'} />
              </Text>
              {when ? <Text style={[styles.chipDates, dk?.muted, on && styles.chipDatesOn]} numberOfLines={1}>{when}</Text> : null}
            </Pressable>
          );
        }}
      />
      <View style={styles.adultsRow}>
        <Text style={[styles.adultsLabel, dk?.ink2]}>{t("Adults")}</Text>
        <Pressable accessibilityRole="button"
          accessibilityLabel={t('Fewer adults')}
          hitSlop={8}
          onPress={() => update({ ...dates, adults: Math.max(1, dates.adults - 1) })}
          style={[styles.stepBtn, dk?.chip, isDark && { borderColor: '#6B6055', backgroundColor: '#2E2722' }]}
        >
          <Ionicons name="remove" size={18} color={isDark ? '#F5EFE8' : Colors.navy} />
        </Pressable>
        <Text style={[styles.adultsValue, dk?.ink]}>{dates.adults}</Text>
        <Pressable accessibilityRole="button"
          accessibilityLabel={t('More adults')}
          hitSlop={8}
          onPress={() => update({ ...dates, adults: Math.min(8, dates.adults + 1) })}
          style={[styles.stepBtn, dk?.chip, isDark && { borderColor: '#6B6055', backgroundColor: '#2E2722' }]}
        >
          <Ionicons name="add" size={18} color={isDark ? '#F5EFE8' : Colors.navy} />
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.holidaysLink} onPress={() => router.push(routes.holidays() as never)}>
          <Text style={[styles.holidaysLinkText, isDark && { color: '#FF8B5E' }]}>{t("Holiday ideas →")}</Text>
        </Pressable>
      </View>
      {perksId ? (
        <>
          {/* the hotel behind it, one big price, what you get, one button: like Rate Scout below it (Oliver, 30 Dec 2026) */}
          <View style={styles.vip}>
            {photo ? <Pic photo={photo} /> : null}
            {/* white words over a bright room need the photo a little darker behind them */}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.38) 55%, rgba(0,0,0,0.45) 100%)' } as object]} />
            <View style={styles.vipTop}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Text style={[styles.vipInk, styles.vipTitle]} accessibilityRole="header">{t('VIP perks rate')}</Text>
                <Text style={[styles.vipInk, styles.vipSmall]}>{t('Through our partner WhataHotel!')}</Text>
              </View>
              {sideBySide && saving != null ? <Text style={styles.vipBadge}>{saving >= 5 ? t('{0} less', { 0: money(saving) }) : t('Same price')}</Text> : null}
            </View>
            <View style={styles.vipPrices}>
              {perks.state === 'ok' && perks.rate ? (
                <View style={{ flexShrink: 1 }}>
                  <Private style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
                    <Text style={[styles.vipInk, styles.vipPrice]} numberOfLines={1} adjustsFontSizeToFit>{perksPriceRaw(perks.rate).main}</Text>
                  </Private>
                  <Text style={[styles.vipInk, styles.vipSmall]}>{t('{0} to {1}', { 0: shortDate(dates.checkin), 1: shortDate(dates.checkout) })}</Text>
                </View>
              ) : (
                <Text style={[styles.vipInk, styles.vipWait]}>{perks.state === 'loading' ? t('Checking live perks prices') : capital(t('price on the booking page'))}</Text>
              )}
              {sideBySide && sTotal != null ? (
                <View style={{ flexShrink: 1 }}>
                  <Private style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
                    <Text style={[styles.vipInk, styles.vipOther]} numberOfLines={1} adjustsFontSizeToFit>{moneyRaw(sTotal)}</Text>
                  </Private>
                  <Text style={[styles.vipInk, styles.vipSmall]}>{t('Standard rate')}</Text>
                </View>
              ) : null}
            </View>
            <View style={[styles.vipPerks, bigText && { flexDirection: 'column' }]}>
              {([['cafe', 'Breakfast for two'], ['card', 'Hotel credit'], ['arrow-up-circle', 'Upgrade if available']] as const).map(([icon, name]) => (
                <View key={name} style={[styles.vipPerk, bigText && { flexBasis: 'auto', flexDirection: 'row', alignItems: 'center' }]}>
                  <Ionicons name={icon} size={22} color="#FFFFFF" />
                  <Text style={[styles.vipInk, styles.vipPerkText]}>{t(name)}</Text>
                </View>
              ))}
            </View>
            <Pressable
              style={styles.vipGo}
              onPress={() => openExternalUrl(perks.state === 'ok' && perks.rate ? perks.rate.url : whatahotelUrl(perksId, isValidRange(dates) ? dates : defaultDates()))}
              accessibilityRole="link"
              accessibilityLabel={t('Book VIP perks rate')}
            >
              <Text style={styles.vipGoText} maxFontSizeMultiplier={1.4}>{t('Book VIP perks rate')}</Text>
              <Ionicons name="open-outline" size={19} color="#FFFFFF" />
            </Pressable>
          </View>
          <Pressable
            onPress={() => setPerksOpen((o) => !o)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: perksOpen }}
            style={styles.moreRow}
          >
            <Text style={[styles.moreText, { fontSize: 16, color: isDark ? TAP.dark : TAP.light }]}>{perksOpen ? t('Hide details') : t('What is included')}</Text>
            <Ionicons name={perksOpen ? 'chevron-up' : 'chevron-down'} size={17} color={isDark ? TAP.dark : TAP.light} />
          </Pressable>
          {perksOpen ? (
            <>
              <Text style={[styles.rateSub, dk?.muted]}>{t('Through our partner WhataHotel!: usually breakfast for two, a hotel credit and an upgrade if available')}</Text>
          {perks.state === 'ok' && perks.rate ? (
            <Text style={[styles.perksLive, isDark && { color: '#F5E6DA' }]}>
              {`${picked ? t('Total for your dates') : `${t('Total for')} ${t('{0} to {1}', { 0: shortDate(dates.checkin), 1: shortDate(dates.checkout) })}`} · ${perks.rate.room}`}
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
                    `Standard rate: ${moneyRaw(live.rate!.total)} for ${nights} nights.\nVIP perks rate: ${moneyRaw(p)} for the same dates.\nPerks included: ${perks.rate!.perks || 'not listed'}.\nFree cancellation until: ${perks.rate!.cancelBy || 'not stated'}.\nIs the perks rate worth it for two adults?`,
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
            </>
          ) : null}
          {sideBySide && url ? (
            <Pressable onPress={() => openExternalUrl(url)} accessibilityRole="link" hitSlop={6} style={[styles.divided, dk?.divider]}>
              <Text style={[styles.linkText, dk?.green]}>{`${t('Book standard rate')} · ${partnerLabel} ↗`}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setMoreOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: moreOpen }}
            style={[styles.moreOptions, styles.divided, dk?.divider]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.moreTitle, dk?.ink]}>{t('More options')}</Text>
              <Text style={[styles.liveMuted, dk?.muted]}>
                {watching
                  ? t('Price alert on: we\'ll tell you if it drops')
                  : sideBySide
                    ? t('Price alert and other sites')
                    : sTotal != null
                      ? t('Standard rate {0}, price alert, other sites', { 0: money(sTotal) })
                      : t('Standard rate, price alert, other sites')}
              </Text>
            </View>
            <Ionicons name={moreOpen ? 'chevron-up' : 'chevron-down'} size={18} color={isDark ? '#C9BFB5' : '#6B5E55'} />
          </Pressable>
          {moreOpen ? (
            <View style={{ gap: 10 }}>
              {sideBySide ? alertBtn : (
                <View style={[styles.rateCard, dk?.card]}>
                  <Text style={[styles.rateKicker, dk?.ink]}>{t('Standard rate')}</Text>
                  {standardBody}
                  {standardBtn}
                </View>
              )}
              {otherSites}
            </View>
          ) : null}
        </>
      ) : (
        <>
          <View style={[styles.rateCard, dk?.card]}>
            <Text style={[styles.rateKicker, dk?.ink]}>{t('Standard rate')}</Text>
            {standardBody}
            {standardBtn}
          </View>
          {otherSites}
        </>
      )}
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
    </View>
  );
}

const styles = StyleSheet.create({
  vip: { borderRadius: 22, overflow: 'hidden', backgroundColor: '#15110F', padding: 16, gap: 16 },
  vipInk: { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 6 },
  vipTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  vipTitle: { fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.4 },
  vipSmall: { fontSize: 14.5, lineHeight: 19, fontWeight: '600' },
  vipBadge: { backgroundColor: '#0F7A5C', color: '#FFFFFF', fontSize: 15, fontWeight: '800', borderRadius: 14, overflow: 'hidden', paddingHorizontal: 11, paddingVertical: 6 },
  vipPrices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 24, minHeight: 50 },
  vipPrice: { fontSize: 42, lineHeight: 48, fontWeight: '800', letterSpacing: -1 },
  vipOther: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
  vipWait: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  vipPerks: { flexDirection: 'row', gap: 8 },
  vipPerk: { flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: 6, borderRadius: 16, padding: 11, backgroundColor: 'rgba(0,0,0,0.45)' },
  vipPerkText: { fontSize: 14.5, lineHeight: 18, fontWeight: '700', flexShrink: 1 },
  vipGo: { minHeight: 52, borderRadius: 26, backgroundColor: '#E8501A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  vipGoText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', flexShrink: 1 },
  box: { gap: 10, marginTop: 4 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  title: { fontSize: 15, fontWeight: '800', color: Colors.inkPrimary },
  picked: { fontSize: 13, fontWeight: '700', color: '#C2410C' },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minHeight: 52,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  chipLabel: { fontSize: 13.5, fontWeight: '800', color: Colors.inkPrimary },
  chipLabelOn: { color: '#FFFFFF' },
  chipDates: { fontSize: 11.5, color: Colors.inkMuted, marginTop: 1 },
  chipDatesOn: { color: '#FFFFFF' },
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
  btnPrice: { backgroundColor: '#E8501A', borderRadius: 999, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPriceAlt: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#C2410C' },
  btnPriceAltText: { color: '#C2410C' },
  btnPriceText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  btnPerks: { backgroundColor: '#E8501A', borderRadius: 999, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPerksText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  btnRow: { flexDirection: 'row', gap: 10 },
  btnStd: { flex: 1, borderWidth: 1.5, borderColor: '#C2410C', backgroundColor: '#FFFFFF', borderRadius: 999, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnStdText: { color: '#C2410C', fontWeight: '800', fontSize: 15 },
  perksLive: { fontSize: 14, lineHeight: 20, color: '#1D1916' },
  altBtn: { borderWidth: 1, borderColor: '#D9C7B4', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  altBtnText: { color: '#C2410C', fontWeight: '800', fontSize: 13 },
  liveBox: { backgroundColor: '#F7F3EE', borderRadius: 12, padding: 11, gap: 3 },
  liveBig: { fontSize: 16, fontWeight: '900', color: '#C2410C' },
  liveSmall: { fontSize: 13, fontWeight: '700', color: '#C2410C' },
  watchBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#D9C7B4', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, minHeight: 38 },
  watchBtnOn: { backgroundColor: '#E8501A' },
  watchText: { fontSize: 13.5, fontWeight: '800', color: '#C2410C' },
  liveMuted: { fontSize: 13, color: '#4A3F38', lineHeight: 18 },
  rateCard: { borderWidth: 1.5, borderColor: '#E2DAD0', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, gap: 8 },
  rateCardVip: { borderColor: '#F0B48E', backgroundColor: '#FFF8F2' },
  rateKicker: { fontSize: 16, fontWeight: '800', color: '#1D1916' },
  rateSub: { fontSize: 12.5, lineHeight: 17, color: '#6B5E55', marginTop: -4 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  moreText: { fontSize: 14, fontWeight: '700' },
  totalLine: { fontSize: 13.5, fontWeight: '600', color: '#6B5E55' },
  tilesRow: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderWidth: 1.5, borderColor: '#E2DAD0', backgroundColor: '#FFFFFF', borderRadius: 18, padding: 13, gap: 6 },
  tileVip: { borderWidth: 2.5, borderColor: '#E8501A', backgroundColor: '#FFF4EE' },
  tileTall: { flex: 0, alignSelf: 'stretch' },
  tileHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  tileWideBody: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  tilePrice: { fontSize: 30, fontWeight: '900', color: '#1D1916', letterSpacing: -0.5 },
  tileSub: { fontSize: 13, lineHeight: 18, color: '#6B5E55' },
  badge: { backgroundColor: '#E2F5E9', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, flexShrink: 1 },
  badgeText: { color: '#1A8C4A', fontWeight: '800', fontSize: 12 },
  divided: { borderTopWidth: 1, borderTopColor: '#E8E2DA', paddingTop: 12 },
  linkText: { fontSize: 15, fontWeight: '700', color: '#C2410C' },
  moreOptions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  moreTitle: { fontSize: 15, fontWeight: '700', color: '#1D1916' },
});
