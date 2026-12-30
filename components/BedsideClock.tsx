import { useDarkFootInPopUp } from '../lib/navButtons';
import { Ionicons } from '../lib/SystemIcon';
import { StatusBar } from 'expo-status-bar';
import { showTemp } from '../lib/temperature';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { formatInZone } from '../lib/airports';
import { isAlarmAvailable, setWakeAlarm } from '../lib/alarm';
import { lightImpact } from '../lib/haptics';
import { useScreenBrightness } from '../lib/screenBrightness';
import { playChime } from '../lib/sounds';
import { tomorrowWeather, weatherWords, type Tomorrow } from '../lib/travelExtras';
import { getLanguage, t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { BoardsJournalSwitch, SWITCH_H } from './BoardsJournalSwitch';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { brandLogoSource } from '../lib/widgetSync';

const WARM = '#FFB066';
const DIM = 'rgba(255,176,102,0.55)';

/**
 * Bedside clock (Oliver 11 Dec): stand the phone half open on the bedside table at the hotel and it turns into a dim,
 * warm clock: the time, sunrise, tomorrow's weather and, when you're leaving tomorrow, checkout. Tap to go back.
 * Deliberately dark and amber so it doesn't light up the room. From build 1.3.4 it can also set a wake-up alarm
 * (AlarmKit on iOS 26+, the Clock app on Android); the button hides where the phone can't.
 */
export function BedsideClock(props: { hotel: Hotel; zone: string; checkoutTomorrow?: string | null; onClose: () => void; /** folded: the Boards | Journal switch */ modeSwitch?: boolean }) {
  // QA 12 Dec 2026 (iPhone Duo, tent mode): the battery and clock still showed. With view-controller-based status bar
  // appearance (Info.plist), iOS asks the native screen under the board, which never hears <StatusBar hidden>. React
  // Native's own Modal does follow it, but only for a change made after the modal is up, so the clock opens in a
  // full-screen modal and hides the status bar once it is showing. Closing the modal hands the status bar back.
  const [shown, setShown] = useState(false);
  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
      statusBarTranslucent
      navigationBarTranslucent
      onShow={() => setShown(true)}
      onRequestClose={props.onClose}
    >
      {shown ? <StatusBar style="light" hidden animated /> : null}
      <ClockFace {...props} />
    </Modal>
  );
}

