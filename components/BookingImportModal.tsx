import { aiReadBookingFlights, aiReadBookingStays, aiStatus } from '../lib/onDeviceAI';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { Modal } from './SheetModal';
import { FoundTrip, foundTitle, isFoundStep, type FoundStep } from './FoundTrip';
import { BigAnswer, QuietLink, StepBody, StepButton, StepHead, useStepColors } from './Steps';
import { ForwardBody, ForwardButtons, MailAnswers, useTripMail } from './TripMailSteps';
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
import type { Hotel } from '../lib/types';
import { NEW_TRIP, sameWay, tripForBooking, tripsToOffer, type ImportTrip } from '../lib/importTrip';
import { collectTripMail, dropWaitingMail, markMailShown, nextNewMail, tripMailOn } from '../lib/tripMail';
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

/** where it is, then how to get it, then what was found; the last four are FoundTrip's */
type Step = 'where' | 'email' | 'forward' | 'mails' | 'drop' | 'other' | 'text' | 'reading' | 'none' | FoundStep;

export function BookingImportModal({ visible, onClose, hotels, trips, openTripId, initialText, initialLabel, initialMail, fresh, onAddFlight, onApply, onShown }: BookingImportModalProps) {
  const c = useStepColors();
  const [text, setText] = useState('');
  const [items, setItems] = useState<ImportedItem[]>([]);
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const mail = useRef<string | null>(null);
  /** the steps so far, the one on the screen last: back takes one off */
  const [trail, setTrail] = useState<Step[]>(['where']);
  const step = trail[trail.length - 1];
  /** opened from New trip. Kept here, so nothing on the window changes while it slides away */
  const [asNew, setAsNew] = useState(false);
  /** the trip it is going into: a second tap must not add it twice */
  const [sent, setSent] = useState<string | null>(null);
  const sending = useRef(false);
  const unsend = useRef<ReturnType<typeof setTimeout> | null>(null);

  // the sheet sits on top of the keyboard (an open Fold hid the box being typed in)
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const beside = useClearOfColumn(18);
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    // Android's keyboard height leaves out the bar under it
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKeys(e.endCoordinates.height + (Platform.OS === 'android' ? insets.bottom : 0)));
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

  const reading = useRef(0);
  const go = (s: Step) => { Keyboard.dismiss(); setNote(null); setTrail((x) => [...x, s]); };
  const canBack = trail.length > 1 || step === 'reading';
  const back = () => {
    Keyboard.dismiss();
    setNote(null);
    // not waiting for it any longer: an answer that still comes is not shown
    if (step === 'reading') { reading.current += 1; setTrail(['where']); return; }
    setTrail((x) => (x.length > 1 ? x.slice(0, -1) : x));
  };

  const setFound = (found: ImportedItem[], emptyNote: string, raw?: string, source?: string) => {
    const mine = (reading.current += 1);
    const show = (list: ImportedItem[], sameOnes?: boolean) => {
      if (reading.current !== mine) return;
      setItems(list);
      if (!sameOnes) setPicked(Object.fromEntries(list.map((_, i) => [i, true])));
    };
    /** the reading is over: what was found, or that nothing was */
    const land = (list: ImportedItem[]) => {
      if (reading.current !== mine) return;
      show(list);
      setNote(list.length ? null : emptyNote);
      setTrail([list.length ? 'right' : 'none']);
    };
    // a cancelled booking has nothing to add, and the phone's own AI must not find it again
    const cancelled = raw !== undefined && isCancelled(raw);
    if (cancelled) emptyNote = t('This booking was cancelled, so there is nothing to add.');
    const all = dedupe(found);
    if (all.length || !raw || cancelled) land(all);
    else { show(all); setNote(null); setTrail(['reading']); }
    void (async () => {
      let list = all;
      // the airports a booking does not name, from the free list by flight number, before anybody is asked anything
      if (list.some((x) => x.kind === 'transport' && x.mode === 'flight' && !(x.fromCode && x.toCode))) show((list = await withRoutes(list)), true);
      // still nothing sure: the phone's own AI reads it in context; whatever it says must be written in the email
      const vague = !list.length || list.some((x) => x.kind === 'transport' && x.mode === 'flight' && !(x.fromCode && x.toCode));
      if (!raw || !vague || cancelled) return;
      let more: ImportedItem[] = [];
      try {
        if ((await aiStatus()).available) {
          const flights = await aiReadBookingFlights(raw, source || t('Shared booking'));
          const stays = list.length ? [] : await aiReadBookingStays(raw, hotels, source || t('Shared booking'));
          const better = flights.filter((f) => f.fromCode && f.toCode);
          const kept = list.filter((x) => !(x.kind === 'transport' && !(x.fromCode && x.toCode) && better.some((f) => f.code === x.code)));
          if (better.length || stays.length) more = dedupe([...better, ...kept, ...stays]);
        }
      } catch {}
      if (!all.length) land(more);
      else if (more.length) show(more);
    })();
  };

  useEffect(() => {
    // closed: whatever is still being read is no longer wanted
    if (!visible) { reading.current += 1; return; }
    mail.current = initialMail ?? null;
    sending.current = false;
    setSent(null);
    setAsNew(Boolean(fresh));
    if (initialText) {
      setText(initialText.slice(0, 20000));
      setFound(parseBooking(initialText, hotels, initialLabel || t('Shared booking')), rideLinkOnly(initialText) ? t('That link only shows the ride live. Share a screenshot or the receipt and StayOdds reads the time and places.') : initialMail ? t('We got your email, but found no flight or hotel in it.') : t('No flights, transfers or hotel dates found in what was shared.'), initialText, initialLabel || t('Shared booking'));
    } else {
      reading.current += 1;
      setItems([]);
      setPicked({});
      setNote(null);
      setText('');
      setTrail(['where']);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialText]);

  const readText = (raw: string, source: string, from: string | null = null) => {
    Keyboard.dismiss();
    mail.current = from;
    setText(raw.slice(0, 20000));
    setFound(parseBooking(raw, hotels, source), rideLinkOnly(raw) ? t('That link only shows the ride live. Share a screenshot or the receipt and StayOdds reads the time and places.') : t('Nothing recognisable yet. Paste the whole confirmation email, including dates and times.'), raw, source);
  };

  // an email that arrives while this is open (the address was just copied) is read here, with nothing to tap
  const waits = visible && tripMailOn() && (step === 'forward' || (!items.length && !text.trim()));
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
  const post = useTripMail(visible && !isFoundStep(step));

  const pasteClipboard = async () => {
    setNote(null);
    try {
      const raw = await Clipboard.getStringAsync();
      if (!raw?.trim()) {
        // something is copied, but iOS said no to the paste: that is not an empty clipboard (31 Dec 2026)
        const refused = await Clipboard.hasStringAsync().catch(() => false);
        // the box to paste it into by hand is a step of its own
        if (refused) { setText(''); go('text'); }
        setNote(refused ? t('Pasting was not allowed. Touch and hold the box above, then tap Paste.') : t('Your clipboard is empty. In Mail, select the whole booking email, tap Copy, then come back.'));
        return;
      }
      readText(raw, t('Copied email'));
    } catch {
      setNote(t('Could not read the clipboard.'));
    }
  };

  const fromScreenshot = async () => {
    setNote(null);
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
    setNote(null);
    setBusy('scan');
    const r = await scanConfirmation();
    setBusy(null);
    if (r.status === 'ok') {
      readText(r.text, t('Printed confirmation'));
      return;
    }
    if (r.status === 'denied') setNote(t('StayOdds needs the camera to read your confirmation. Turn it on in Settings, then try again.'));
    else if (r.status === 'unavailable') setNote(t('The camera is not available right now. Take a photo of the paper, then tap In a screenshot.'));
  };

  const fromCalendar = async () => {
    setNote(null);
    setBusy('calendar');
    const events = await readCalendar(400);
    setBusy(null);
    if (events === null) {
      setNote(t('StayOdds needs calendar access to find bookings. Allow it, then tap In my calendar again (or turn it on in Settings).'));
      return;
    }
    setText('');
    mail.current = null;
    setFound(parseCalendarEvents(events, hotels), t('No flights or hotel stays found in your calendar for the coming year.'));
  };

  const chosen = useMemo(() => items.filter((_, i) => picked[i]), [items, picked]);
  const into = useMemo(() => {
    if (asNew) return NEW_TRIP;
    const list = chosen.length ? chosen : items;
    // a trip on the same days somewhere else in the world is not the one
    const fits = trips.filter((x) => sameWay(list, x, airportByCode));
    return tripForBooking(list, fits, fits.some((x) => x.id === openTripId) ? openTripId : null, !initialText);
  }, [asNew, chosen, items, trips, openTripId, initialText]);
  const offer = useMemo(() => tripsToOffer(items, trips, into), [items, trips, into]);
  const intoName = trips.find((x) => x.id === into)?.name ?? '';

  const apply = (to: string) => {
    if (!chosen.length || sending.current) return;
    sending.current = true;
    setSent(to);
    // it did not go in and the window is still here: let them try again
    if (unsend.current) clearTimeout(unsend.current);
    unsend.current = setTimeout(() => { sending.current = false; setSent(null); }, 6000);
    lightImpact();
    // confirmation number, room, guests, price, booking site, hotel phone and address, for the Wallet pass
    void rememberStayBookings(chosen);
    if (mail.current) void dropWaitingMail(mail.current);
    onApply(chosen, to);
  };
  useEffect(() => () => { if (unsend.current) clearTimeout(unsend.current); }, []);

  const typed = Boolean(text.trim());
  /** the words of a booking that was read wrong, not an empty box */
  const mending = step === 'text' && trail.length > 1 && trail[trail.length - 2] !== 'other' && trail[trail.length - 2] !== 'email';
  const title = isFoundStep(step) ? foundTitle(step)
    : step === 'where' ? t('Where is your booking?')
    : step === 'email' ? t('How shall we get it?')
    : step === 'forward' ? t('Forward it to us')
    : step === 'mails' ? t('Which email?')
    : step === 'drop' ? t('Which one shall we remove?')
    : step === 'other' ? t('Other ways to add it')
    : step === 'text' ? (mending ? t('This is what we read') : t('Paste or type it'))
    : step === 'reading' ? t('Reading your booking')
    : t('No booking found');
  const sub = step === 'right' ? (into === NEW_TRIP ? t('We found a trip') : t('We found a booking'))
    : step === 'where' && !items.length && intoName ? t('Add to {name}', { name: intoName })
    : null;
  const newest = post.mails[post.mails.length - 1];
  const said = note ? <Text style={[s.note, { color: c.ink }]} maxFontSizeMultiplier={1.3} accessibilityLiveRegion="polite">{note}</Text> : null;

  return (
    <Modal visible={visible} reachesClock dims statusBarTranslucent onRequestClose={canBack ? back : onClose} onShow={onShown}>
      <View style={s.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.sheet, { backgroundColor: c.card, borderColor: c.line }, beside, keys ? { marginBottom: keys, maxHeight: winH - keys - 40, paddingBottom: 14 } : null]}>
          <StepHead title={title} sub={sub} icon="mail" onBack={canBack ? back : null} onClose={onClose} />
          {isFoundStep(step) ? (
            <FoundTrip
              step={step}
              onStep={go}
              items={items}
              picked={picked}
              onPick={(i) => setPicked((p) => ({ ...p, [i]: !p[i] }))}
              hotels={hotels}
              trips={offer}
              into={into}
              fresh={asNew}
              sent={sent}
              onAdd={apply}
              onWrong={() => go(typed ? 'text' : 'where')}
            />
          ) : (
            <>
              <StepBody step={step}>
                {step === 'where' ? (
                  <>
                    {/* under the question, where the answer that did not work was */}
                    {said}
                    {newest ? <BigAnswer label={t('Emails you forwarded')} sub={newest.subject || null} icon="mail-unread-outline" disabled={Boolean(busy)} onPress={() => go('mails')} /> : null}
                    <BigAnswer label={t('In an email')} icon="mail-outline" disabled={Boolean(busy)} onPress={() => go('email')} />
                    {showScreenshot ? <BigAnswer label={t('In a screenshot')} icon="image-outline" busy={busy === 'screenshot'} disabled={Boolean(busy) && busy !== 'screenshot'} onPress={() => void fromScreenshot()} /> : null}
                    {showScan ? <BigAnswer label={t('On paper')} sub={t('Scan a printed confirmation')} icon="scan-outline" busy={busy === 'scan'} disabled={Boolean(busy) && busy !== 'scan'} onPress={() => void fromCamera()} /> : null}
                    {showCalendar ? <BigAnswer label={t('In my calendar')} icon="calendar-outline" busy={busy === 'calendar'} disabled={Boolean(busy) && busy !== 'calendar'} onPress={() => void fromCalendar()} /> : null}
                  </>
                ) : step === 'email' ? (
                  <>
                    {said}
                    <BigAnswer label={t('Paste copied email')} icon="clipboard-outline" onPress={() => void pasteClipboard()} />
                    {tripMailOn() ? <BigAnswer label={t('Forward it to us')} icon="arrow-redo-outline" onPress={() => go('forward')} /> : null}
                    <Text style={[s.help, { color: c.sub }]} maxFontSizeMultiplier={1.3}>
                      {t('You can also share a booking PDF to StayOdds from your mail app. Bookings are read on your phone.')}
                    </Text>
                  </>
                ) : step === 'forward' ? (
                  <ForwardBody mail={post} />
                ) : step === 'mails' ? (
                  <MailAnswers mails={post.mails} removing={false} onPick={(m) => readText(m.text, t('Forwarded email'), m.k)} />
                ) : step === 'drop' ? (
                  <MailAnswers mails={post.mails} removing onPick={(m) => void post.remove(m.k).then((left) => { if (!left.length) setTrail(items.length ? ['right', 'where'] : ['where']); })} />
                ) : step === 'other' ? (
                  <>
                    <BigAnswer label={t('Paste or type it')} icon="create-outline" onPress={() => go('text')} />
                    {onAddFlight ? <BigAnswer label={t('Add a flight')} icon="airplane-outline" onPress={onAddFlight} /> : null}
                  </>
                ) : step === 'text' ? (
                  <>
                    <TextInput
                      value={text}
                      onChangeText={setText}
                      placeholder={t('Paste the booking confirmation here')}
                      placeholderTextColor={c.sub}
                      multiline
                      style={[s.input, { backgroundColor: c.tile, borderColor: c.line, color: c.ink }]}
                    />
                    {said}
                  </>
                ) : step === 'reading' ? (
                  <ActivityIndicator size="large" color={c.tap} style={{ marginVertical: 36 }} />
                ) : said}
              </StepBody>

              {/* outside the scrolling part, so the keyboard can never cover it */}
              {step === 'text' ? <StepButton label={t('Read this text')} off={!typed} onPress={() => readText(text, t('Pasted text'), mending ? mail.current : null)} /> : null}
              {step === 'text' && mending && !keys ? <QuietLink label={t('Try another way')} onPress={() => go('where')} /> : null}
              {step === 'none' ? <StepButton label={t('Try another way')} onPress={() => go('where')} /> : null}
              {step === 'none' && typed ? <QuietLink label={t('See what we read')} onPress={() => go('text')} /> : null}
              {step === 'where' && !busy ? <QuietLink label={t('Other ways')} onPress={() => go('other')} /> : null}
              {step === 'mails' ? <QuietLink bad label={t('Remove an email')} onPress={() => go('drop')} /> : null}
              {step === 'forward' ? <ForwardButtons mail={post} onMails={() => go('mails')} /> : null}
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
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  help: { fontSize: 15, lineHeight: 20, fontWeight: '600', marginTop: 6 },
  input: { borderWidth: 1, borderRadius: 18, padding: 14, minHeight: 130, maxHeight: 240, fontSize: 16, lineHeight: 22, textAlignVertical: 'top' },
  note: { fontSize: 16, lineHeight: 21, fontWeight: '700' },
});
