import { aiReadBookingFlights, aiReadBookingStays, aiStatus } from '../lib/onDeviceAI';
import { Ionicons } from '../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { Modal } from './SheetModal';
import { FoundTrip } from './FoundTrip';
import { importSheetUp, withRoutes } from '../lib/foundBooking';
import { airportByCode } from '../lib/airports';
import { useClearOfColumn } from '../lib/clearOfColumn';
import { Text, TextInput } from '../lib/TText';
import {
  dedupe,
  parseBooking,
  rideLinkOnly,
  parseCalendarEvents,
  type ImportedItem,
  isCancelled,
} from '../lib/bookingImport';
import { canReadCalendar, canReadScreenshots, canScanConfirmation, pickScreenshotText, readCalendar, scanConfirmation } from '../lib/bookingImportNative';
import { lightImpact } from '../lib/haptics';
import { rememberStayBookings } from '../lib/stayBookings';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { NEW_TRIP, sameWay, tripForBooking, tripsToOffer, type ImportTrip } from '../lib/importTrip';
import { collectTripMail, dropWaitingMail, markMailShown, nextNewMail, tripMailOn } from '../lib/tripMail';
import { TripMailCard } from './TripMailCard';
import { dkTone } from '../lib/appearance';
import { closeUnlessTyping } from '../lib/tapAway';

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
  /** it is on the screen */
  onShown?: () => void;
}

