/**
 * Every choice of Explore and of the Map, one question at a time (Oliver, 1 Jan 2027: "1 step at a time on the menus, please").
 * The first page is a short list, each line with what is chosen now; a tap opens its own page of big answers and comes back.
 * Explore and the Map share all of it, so both look and work the same.
 */
import React, { useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { clearDatePrices, datesShort, priceSteps, setMaxPerNight, shortMoney, useDatePrices } from '../lib/datePrices';
import { fmtNum } from '../lib/format';
import { selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getMonthShortName } from '../lib/insights';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useStayOdds } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { useSheetTop } from '../lib/useSheetTop';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { Modal } from './SheetModal';
import { BigAnswer, QuietLink, StepBody, StepButton, StepHead, useStepColors } from './Steps';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Photo = ReturnType<typeof resolveHotelPhotoSource>;

/** An answer that can be the chosen one: BigAnswer's box, with a tick on what is on. */
export function Pick({ label, sub, on, many, photo, face, onPress }: { label: string; sub?: string | null; on: boolean; /** more than one can be on */ many?: boolean; photo?: Photo; /** a picture in place of the words (an award's own logo); `label` is still read out */ face?: React.ReactNode; onPress: () => void }) {
  const c = useStepColors();
  return (
    <PressableBounce
      scaleTo={0.97}
      onPress={() => { selectionTick(); onPress(); }}
      accessibilityRole={many ? 'checkbox' : 'radio'}
      accessibilityLabel={[label, sub].filter(Boolean).join('. ')}
      accessibilityState={many ? { checked: on } : { selected: on }}
      style={{ minHeight: photo ? 76 : 60, borderRadius: 18, borderWidth: on ? 2 : 1, borderColor: on ? '#E8501A' : c.line, backgroundColor: c.tile, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: photo ? 10 : 16, paddingRight: 14, paddingVertical: photo ? 10 : 8 }}
    >
      {photo ? <Image source={photo} style={{ width: 78, height: 56, borderRadius: 13 }} contentFit="cover" cachePolicy="memory-disk" accessible={false} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {face ?? <Text style={{ color: c.ink, fontSize: 18, lineHeight: 23, fontWeight: '800' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{label}</Text>}
        {sub ? <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      </View>
      {on ? <Ionicons name="checkmark-circle" size={24} color={c.tap} /> : many ? <Ionicons name="ellipse-outline" size={24} color={c.sub} /> : null}
    </PressableBounce>
  );
}

/** The twelve months two by two, so the whole year is on show. 0 is any month; leave `value` out where nothing is chosen yet. */
export function MonthPicks({ value, onPick }: { value?: number; onPick: (m: number) => void }) {
  return (
    <>
      <Pick label={t('Any month')} on={value === 0} onPress={() => onPick(0)} />
      {[1, 3, 5, 7, 9, 11].map((m) => (
        <View key={m} style={{ flexDirection: 'row', gap: 8 }}>
          {[m, m + 1].map((x) => <View key={x} style={{ flex: 1 }}><Pick label={getMonthShortName(x)} on={value === x} onPress={() => onPick(x)} /></View>)}
        </View>
      ))}
    </>
  );
}

export type StepNav = { /** open a page of its own */ open: (page: string) => void; /** the answer is given: back to the list it came from */ back: () => void };
export type FilterPage = { title: string; /** a list of other places to go, not a filter: no "Show hotels" under it */ links?: boolean; body: (nav: StepNav) => React.ReactNode };

/** each place with the photo of one of its hotels, never the same hotel twice */
function WherePage({ choices, value, onPick }: { choices: { k: string; label: string; /** the region or country as our hotels say it; none for the whole world */ place?: string }[]; value: string; onPick: (k: string) => void }) {
  const { hotels } = useStayOdds();
  const photos = useMemo(() => {
    const used = new Set<string>();
    const out: Record<string, Photo> = {};
    for (const c of choices) {
      if (!c.place) continue;
      const h = hotels.find((x) => (x.region === c.place || x.country === c.place) && !used.has(x.id) && Boolean(resolveHotelPhotoSource(x.id, x.thumbnail)));
      if (!h) continue;
      used.add(h.id);
      out[c.k] = resolveHotelPhotoSource(h.id, h.thumbnail);
    }
    return out;
  }, [choices, hotels]);
  return choices.map((c) => <Pick key={c.k} label={c.label} photo={photos[c.k]} on={c.k === value} onPress={() => onPick(c.k)} />);
}

function PricePage({ price, onDates, back }: { price: PriceProps; onDates: () => void; back: () => void }) {
  const c = useStepColors();
  const dp = useDatePrices();
  const cap = dp.maxPerNight;
  const steps = priceSteps(dp);
  const caps = cap != null && !steps.includes(cap) ? [...steps, cap].sort((a, b) => a - b) : steps;
  const anyPriced = Object.keys(dp.prices).length > 0;
  const say = (words: string) => <Text style={{ color: c.ink, fontSize: 16, lineHeight: 22, fontWeight: '700', marginBottom: 4 }} maxFontSizeMultiplier={1.4}>{words}</Text>;
  // the prices are for the dates, so those come first
  if (!dp.dates) return <BigAnswer icon="calendar-outline" label={t('Add dates')} onPress={onDates} />;
  return (
    <>
      {dp.loading ? <BigAnswer label={t('Checking prices…')} busy onPress={() => undefined} /> : dp.busy ? say(t('Live prices are busy right now. Try again later.')) : !anyPriced ? say(t('No prices yet')) : price.priced ? say(t('{0} · {1} of {2} free', { 0: datesShort(dp.dates), 1: price.free, 2: price.priced })) : null}
      {caps.length ? [null, ...caps].map((s) => <Pick key={String(s)} label={s == null ? t('Any price') : t('Under {0}', { 0: shortMoney(s, dp.currency) })} on={cap === s} onPress={() => { setMaxPerNight(s); back(); }} />) : null}
      {dp.loading ? null : !anyPriced ? <BigAnswer icon="cash-outline" label={t('Show live prices')} onPress={price.look} /> : price.more > 0 ? <BigAnswer icon="refresh" label={price.moreLabel} onPress={price.look} /> : null}
      {anyPriced && !dp.loading ? <QuietLink label={t('Hide prices')} onPress={() => { clearDatePrices(); back(); }} /> : null}
    </>
  );
}

type PriceProps = { /** of the hotels on show: priced, and with rooms */ priced: number; free: number; /** how many the next tap would price */ more: number; moreLabel: string; look: () => void };

export function FilterSteps({ visible, startAt, onClose, onClear, count, onDates, month, where, price, trip, more, pages, ideas, children }: {
  visible: boolean;
  /** the page that is open when the sheet comes up (the Map's trophy opens Awards) */
  startAt?: string;
  onClose: () => void;
  /** nothing chosen: no Clear */
  onClear?: () => void;
  /** how many hotels are left */
  count: number;
  onDates: () => void;
  /** the best month to go, where the page has it */
  month?: { value: number; set: (m: number) => void };
  where: { value: string; /** the whole world */ any: string; set: (k: string) => void; choices: { k: string; label: string; place?: string }[] };
  price: PriceProps;
  /** only one trip's hotels are shown */
  trip?: { name: string; clear: () => void };
  /** what is chosen behind "More" */
  more: string[];
  /** 'more', and the pages behind it */
  pages: Record<string, FilterPage>;
  /** there is an 'ideas' page */
  ideas?: boolean;
  /** sheets of its own (the calendar) */
  children?: React.ReactNode;
}) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const sheetTop = useSheetTop();
  const dp = useDatePrices();
  const [path, setPath] = useState<string[]>(startAt ? [startAt] : []);
  const [was, setWas] = useState(visible);
  if (was !== visible) {
    setWas(visible);
    if (visible) setPath(startAt ? [startAt] : []);
  }
  const nav: StepNav = { open: (p) => setPath((x) => [...x, p]), back: () => setPath((x) => x.slice(0, -1)) };
  const dates = datesShort(dp.dates);
  const anyPriced = Object.keys(dp.prices).length > 0;
  const openPrice = () => {
    nav.open('price');
    // asking for a price is asking for the prices: no switch to find first
    if (!dp.dates) onDates();
    else if (!anyPriced && !dp.loading) price.look();
  };
  const shared: Record<string, FilterPage> = {
    when: {
      title: t('When are you going?'),
      body: () => (
        <>
          <BigAnswer icon="calendar-outline" label={t('Dates')} value={dates || t('Add dates')} onPress={onDates} />
          <BigAnswer icon="sunny-outline" label={t('Best month to go')} value={month?.value ? getMonthShortName(month.value) : t('Any')} onPress={() => nav.open('month')} />
        </>
      ),
    },
    month: { title: t('Best month to go'), body: () => <MonthPicks value={month?.value ?? 0} onPick={(m) => { month?.set(m); nav.back(); }} /> },
    where: { title: t('Where to?'), body: () => <WherePage choices={where.choices} value={where.value} onPick={(k) => { where.set(k); nav.back(); }} /> },
    price: { title: t('How much a night?'), body: () => <PricePage price={price} onDates={onDates} back={nav.back} /> },
    trip: {
      title: t('Which hotels?'),
      body: () => (
        <>
          <Pick label={trip?.name ?? ''} on={Boolean(trip)} onPress={nav.back} />
          <Pick label={t('All hotels')} on={!trip} onPress={() => { trip?.clear(); nav.back(); }} />
        </>
      ),
    },
  };
  const step = path[path.length - 1] ?? 'home';
  const page = shared[step] ?? pages[step];
  const when = [dates, month?.value ? getMonthShortName(month.value) : ''].filter(Boolean).join(', ');
  // the clock's column on the Duo, the notch of a phone on its side
  const left = 16 + (insets.left > 40 ? insets.left : 0);
  const right = 16 + (insets.right > 40 ? insets.right : 0);
  return (
    // an iPhone's page sheet has gone by the time it asks (a swipe down): only Android's back button goes back a step
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => (Platform.OS === 'android' && path.length ? nav.back() : onClose())}>
      <View style={{ flex: 1, backgroundColor: colors.sand, alignItems: 'center', paddingTop: Platform.OS === 'android' ? sheetTop + 10 : 20, paddingLeft: left, paddingRight: right, paddingBottom: Math.max(Platform.OS === 'ios' ? Math.min(insets.bottom, 34) /* not the tab bar behind the sheet */ : insets.bottom, 14) + 4 }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 640 }}>
          <StepHead title={page?.title ?? t('What matters most?')} icon="options-outline" onBack={path.length ? nav.back : null} onClose={onClose} />
          <StepBody key={path.join('/')} step={step}>
            {page ? page.body(nav) : (
              <>
                {trip ? <BigAnswer icon="briefcase-outline" label={t('Trip')} value={trip.name} onPress={() => nav.open('trip')} /> : null}
                <BigAnswer icon="calendar-outline" label={t('When')} value={when || t('Any time')} onPress={() => (month ? nav.open('when') : onDates())} />
                <BigAnswer icon="location-outline" label={t('Where')} value={where.value === where.any ? t('Anywhere') : where.choices.find((c) => c.k === where.value)?.label ?? t('Anywhere')} onPress={() => nav.open('where')} />
                <BigAnswer icon="pricetag-outline" label={t('Price')} value={dp.maxPerNight != null ? t('Under {0}', { 0: shortMoney(dp.maxPerNight, dp.currency) }) : dp.loading ? t('Checking prices…') : t('Any')} onPress={openPrice} />
                <BigAnswer icon="options-outline" label={t('More')} value={more.join(', ') || null} onPress={() => nav.open('more')} />
                {ideas ? <BigAnswer icon="bulb-outline" label={t('Ideas')} onPress={() => nav.open('ideas')} /> : null}
                {onClear ? <QuietLink label={t('Clear')} onPress={onClear} /> : null}
              </>
            )}
          </StepBody>
          <View style={{ flex: 1 }} />
          {page?.links ? null : <StepButton label={count === 0 ? t('No hotels match') : count === 1 ? t('Show 1 hotel') : t('Show {0} hotels', { 0: count >= 4000 ? `${fmtNum(4000)}+` : fmtNum(count) })} onPress={onClose} />}
        </View>
        {children}
      </View>
    </Modal>
  );
}