function ClockFace({ hotel, zone, checkoutTomorrow, onClose, modeSwitch }: { hotel: Hotel; zone: string; checkoutTomorrow?: string | null; onClose: () => void; modeSwitch?: boolean }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  useDarkFootInPopUp(true, win.width);
  const [now, setNow] = useState(new Date());
  const [tm, setTm] = useState<Tomorrow | null>(null);
  // 1.3.6: a clock that stays on all night, dimmed low so it doesn't light up the room (put back on close)
  useScreenBrightness(true, 0.08);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    let on = true;
    tomorrowWeather(hotel.lat, hotel.lng).then((x) => on && setTm(x)).catch(() => undefined);
    return () => {
      on = false;
    };
  }, [hotel.lat, hotel.lng]);

  const time = formatInZone(now, zone) || `${now.getHours()}`.padStart(2, '0') + ':' + `${now.getMinutes()}`.padStart(2, '0');
  let day = '';
  try {
    day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: zone }).format(now);
  } catch {}
  // the close button and the Boards | Journal switch have their own row at the top; the clock and everything under it
  // start below that row (Oliver's Duo 12 Dec: the switch sat on the giant digits)
  const topRow = 14 + Math.max(44, modeSwitch ? SWITCH_H : 44) + 10;
  const clockSize = Math.min(win.width * 0.3, (win.height - insets.top - topRow - insets.bottom) * 0.36);
  const w = weatherWords(tm?.code ?? null);

  return (
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close the bedside clock')} style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', zIndex: 50, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + topRow, paddingBottom: insets.bottom }]}>
      {/* a night clock: no status bar (it was dark-on-black with only a green battery showing; QA 12 Dec 2026, iPad);
          hidden by BedsideClock once its modal is up */}
      {/* a close mark you can see, dim like the rest (tapping anywhere still closes; QA 11 Dec, iPhone 17 Pro Max) */}
      <Pressable
        onPress={onClose}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('Close the bedside clock')}
        style={{ position: 'absolute', top: insets.top + 12, left: insets.left + 16, width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(232,160,90,0.35)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="close" size={22} color={WARM} style={{ opacity: 0.7 }} />
      </Pressable>
      {modeSwitch ? (
        <View style={{ position: 'absolute', top: insets.top + 14, left: insets.left + 72 }}>
          <BoardsJournalSwitch value="boards" tone="dark" />
        </View>
      ) : null}
      <Text style={{ color: WARM, fontSize: clockSize, fontWeight: '200', fontVariant: ['tabular-nums'], letterSpacing: -2, opacity: 0.9 }} numberOfLines={1} adjustsFontSizeToFit>
        {time}
      </Text>
      <Text style={{ color: DIM, fontSize: 22, fontWeight: '600', marginTop: -6 }}>{day}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 28, marginTop: 26, flexWrap: 'wrap', justifyContent: 'center' }}>
        {tm?.sunrise ? (
          <View style={styles.item}>
            <Ionicons name="sunny-outline" size={24} color={DIM} />
            <Text style={styles.big}>{tm.sunrise}</Text>
            <Text style={styles.small}>{t('Sunrise')}</Text>
          </View>
        ) : null}
        {tm?.maxC != null ? (
          <View style={styles.item}>
            <Ionicons name={`${w.icon}-outline` as never} size={24} color={DIM} />
            <Text style={styles.big}>{tm.minC != null ? `${showTemp(tm.maxC, false)} / ${showTemp(tm.minC)}` : showTemp(tm.maxC)}</Text>
            <Text style={styles.small}>{`${t('Tomorrow')}${w.label ? `, ${getLanguage() === 'de' ? w.label : w.label.toLowerCase()}` : ''}${tm.rainPct != null && tm.rainPct >= 40 && !/rain|shower|drizzle/i.test(w.label || '') ? `, ${t('{pct}% rain', { pct: tm.rainPct })}` : tm.rainPct != null && tm.rainPct >= 40 ? ` (${tm.rainPct}%)` : ''}`}</Text>
          </View>
        ) : null}
        {checkoutTomorrow ? (
          <View style={styles.item}>
            <Ionicons name="key-outline" size={24} color={DIM} />
            <Text style={styles.big}>{checkoutTomorrow}</Text>
            <Text style={styles.small}>{t('Checkout tomorrow')}</Text>
          </View>
        ) : null}
      </View>
      <WakeAlarm zone={zone} hotelName={hotel.name} />
      {/* the hotel at the foot: its photo and its own logo, softened for the dark room (Oliver 11 Dec: it was a plain
          brown box). Dimmed as a whole, never tinted, so the logo keeps its real colours */}
      {/* (0.42 left the name almost invisible, final QA 12 Dec: still soft for a dark room, but readable) */}
      <View style={{ marginTop: 26, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: 0.72 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1A1410' }}>
          <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail) as never} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} />
        </View>
        {brandLogoSource(hotel.brand, hotel.id) ? (
          <View style={{ backgroundColor: '#D9CBB4', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
            <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={20} maxWidth={110} bare onLight />
          </View>
        ) : null}
        <Text style={{ color: WARM, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>{hotel.name}</Text>
      </View>
    </Pressable>
  );
}

const CHIPS = ['06:30', '07:00', '07:30', '08:00'];
const pad = (n: number) => `${n}`.padStart(2, '0');

/** "Set a wake-up alarm": quick times plus a custom one, in the same dim amber as the clock. */
function WakeAlarm({ zone, hotelName }: { zone: string; hotelName: string }) {
  const [can] = useState(() => isAlarmAvailable());
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState<number | null>(null); // minutes after midnight
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!can) return null;

  const set = async (hhmm: string) => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setErr(null);
    const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
    const r = await setWakeAlarm(h, m, t('Good morning at {name}', { name: hotelName }).slice(0, 60), zone);
    setBusy(false);
    if (r.ok) {
      playChime(); // a soft two-note chime to say it's set (follows the silent switch)
      setDone(hhmm);
      setOpen(false);
    } else {
      setErr(r.reason === 'denied' ? t('Alarms are switched off for StayOdds in Settings') : r.reason === 'noclock' ? t('No clock app on this phone can take the alarm') : t("The alarm couldn't be set. Please try again"));
    }
  };
  const step = (d: number) => {
    lightImpact();
    setCustom((c) => (((c ?? 7 * 60) + d) % 1440 + 1440) % 1440);
  };

  if (done && !open) {
    return (
      <Pressable onPress={() => { setDone(null); setOpen(true); }} accessibilityRole="button" accessibilityLabel={t('Alarm set for {time}. Change it', { time: done })} style={[styles.alarmBtn, { marginTop: 30, borderColor: 'rgba(255,176,102,0.35)' }]}>
        <Ionicons name="checkmark-circle-outline" size={20} color={WARM} />
        <Text style={styles.alarmText}>{t('Alarm set for {time}', { time: done })}</Text>
      </Pressable>
    );
  }
  if (!open) {
    return (
      <Pressable onPress={() => { lightImpact(); setOpen(true); }} accessibilityRole="button" accessibilityLabel={t('Set a wake-up alarm')} style={[styles.alarmBtn, { marginTop: 30 }]}>
        <Ionicons name="alarm-outline" size={20} color={WARM} />
        <Text style={styles.alarmText}>{t('Set a wake-up alarm')}</Text>
      </Pressable>
    );
  }
  const customLabel = `${pad(Math.floor((custom ?? 420) / 60))}:${pad((custom ?? 420) % 60)}`;
  return (
    <Pressable onPress={() => undefined} style={{ marginTop: 26, alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
      <Text style={styles.small}>{t('Wake me at')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
        {CHIPS.map((c) => (
          <Pressable key={c} onPress={() => set(c)} disabled={busy} accessibilityRole="button" accessibilityLabel={t('Set an alarm for {time}', { time: c })} style={styles.chip}>
            <Text style={styles.chipText}>{c}</Text>
          </Pressable>
        ))}
        {custom == null ? (
          <Pressable onPress={() => { lightImpact(); setCustom(7 * 60 + 15); }} accessibilityRole="button" accessibilityLabel={t('Choose another time')} style={styles.chip}>
            <Text style={styles.chipText}>{t('Other time')}</Text>
          </Pressable>
        ) : null}
      </View>
      {custom != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable onPress={() => step(-15)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('15 minutes earlier')} style={styles.round}>
            <Ionicons name="remove" size={22} color={WARM} />
          </Pressable>
          <Text style={[styles.big, { minWidth: 92, textAlign: 'center' }]}>{customLabel}</Text>
          <Pressable onPress={() => step(15)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('15 minutes later')} style={styles.round}>
            <Ionicons name="add" size={22} color={WARM} />
          </Pressable>
          <Pressable onPress={() => set(customLabel)} disabled={busy} accessibilityRole="button" accessibilityLabel={t('Set an alarm for {time}', { time: customLabel })} style={[styles.chip, { backgroundColor: 'rgba(255,176,102,0.18)' }]}>
            <Text style={styles.chipText}>{t('Set')}</Text>
          </Pressable>
        </View>
      ) : null}
      {err ? <Text style={[styles.small, { textAlign: 'center' }]}>{err}</Text> : null}
      <Pressable onPress={() => { setOpen(false); setErr(null); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Not now')}>
        <Text style={[styles.small, { opacity: 0.8 }]}>{t('Not now')}</Text>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  alarmBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: 'rgba(255,176,102,0.55)', borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
  alarmText: { color: WARM, fontSize: 17, fontWeight: '600', opacity: 0.9 },
  chip: { borderWidth: 1.5, borderColor: 'rgba(255,176,102,0.5)', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, minWidth: 74, alignItems: 'center' },
  chipText: { color: WARM, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'], opacity: 0.9 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: 'rgba(255,176,102,0.45)', alignItems: 'center', justifyContent: 'center' },
  item: { alignItems: 'center', gap: 2, minWidth: 110 },
  big: { color: WARM, fontSize: 28, fontWeight: '500', fontVariant: ['tabular-nums'], opacity: 0.85 },
  small: { color: DIM, fontSize: 15, fontWeight: '600' },
});
