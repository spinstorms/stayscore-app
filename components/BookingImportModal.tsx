import { aiReadBookingStays, aiStatus } from '../lib/onDeviceAI';
import { Ionicons } from '../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useClearOfColumn } from '../lib/clearOfColumn';
import { Text, TextInput } from '../lib/TText';
import {
  dedupe,
  describeItem,
  parseBooking,
  rideLinkOnly,
  parseCalendarEvents,
  type ImportedItem,
} from '../lib/bookingImport';
import { canReadCalendar, canReadScreenshots, canScanConfirmation, pickScreenshotText, readCalendar, scanConfirmation } from '../lib/bookingImportNative';
import { lightImpact } from '../lib/haptics';
import { rememberStayBookings } from '../lib/stayBookings';
import { shortDate } from '../lib/dates';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { NEW_TRIP, tripForBooking, tripsToOffer, type ImportTrip } from '../lib/importTrip';
import { dropWaitingMail, tripMailOn } from '../lib/tripMail';
import { TripMailCard } from './TripMailCard';
import { dkTone } from '../lib/appearance';
import { closeUnlessTyping } from '../lib/tapAway';

const MODE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  flight: 'airplane-outline',
  seaplane: 'paper-plane-outline',
  boat: 'boat-outline',
  train: 'train-outline',
  transfer: 'car-outline',
  stay: 'bed-outline',
};

export interface BookingImportModalProps {
  visible: boolean;
  onClose: () => void;
  hotels: Hotel[];
  trips: ImportTrip[];
  openTripId: string | null;
  /** text handed over by the share sheet; parsed as soon as the sheet opens */
  initialText?: string | null;
  initialLabel?: string | null;
  /** the forwarded email this text came from; it leaves the waiting list once added */
  initialMail?: string | null;
  /** opened from New Trip: what is found makes a new trip */
  fresh?: boolean;
  /** a flight by its number, offered beside the other ways in */
  onAddFlight?: () => void;
  /** `into`: the trip's id, or NEW_TRIP */
  onApply: (items: ImportedItem[], into: string) => void;
}