export function BookingImportModal({ visible, onClose, hotels, trips, openTripId, initialText, initialLabel, initialMail, fresh, onAddFlight, onApply, onShown }: BookingImportModalProps) {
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
  /** something was found, but the person wants the other ways in, or to look at the words */
  const [ways, setWays] = useState(false);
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
  // the first letter brings up "Read this text", which takes room from the list: bring the box back into view
  const typed = Boolean(text.trim());
  useEffect(() => {
    if (!typed || !keys) return;
    const id = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, boxY.current - 8), animated: true }), 80);
    return () => clearTimeout(id);
  }, [typed, keys]);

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

  const reading = useRef(0);
  const setFound = (found: ImportedItem[], emptyNote: string, raw?: string, source?: string) => {
    const mine = (reading.current += 1);
    const show = (list: ImportedItem[]) => {
      if (reading.current !== mine) return;
      setItems(list);
      setPicked(Object.fromEntries(list.map((_, i) => [i, true])));
      setNote(list.length ? null : emptyNote);
      if (list.length) setWays(false);
    };
    // a cancelled booking has nothing to add, and the phone's own AI must not find it again
    if (raw !== undefined ? isCancelled(raw) : false) emptyNote = t('This booking was cancelled, so there is nothing to add.');
    const all = dedupe(found);
    show(all);
    void (async () => {
      let list = all;
      // the airports a booking does not name, from the free list by flight number, before anybody is asked anything
      if (list.some((x) => x.kind === 'transport' && x.mode === 'flight' && !(x.fromCode && x.toCode))) show((list = await withRoutes(list)));
      // still nothing sure: the phone's own AI reads it in context; whatever it says must be written in the email
      const vague = !list.length || list.some((x) => x.kind === 'transport' && x.mode === 'flight' && !(x.fromCode && x.toCode));
      if (!raw || !vague || isCancelled(raw)) return;
      try {
        if (!(await aiStatus()).available) return;
        const flights = await aiReadBookingFlights(raw, source || t('Shared booking'));
        const stays = list.length ? [] : await aiReadBookingStays(raw, hotels, source || t('Shared booking'));
        const better = flights.filter((f) => f.fromCode && f.toCode);
        const kept = list.filter((x) => !(x.kind === 'transport' && !(x.fromCode && x.toCode) && better.some((f) => f.code === x.code)));
        if (better.length || stays.length) show(dedupe([...better, ...kept, ...stays]));
      } catch {}
    })();
  };

  useEffect(() => {
    if (!visible) return;
    mail.current = initialMail ?? null;
    setTapped(fresh ? NEW_TRIP : null);
    setWays(false);
    if (initialText) {
      setText(initialText.slice(0, 20000));
      lastRead.current = initialText.slice(0, 20000);
      setFound(parseBooking(initialText, hotels, initialLabel || t('Shared booking')), rideLinkOnly(initialText) ? t('That link only shows the ride live. Share a screenshot or the receipt and StayOdds reads the time and places.') : initialMail ? t('We got your email, but found no flight or hotel in it.') : t('No flights, transfers or hotel dates found in what was shared.'), initialText, initialLabel || t('Shared booking'));
    } else {
      setItems([]);
      setPicked({});
      setNote(null);
      setText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialText]);

  const lastRead = useRef('');
  const readText = (raw: string, source: string, from: string | null = null) => {
    lastRead.current = raw.slice(0, 20000);
    mail.current = from;
    setText(raw.slice(0, 20000));
    setFound(parseBooking(raw, hotels, source), rideLinkOnly(raw) ? t('That link only shows the ride live. Share a screenshot or the receipt and StayOdds reads the time and places.') : t('Nothing recognisable yet. Paste the whole confirmation email, including dates and times.'), raw, source);
  };

  // an email that arrives while this is open (the address was just copied) is read here, with nothing to tap
  const waits = visible && !items.length && !text.trim() && tripMailOn();
  const readNow = useRef(readText);
  useEffect(() => { readNow.current = readText; });
  useEffect(() => {
    if (!waits) return;
    let live = true;
    const look = async () => {
      await collectTripMail().catch(() => null);
      const m = live ? await nextNewMail() : null;
      if (!live || !m) return;
      await markMailShown(m.k);
      readNow.current(m.text, t('Forwarded email'), m.k);
    };
    const first = setTimeout(() => void look(), 1500);
    const id = setInterval(() => void look(), 10000);
    return () => { live = false; clearTimeout(first); clearInterval(id); };
  }, [waits]);
  useEffect(() => (visible ? importSheetUp() : undefined), [visible]);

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
  const into = useMemo(() => {
    if (tapped) return tapped;
    const list = chosen.length ? chosen : items;
    // a trip on the same days somewhere else in the world is not the one
    const fits = trips.filter((x) => sameWay(list, x, airportByCode));
    return tripForBooking(list, fits, fits.some((x) => x.id === openTripId) ? openTripId : null, !initialText);
  }, [tapped, chosen, items, trips, openTripId, initialText]);
  const offer = useMemo(() => tripsToOffer(items, trips, into), [items, trips, into]);
  const intoName = trips.find((x) => x.id === into)?.name ?? '';

  const found = items.length > 0 && !ways;
  const apply = (to?: string) => {
    if (!chosen.length) return;
    lightImpact();
    // confirmation number, room, guests, price, booking site, hotel phone and address, for the Wallet pass
    void rememberStayBookings(chosen);
    if (mail.current) void dropWaitingMail(mail.current);
    onApply(chosen, to ?? into);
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
    <Modal visible={visible} reachesClock dims statusBarTranslucent onRequestClose={onClose} onShow={onShown}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.bg, borderColor: c.border }, beside, keys ? { marginBottom: keys, maxHeight: winH - keys - 40, paddingBottom: 14 } : null]}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={[s.title, { color: c.ink }]} numberOfLines={2} accessibilityRole="header">
                {found ? (into === NEW_TRIP ? t('We found a trip') : t('We found a booking')) : intoName && !items.length ? t('Add to {name}', { name: intoName }) : t('Add your bookings')}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={26} color={c.ink} />
            </Pressable>
          </View>

          {found ? (
            <FoundTrip
              items={items}
              picked={picked}
              onPick={(i) => setPicked((p) => ({ ...p, [i]: !p[i] }))}
              hotels={hotels}
              trips={offer}
              into={into}
              intoName={intoName}
              onInto={setTapped}
              onAdd={apply}
              onWrong={() => setWays(true)}
            />
          ) : (
          <>
          <ScrollView keyboardDismissMode="on-drag" ref={scroll} contentContainerStyle={{ gap: 12, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {note ? (
              <View style={[s.noteBox, { backgroundColor: isDark ? '#51301F' : '#FFDCC9' }]}>
                <Ionicons name="information-circle" size={24} color={isDark ? '#FF8B5E' : '#C2410C'} />
                <Text style={[s.note, { color: c.ink }]}>{note}</Text>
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
              onEndEditing={() => text.trim() && text !== lastRead.current && readText(text, t('Pasted text'))}
              placeholder={t('…or paste the booking confirmation here')}
              placeholderTextColor={c.muted}
              multiline
              style={[s.input, { backgroundColor: c.card, borderColor: c.border, color: c.ink }]}
            />
          </ScrollView>

          {/* outside the list, so the keyboard can never cover it */}
          {text.trim() ? (
            <Pressable accessibilityRole="button" onPress={() => readText(text, t('Pasted text'))} style={[s.readBtn, { backgroundColor: isDark ? '#FF8B5E' : '#C2410C' }]}>
              <Text style={{ color: isDark ? '#15110F' : '#FFFFFF', fontWeight: '800', fontSize: 16 }}>{t('Read this text')}</Text>
            </Pressable>
          ) : null}

          {items.length ? (
          <Pressable
            onPress={() => setWays(false)}
            style={[s.apply, { backgroundColor: '#C2410C' }]}
            accessibilityRole="button"
          >
            <Text style={s.applyText}>{t('Back to what we found')}</Text>
          </Pressable>
          ) : null}
          </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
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
  title: { fontSize: 25, lineHeight: 30, fontWeight: '800' },
  sources: { flexDirection: 'row', gap: 8 },
  scan: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  scanIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  scanTitle: { fontSize: 16, fontWeight: '800' },
  scanSub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  source: { flex: 1, borderWidth: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 6, minHeight: 74, justifyContent: 'center' },
  sourceText: { fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  help: { fontSize: 12, lineHeight: 17 },
  input: { borderWidth: 1, borderRadius: 14, padding: 12, minHeight: 90, maxHeight: 180, fontSize: 13, textAlignVertical: 'top' },
  readBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: 999, minHeight: 48, paddingHorizontal: 18 },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 14 },
  note: { flexGrow: 1, flexShrink: 1, flexBasis: 0, fontSize: 16, lineHeight: 21, fontWeight: '700' },
  apply: { borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  applyText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
});