export function BookingImportModal({ visible, onClose, hotels, trips, openTripId, initialText, initialLabel, initialMail, fresh, onAddFlight, onApply }: BookingImportModalProps) {
  const { isDark } = useThemeColors();
  const c = {
    bg: isDark ? dkTone('#1B1815') : '#F7F0E3',
    card: isDark ? dkTone('#26211D') : '#FFFFFF',
    border: isDark ? dkTone('#3A322B') : '#ECE0D3',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    muted: isDark ? '#948B80' : '#6B6257',
    orange: '#E8501A',
  };
  const [text, setText] = useState('');
  const [items, setItems] = useState<ImportedItem[]>([]);
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const mail = useRef<string | null>(null);
  /** the trip tapped below; until then the one whose dates fit */
  const [tapped, setTapped] = useState<string | null>(null);

  // the sheet sits on top of the keyboard, scrolled to the box being typed in (an open Fold hid it)
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const beside = useClearOfColumn(18);
  const [keys, setKeys] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const boxY = useRef(0);
  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    const a = Keyboard.addListener('keyboardDidShow', (e) => {
      // Android's keyboard height leaves out the bar under it
      setKeys(e.endCoordinates.height + (Platform.OS === 'android' ? insets.bottom : 0));
      setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, boxY.current - 8), animated: true }), 80);
    });
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); setKeys(0); };
  }, [visible, insets.bottom]);

  const showScreenshot = canReadScreenshots();
  const showCalendar = canReadCalendar();
  // 1.3.4: camera scan of a printed confirmation (hidden on older builds and phones that can't)
  const [showScan, setShowScan] = useState(false);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    void canScanConfirmation().then((yes) => {
      if (live) setShowScan(yes);
    });
    return () => {
      live = false;
    };
  }, [visible]);

  const setFound = (found: ImportedItem[], emptyNote: string, raw?: string, source?: string) => {
    const all = dedupe(found);
    setItems(all);
    setPicked(Object.fromEntries(all.map((_, i) => [i, true])));
    setNote(all.length ? null : emptyNote);
    if (all.length) setTimeout(() => scroll.current?.scrollTo({ y: 0, animated: true }), 60);
    // no hotel stay found: let on-device AI read it (N71); every date it returns must be written in the email
    if (raw && !all.some((x) => x.kind === 'stay')) {
      void (async () => {
        try {
          const ai = await aiStatus();
          if (!ai.available) return;
          const stays = await aiReadBookingStays(raw, hotels, source || t('Shared booking'));
          if (!stays.length) return;
          const merged = dedupe([...all, ...stays]);
          setItems(merged);
          setPicked(Object.fromEntries(merged.map((_, i) => [i, true])));
          setNote(null);
        } catch {}
      })();
    }
  };

  useEffect(() => {
    if (!visible) return;
    mail.current = initialMail ?? null;
    setTapped(fresh ? NEW_TRIP : null);
    if (initialText) {
      setText(initialText.slice(0, 20000));
      setFound(parseBooking(initialText, hotels, initialLabel || t('Shared booking')), rideLinkOnly(initialText) ? t('That link only shows the ride live. Share a screenshot or the receipt and StayOdds reads the time and places.') : t('No flights, transfers or hotel dates found in what was shared.'), initialText, initialLabel || t('Shared booking'));
    } else {
      setItems([]);
      setPicked({});
      setNote(null);
      setText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialText]);

  const readText = (raw: string, source: string, from: string | null = null) => {
    mail.current = from;
    setText(raw.slice(0, 20000));
    setFound(parseBooking(raw, hotels, source), rideLinkOnly(raw) ? t('That link only shows the ride live. Share a screenshot or the receipt and StayOdds reads the time and places.') : t('Nothing recognisable yet. Paste the whole confirmation email, including dates and times.'), raw, source);
  };

  const pasteClipboard = async () => {
    lightImpact();
    try {
      const raw = await Clipboard.getStringAsync();
      if (!raw?.trim()) {
        // something is copied, but iOS said no to the paste: that is not an empty clipboard (31 Dec 2026)
        const refused = await Clipboard.hasStringAsync().catch(() => false);
        setNote(refused ? t('Pasting was not allowed. Touch and hold the box above, then tap Paste.') : t('Your clipboard is empty. In Mail, select the whole booking email, tap Copy, then come back.'));
        return;
      }
      readText(raw, t('Copied email'));
    } catch {
      setNote(t('Could not read the clipboard.'));
    }
  };

  const fromScreenshot = async () => {
    lightImpact();
    setBusy('screenshot');
    const raw = await pickScreenshotText();
    setBusy(null);
    if (raw == null) return;
    if (!raw.trim()) {
      setNote(t('No text found in that image. Try a sharper screenshot of the booking.'));
      return;
    }
    readText(raw, t('Screenshot'));
  };

  const fromCamera = async () => {
    lightImpact();
    setBusy('scan');
    const r = await scanConfirmation();
    setBusy(null);
    if (r.status === 'ok') {
      readText(r.text, t('Printed confirmation'));
      return;
    }
    if (r.status === 'denied') setNote(t('StayOdds needs the camera to read your confirmation. Turn it on in Settings, then try again.'));
    else if (r.status === 'unavailable') setNote(t('The camera scanner is not available right now. You can take a photo and use Read a screenshot instead.'));
  };

  const fromCalendar = async () => {
    lightImpact();
    setBusy('calendar');
    const events = await readCalendar(400);
    setBusy(null);
    if (events === null) {
      setNote(t('StayOdds needs calendar access to find bookings. Allow it, then tap Find in my calendar again (or turn it on in Settings).'));
      return;
    }
    setText('');
    mail.current = null;
    setFound(parseCalendarEvents(events, hotels), t('No flights or hotel stays found in your calendar for the coming year.'));
  };

  const chosen = useMemo(() => items.filter((_, i) => picked[i]), [items, picked]);
  const into = tapped ?? tripForBooking(chosen.length ? chosen : items, trips, openTripId, !initialText);
  const offer = useMemo(() => tripsToOffer(items, trips, into), [items, trips, into]);
  // two trips with the same name: the date tells them apart
  const twins = new Set(offer.map((x) => x.name).filter((n, i, all) => all.indexOf(n) !== i));
  const intoName = trips.find((x) => x.id === into)?.name ?? '';

  const apply = () => {
    if (!chosen.length) return;
    lightImpact();
    // confirmation number, room, guests, price, booking site, hotel phone and address, for the Wallet pass
    void rememberStayBookings(chosen);
    if (mail.current) void dropWaitingMail(mail.current);
    onApply(chosen, into);
  };

  const SourceButton = ({ icon, label, onPress, id }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; id: string }) => (
    <Pressable
      onPress={onPress}
      disabled={Boolean(busy)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[s.source, { backgroundColor: c.card, borderColor: c.border, opacity: busy && busy !== id ? 0.5 : 1 }]}
    >
      {busy === id ? <ActivityIndicator size="small" color={c.orange} /> : <Ionicons name={icon} size={20} color={c.orange} />}
      <Text style={[s.sourceText, { color: c.ink }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.bg, borderColor: c.border }, beside, keys ? { marginBottom: keys, maxHeight: winH - keys - 40, paddingBottom: 14 } : null]}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={[s.eyebrow, { color: c.orange }]}>{t('IMPORT BOOKINGS')}</Text>
              <Text style={[s.title, { color: c.ink }]} numberOfLines={1}>
                {into === NEW_TRIP && trips.length ? t('New trip') : intoName ? t('Add to {name}', { name: intoName }) : t('Add flights, boats and stays')}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={22} color={c.ink} />
            </Pressable>
          </View>

          <ScrollView keyboardDismissMode="on-drag" ref={scroll} contentContainerStyle={{ gap: 12, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {/* what was found comes first: it sat out of sight under the pasted words (31 Dec 2026) */}
            {items.length ? (
              <View style={{ gap: 8 }}>
                <Text style={[s.found, { color: c.ink }]}>
                  {t('Found {n}', { n: items.length })} · {t('tap to leave one out')}
                </Text>
                {items.map((it, i) => {
                  const { title, detail } = describeItem(it);
                  const on = Boolean(picked[i]);
                  const icon = it.kind === 'stay' ? MODE_ICON.stay : MODE_ICON[it.mode];
                  const unmatched = it.kind === 'stay' && !it.hotelId;
                  return (
                    <Pressable
                      key={i}
                      onPress={() => setPicked((p) => ({ ...p, [i]: !p[i] }))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      style={[s.item, { backgroundColor: c.card, borderColor: on ? c.orange : c.border, opacity: on ? 1 : 0.55 }]}
                    >
                      <Ionicons name={icon} size={18} color={c.orange} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[s.itemTitle, { color: c.ink }]} numberOfLines={2}>
                          {title}
                        </Text>
                        {detail ? (
                          <Text style={[s.itemDetail, { color: c.sub }]} numberOfLines={2}>
                            {detail}
                          </Text>
                        ) : null}
                        {unmatched ? (
                          <Text style={[s.itemDetail, { color: c.muted }]} numberOfLines={2}>
                            {t('Not in StayOdds yet, so no score. It still goes in your trip.')}
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? c.orange : c.muted} />
                    </Pressable>
                  );
                })}
                {trips.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {[...offer, { id: NEW_TRIP, name: t('New trip') }].map((x) => {
                      const on = x.id === into;
                      return (
                        <Pressable
                          key={x.id}
                          onPress={() => { lightImpact(); setTapped(x.id); }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          style={{ maxWidth: '100%', minHeight: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: on ? c.orange : c.border, backgroundColor: on ? c.orange : c.card }}
                        >
                          {x.id === NEW_TRIP ? <Ionicons name="add" size={18} color={on ? '#FFFFFF' : c.orange} /> : null}
                          <Text style={{ flexShrink: 1, color: on ? '#FFFFFF' : c.ink, fontSize: 15.5, lineHeight: 20, fontWeight: '700' }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{twins.has(x.name) && 'start' in x && x.start ? `${x.name} · ${shortDate(x.start)}` : x.name}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}
            {showScan ? (
              <Pressable
                onPress={fromCamera}
                disabled={Boolean(busy)}
                accessibilityRole="button"
                accessibilityLabel={t('Scan a printed confirmation')}
                accessibilityHint={t('Opens the camera and reads the booking from the paper')}
                style={({ pressed }) => [
                  s.scan,
                  { backgroundColor: isDark ? dkTone('#3A1E12') : '#FFF1EA', borderColor: isDark ? dkTone('#6A3420') : '#F6C9B3', opacity: busy && busy !== 'scan' ? 0.5 : pressed ? 0.85 : 1 },
                ]}
              >
                <View style={[s.scanIcon, { backgroundColor: c.orange }]}>
                  {busy === 'scan' ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="scan" size={22} color="#FFFFFF" />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.scanTitle, { color: c.ink }]} numberOfLines={2}>
                    {t('Scan a printed confirmation')}
                  </Text>
                  <Text style={[s.scanSub, { color: c.sub }]} numberOfLines={2}>
                    {t('Point your camera at the paper. It is read on your phone.')}
                  </Text>
                </View>
                <Ionicons name="camera-outline" size={22} color={c.orange} />
              </Pressable>
            ) : null}
            <TripMailCard onOpen={(m) => readText(m.text, t('Forwarded email'), m.k)} />
            <View style={s.sources}>
              <SourceButton id="paste" icon="clipboard-outline" label={t('Paste copied email')} onPress={pasteClipboard} />
              {showScreenshot ? <SourceButton id="screenshot" icon="image-outline" label={t('Read a screenshot')} onPress={fromScreenshot} /> : null}
              {showCalendar ? <SourceButton id="calendar" icon="calendar-outline" label={t('Find in my calendar')} onPress={fromCalendar} /> : null}
            </View>
            {onAddFlight ? (
              <Pressable accessibilityRole="button" onPress={onAddFlight} style={[s.source, { flex: undefined, flexDirection: 'row', minHeight: 52, backgroundColor: c.card, borderColor: c.border }]}>
                <Ionicons name="airplane" size={20} color={c.orange} />
                <Text style={[s.sourceText, { color: c.ink }]}>{t('Add a flight')}</Text>
              </Pressable>
            ) : null}

            <Text style={[s.help, { color: c.muted }]}>
              {tripMailOn()
                ? t('You can also share a booking PDF to StayOdds from your mail app. Bookings are read on your phone.')
                : t('Tip: in Mail or Gmail you can also tap Share on a booking email or PDF and pick StayOdds. Everything is read on your phone; nothing is uploaded.')}
            </Text>

            <TextInput
              value={text}
              onLayout={(e) => { boxY.current = e.nativeEvent.layout.y; }}
              onChangeText={setText}
              onEndEditing={() => text.trim() && readText(text, t('Pasted text'))}
              placeholder={t('…or paste the booking confirmation here')}
              placeholderTextColor={c.muted}
              multiline
              style={[s.input, { backgroundColor: c.card, borderColor: c.border, color: c.ink }]}
            />
            {text.trim() ? (
              <Pressable accessibilityRole="button" onPress={() => readText(text, t('Pasted text'))} style={[s.readBtn, { borderColor: c.orange }]}>
                <Text style={{ color: c.orange, fontWeight: '800', fontSize: 13 }}>{t('Read this text')}</Text>
              </Pressable>
            ) : null}

            {note ? <Text style={[s.note, { color: c.sub }]}>{note}</Text> : null}
          </ScrollView>

          <Pressable
            onPress={apply}
            disabled={!chosen.length}
            style={[s.apply, { backgroundColor: c.orange, opacity: chosen.length ? 1 : 0.4 }]}
            accessibilityRole="button"
          >
            <Text style={s.applyText}>
              {chosen.length ? t('Add {n} to trip', { n: chosen.length }) : t('Add to trip')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 18,
    paddingBottom: 30,
    gap: 12,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  title: { fontSize: 20, fontWeight: '800', marginTop: 2 },
  sources: { flexDirection: 'row', gap: 8 },
  scan: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  scanIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  scanTitle: { fontSize: 16, fontWeight: '800' },
  scanSub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  source: { flex: 1, borderWidth: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 6, minHeight: 74, justifyContent: 'center' },
  sourceText: { fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  help: { fontSize: 12, lineHeight: 17 },
  input: { borderWidth: 1, borderRadius: 14, padding: 12, minHeight: 90, maxHeight: 180, fontSize: 13, textAlignVertical: 'top' },
  readBtn: { alignSelf: 'flex-start', borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  note: { fontSize: 13, lineHeight: 18 },
  found: { fontSize: 14, fontWeight: '800' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 14, padding: 12 },
  itemTitle: { fontSize: 14, fontWeight: '800' },
  itemDetail: { fontSize: 12, marginTop: 2 },
  apply: { borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  applyText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
});
