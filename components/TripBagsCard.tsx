import { router } from 'expo-router';
import { Ionicons } from '../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Modal } from './SheetModal';
import { PressableBounce } from './Motion';
import { SafeAreaView } from 'react-native-safe-area-context';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { lightImpact, selectionTick } from '../lib/haptics';
import { useHomeTimeZone } from '../lib/homeTime';
import { t } from '../lib/i18n';
import { askTripAlertsOnce } from '../lib/localNotifications';
import { useThemeColors } from '../lib/theme';
import {
  BAG_TRACKERS,
  BAG_TYPES,
  cleanShareLink,
  finderName,
  hasLanded,
  isLandingDay,
  linkDaysLeft,
  loadTripFlights,
  newBagId,
  bagJourney,
  nextBagFlight,
  openFinder,
  removeTripBag,
  saveTripBag,
  shareWithAirline,
  syncBagReminder,
  useTripBags,
  type BagFlight,
  type BagTracker,
  type BagType,
  type TripBag,
} from '../lib/tripBags';
import { Text, TextInput } from '../lib/TText';
import { TripFlightCard } from './trips/TripFlightCard';
import { useSheetTop } from '../lib/useSheetTop';
import { tripCardColors, type TripCardColors } from './trips/tripCardColors';

const ORANGE = '#E8501A';

const hhmm = (d?: Date) => (d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '');

function bagIcon(b: Pick<TripBag, 'type'>): keyof typeof Ionicons.glyphMap {
  return b.type === 'cabin' ? 'bag-handle' : 'briefcase';
}

function trackerWords(tr: BagTracker): string {
  return tr === 'airtag' ? 'AirTag' : tr === 'google' ? t('Google tracker') : tr === 'tile' ? 'Tile' : t('No tracker');
}

/** A tracker that this phone's finder can't show: say where it does show, plainly. */
function trackerNote(tr: BagTracker): string | null {
  if (tr === 'airtag' && Platform.OS === 'android') return t('AirTags show in Find My on an iPhone, iPad or Mac.');
  if (tr === 'google' && Platform.OS === 'ios') return t('Google trackers show in Find Hub on Android.');
  if (tr === 'tile') return t('Tile tags show in the Tile app.');
  return null;
}

/**
 * YOUR BAGS on a trip: each bag with its tracker, a button into Find My (Find Hub on Android), and its share link
 * sent to the airline with the flight number and route. StayOdds can't see the tags (no app can); it opens the app
 * that can, and reminds you 20 minutes after landing to check your bags made it. Everything stays on the phone.
 */
export function TripBagsCard({
  tripId,
  flights,
  c: cProp,
  compact,
  flightsShownAbove,
}: {
  /** the trip area already shows these flights as cards: one short line here instead, never the same thing twice */
  flightsShownAbove?: boolean;
  tripId: string;
  /** the trip's flights (the planner's nextUpFlights fit); left out, they're read from the saved trip plan */
  flights?: BagFlight[];
  c?: TripCardColors;
  compact?: boolean;
}) {
  const { isDark } = useThemeColors();
  const c = cProp ?? tripCardColors(isDark);
  const homeZone = useHomeTimeZone();
  const { bags, loaded } = useTripBags(tripId);
  const [stored, setStored] = useState<BagFlight[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState<TripBag | 'new' | null>(null);

  useEffect(() => {
    if (flights) return;
    let live = true;
    void loadTripFlights(tripId).then((f) => live && setStored(f));
    return () => {
      live = false;
    };
  }, [tripId, flights]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const allFlights = flights ?? stored;
  const flight = useMemo(() => nextBagFlight(allFlights, homeZone, now), [allFlights, homeZone, now]);
  const journey = useMemo(() => bagJourney(allFlights, homeZone, now), [allFlights, homeZone, now]);
  const landingDay = isLandingDay(flight, now);
  const landed = hasLanded(flight, now);
  const finder = finderName();

  // the reminder 20 minutes after landing follows the bags and the flight
  const reminderKey = `${bags.length}|${bags.map((b) => b.name).join(',')}|${flight?.label ?? ''}|${flight?.arrive?.getTime() ?? ''}`;
  useEffect(() => {
    if (!loaded) return;
    void syncBagReminder(tripId, bags, flight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, tripId, reminderKey]);

  const links = bags.filter((b) => b.shareLink);
  const tracked = bags.some((b) => b.tracker !== 'none');

  const onShare = () => {
    lightImpact();
    if (!links.length) {
      Alert.alert(
        t('Add a share link first'),
        Platform.OS === 'android'
          ? t('In Find Hub, open your tracker and share its location if it offers a link. Copy the link, then tap the bag here and paste it in.')
          : t("Find My only makes this link once the bag is away from you, for example when it doesn't come off the carousel. Then in Find My, open Items, tap the bag, open its menu and choose Share Item Location. Copy the link, tap the bag here and paste it in. The link lasts 7 days, or until the bag is back with you.")
      );
      return;
    }
    void shareWithAirline(links, flight);
  };

  const airline = flight ? AIRLINE_LOGO_ASSETS[airlineCode(flight.leg.carrier)] : undefined;
  const pad = compact ? 14 : 16;

  return (
    <View style={{ backgroundColor: c.rowBg, borderRadius: 22, borderWidth: 1, borderColor: c.line, padding: pad, marginTop: 12 }}>
      {/* header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="briefcase" size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.deep, fontSize: 11, fontWeight: '900', letterSpacing: 1.4 }} numberOfLines={1}>
            {t('Your bags').toUpperCase()}
          </Text>
          <Text style={{ color: c.ink, fontSize: compact ? 19 : 21, fontWeight: '900', letterSpacing: -0.3, marginTop: 1 }} numberOfLines={2}>
            {bags.length === 0 ? t('Keep track of your bags') : bags.length === 1 ? t('1 bag') : t('{n} bags', { n: bags.length })}
          </Text>
        </View>
        <PressableBounce scaleTo={0.94}
          onPress={() => {
            lightImpact();
            setEditing('new');
          }}
          accessibilityRole="button"
          accessibilityLabel={t('Add a bag')}
          hitSlop={6}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: c.btnBg, borderWidth: 1, borderColor: c.btnBorder }}
        >
          <Ionicons name="add" size={17} color={c.deep} />
          <Text style={{ color: c.deep, fontSize: 14, fontWeight: '800' }}>{t('Add')}</Text>
        </PressableBounce>
      </View>

      {/* the flights the bags are on: the whole journey, connections included, each as its own flight card (Oliver
          19 Dec in Warsaw: LO 1285 to Heathrow was missing); tap one for its details */}
      {journey.length && bags.length && flightsShownAbove ? (
        <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="airplane" size={15} color={c.sub} />
          <Text style={{ flex: 1, color: c.sub, fontSize: 14, fontWeight: '700' }} numberOfLines={2}>
            {t('On {flights} to {to}', { flights: journey.map((f) => f.leg.carrier?.trim()).filter(Boolean).join(' + '), to: journey[journey.length - 1].toCode || '' })}
          </Text>
          {flight && !landed && flight.arrive ? <Ionicons name="notifications" size={16} color={c.deep} accessibilityLabel={t('Bag reminder set')} /> : null}
        </View>
      ) : null}
      {journey.length && bags.length && !flightsShownAbove
        ? journey.map((f, i) => (
            <TripFlightCard
              key={`${f.leg.carrier || ''}|${f.leg.date || ''}|${f.fromCode}`}
              leg={{ ...f.leg, fromCode: f.fromCode, toCode: f.toCode }}
              c={c}
              homeZone={homeZone}
              now={now}
              style={{ marginTop: i ? 8 : 14 }}
              right={flight && f.label === flight.label && !landed && f.arrive ? <Ionicons name="notifications" size={17} color={c.nextKicker} accessibilityLabel={t('Bag reminder set')} /> : undefined}
            />
          ))
        : null}

      {/* landing day */}
      {landingDay && bags.length ? (
        <PressableBounce scaleTo={0.97} wrapStyle={{ marginTop: 10 }}
          onPress={() => {
            lightImpact();
            void openFinder();
          }}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.warnBg, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11 }}
        >
          <Ionicons name="checkmark-circle" size={22} color={c.warnText} />
          <Text style={{ flex: 1, color: c.warnText, fontSize: 15, fontWeight: '800' }}>
            {t('Landed? Check your bags are with you in {app}', { app: finder })}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={c.warnText} />
        </PressableBounce>
      ) : null}

      {/* the bags */}
      {bags.length ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          {bags.map((b) => {
            const days = linkDaysLeft(b, now);
            const bits = [b.type === 'cabin' ? t('Cabin') : t('Checked'), trackerWords(b.tracker)];
            if (b.shareLink) bits.push(days === 0 ? t('link may have expired') : days ? (days === 1 ? t('link for 1 more day') : t('link for {n} more days', { n: days })) : t('link added'));
            return (
              <PressableBounce scaleTo={0.97}
                key={b.id}
                onPress={() => {
                  lightImpact();
                  setEditing(b);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${b.name}. ${bits.join(', ')}`}
                accessibilityHint={t('Edit this bag')}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 11,
                  borderRadius: 16,
                  backgroundColor: c.card,
                  borderWidth: 1,
                  borderColor: c.line,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.dark ? '#3B2314' : '#FFF1EA', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={bagIcon(b)} size={20} color={ORANGE} />
                  {b.tracker !== 'none' ? (
                    <View style={{ position: 'absolute', right: -3, bottom: -3, width: 17, height: 17, borderRadius: 9, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="locate" size={12} color={c.deep} />
                    </View>
                  ) : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>
                    {b.name}
                  </Text>
                  <Text style={{ color: days === 0 ? c.warnText : c.sub, fontSize: 13.5, fontWeight: '600', marginTop: 2 }} numberOfLines={1}>
                    {bits.join(' · ')}
                  </Text>
                </View>
                {b.shareLink ? <Ionicons name="link" size={17} color={c.deep} /> : null}
                <Ionicons name="chevron-forward" size={16} color={c.muted} />
              </PressableBounce>
            );
          })}
        </View>
      ) : (
        <Text style={{ color: c.sub, fontSize: 15, lineHeight: 21, fontWeight: '500', marginTop: 12 }}>
          {t('Add the bags you are taking. If one has an AirTag or a Google tracker, StayOdds opens {app} for you and can send its location to the airline.', { app: finder })}
        </Text>
      )}

      {/* actions */}
      {bags.length ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          <PressableBounce
            onPress={() => {
              lightImpact();
              void openFinder();
            }}
            accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: ORANGE, borderRadius: 14, paddingVertical: 13, opacity: pressed ? 0.85 : 1 })}
          >
            <Ionicons name="locate" size={18} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{t('Open {app}', { app: finder })}</Text>
          </PressableBounce>
          <PressableBounce
            onPress={onShare}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: c.btnBg,
              borderWidth: 1,
              borderColor: c.btnBorder,
              borderRadius: 14,
              paddingVertical: 13,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="share-outline" size={18} color={c.deep} />
            <Text style={{ color: c.deep, fontSize: 16, fontWeight: '800' }}>{t('Share location with the airline')}</Text>
          </PressableBounce>
        </View>
      ) : null}

      {/* the honest bit */}
      {bags.length || tracked ? (
        <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 17, fontWeight: '500', marginTop: 10 }}>
          {t("StayOdds can't see the tag itself. {app} shows where it is. Your bags stay on this phone.", { app: finder })}
        </Text>
      ) : null}

      <BagEditor
        visible={editing != null}
        bag={editing === 'new' ? null : editing}
        c={c}
        onClose={() => setEditing(null)}
        onSave={async (b) => {
          const first = bags.length === 0;
          await saveTripBag(tripId, b);
          setEditing(null);
          // the landing reminder needs notifications: ask once, the first time a bag is added
          if (first) void askTripAlertsOnce();
        }}
        onDelete={async (id) => {
          await removeTripBag(tripId, id);
          setEditing(null);
        }}
      />
    </View>
  );
}

/** Add or change one bag: name, checked or cabin, its tracker and the share link from Find My. */
function BagEditor({
  visible,
  bag,
  c,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  bag: TripBag | null;
  c: TripCardColors;
  onClose: () => void;
  onSave: (b: TripBag) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const bg = c.dark ? '#141210' : '#F6F1EA';
  // Android draws this sheet full screen, under the status bar: Cancel and Save went under the clock (20 Dec)
  const sheetTop = useSheetTop();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: bg, paddingTop: Platform.OS === 'android' ? sheetTop : 0 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* keyed, so each opening starts from the bag as saved */}
        {/* the iPhone Duo's status rail runs down the right edge over full-width sheets: a native safe-area box keeps
            the whole form, Save included, clear of it (Oliver 18 Dec 2026, Save hidden under the rail) */}
        <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1 }}>
          {visible ? <BagForm key={bag?.id ?? 'new'} bag={bag} c={c} onClose={onClose} onSave={onSave} onDelete={onDelete} /> : null}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function BagForm({
  bag,
  c,
  onClose,
  onSave,
  onDelete,
}: {
  bag: TripBag | null;
  c: TripCardColors;
  onClose: () => void;
  onSave: (b: TripBag) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [name, setName] = useState(bag?.name ?? '');
  const [type, setType] = useState<BagType>(bag?.type ?? 'checked');
  const [tracker, setTracker] = useState<BagTracker>(bag?.tracker ?? (Platform.OS === 'android' ? 'google' : 'airtag'));
  const [link, setLink] = useState(bag?.shareLink ?? '');
  const [linkError, setLinkError] = useState<string | null>(null);

  const field = { backgroundColor: c.rowBg, borderWidth: 1, borderColor: c.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontSize: 17, color: c.ink };
  const label = { color: c.sub, fontSize: 12, fontWeight: '900' as const, letterSpacing: 1.2, marginTop: 20, marginBottom: 8 };
  const note = trackerNote(tracker);

  const chip = (active: boolean) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: active ? ORANGE : c.btnBorder,
    backgroundColor: active ? ORANGE : c.btnBg,
  });

  const save = () => {
    const nm = name.trim() || (type === 'cabin' ? t('Cabin bag') : t('Checked bag'));
    let shareLink: string | undefined;
    if (link.trim()) {
      const clean = cleanShareLink(link);
      if (!clean) {
        setLinkError(t("That doesn't look like a link. It should start with https://"));
        return;
      }
      shareLink = clean;
    }
    const linkAddedAt = shareLink ? (shareLink === bag?.shareLink ? bag?.linkAddedAt ?? Date.now() : Date.now()) : undefined;
    void onSave({
      id: bag?.id ?? newBagId(),
      name: nm.slice(0, 60),
      type,
      tracker,
      shareLink,
      linkAddedAt,
      addedAt: bag?.addedAt ?? Date.now(),
    });
  };

  return (
    <>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 6 }}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: c.sub, fontSize: 17, fontWeight: '600' }}>{t('Cancel')}</Text>
          </Pressable>
          <Text style={{ flex: 1, textAlign: 'center', color: c.ink, fontSize: 18, fontWeight: '900' }} numberOfLines={1}>
            {bag ? t('Edit bag') : t('Add a bag')}
          </Text>
          <Pressable onPress={save} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: ORANGE, fontSize: 17, fontWeight: '800' }}>{t('Save')}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
          {/* a big picture of the bag at the top, so the sheet isn't a bare form */}
          <View style={{ alignItems: 'center', marginTop: 14 }}>
            <View style={{ width: 84, height: 84, borderRadius: 26, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={bagIcon({ type })} size={42} color="#FFFFFF" />
            </View>
          </View>

          <Text style={label}>{t('Name').toUpperCase()}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('Big blue case')}
            placeholderTextColor={c.muted}
            style={field}
            maxLength={60}
            returnKeyType="done"
            autoFocus={!bag}
          />

          <Text style={label}>{t('Type').toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {BAG_TYPES.map((o) => {
              const active = type === o.key;
              return (
                <PressableBounce scaleTo={0.94} wrapStyle={{ flex: 1 }}
                  key={o.key}
                  onPress={() => {
                    selectionTick();
                    setType(o.key);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[chip(active), { flex: 1, justifyContent: 'center' }]}
                >
                  <Ionicons name={bagIcon({ type: o.key })} size={16} color={active ? '#FFFFFF' : c.deep} />
                  <Text style={{ color: active ? '#FFFFFF' : c.ink, fontSize: 15, fontWeight: '800' }}>{t(o.label)}</Text>
                </PressableBounce>
              );
            })}
          </View>

          <Text style={label}>{t('Tracker').toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BAG_TRACKERS.map((o) => {
              const active = tracker === o.key;
              return (
                <PressableBounce scaleTo={0.94}
                  key={o.key}
                  onPress={() => {
                    selectionTick();
                    setTracker(o.key);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={chip(active)}
                >
                  <Text style={{ color: active ? '#FFFFFF' : c.ink, fontSize: 15, fontWeight: '800' }}>{o.key === 'airtag' || o.key === 'tile' ? o.label : t(o.label)}</Text>
                </PressableBounce>
              );
            })}
          </View>
          {note ? <Text style={{ color: c.sub, fontSize: 13.5, lineHeight: 19, marginTop: 8 }}>{note}</Text> : null}

          {tracker !== 'none' ? (
            <>
              <Text style={label}>{t('Share link (optional)').toUpperCase()}</Text>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  value={link}
                  onChangeText={(v) => {
                    setLink(v);
                    setLinkError(null);
                  }}
                  placeholder="https://"
                  placeholderTextColor={c.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={[field, { flex: 1, fontSize: 15 }]}
                />
                <Pressable
                  onPress={async () => {
                    lightImpact();
                    try {
                      const s = await Clipboard.getStringAsync();
                      const clean = cleanShareLink(s);
                      if (clean) setLink(clean);
                      else setLinkError(t('No link on the clipboard. Copy it in {app} first.', { app: finderName() }));
                    } catch {}
                  }}
                  accessibilityRole="button"
                  style={{ paddingHorizontal: 14, paddingVertical: 13, borderRadius: 14, backgroundColor: c.btnBg, borderWidth: 1, borderColor: c.btnBorder }}
                >
                  <Text style={{ color: c.deep, fontSize: 15, fontWeight: '800' }}>{t('Paste')}</Text>
                </Pressable>
              </View>
              {linkError ? <Text style={{ color: c.warnText, fontSize: 13.5, marginTop: 6, fontWeight: '600' }}>{linkError}</Text> : null}
              <Text style={{ color: c.sub, fontSize: 13.5, lineHeight: 19, marginTop: 8 }}>
                {tracker === 'airtag'
                  ? t("Find My only offers Share Item Location once the bag is away from you, so make the link if the bag goes missing: Items, tap the bag, open its menu, then Share Item Location. Anyone with the link can see where the bag is, so only send it to the airline. It lasts 7 days, or until the bag is back with you.")
                  : t('If your tracker app offers a location link, paste it here to send to the airline.')}
              </Text>
            </>
          ) : null}

          {/* a big Save at the end of the form too: the small one in the corner was missed (Oliver 18 Dec, adding an AirTag) */}
          <PressableBounce wrapStyle={{ marginTop: 28 }}
            onPress={() => {
              lightImpact();
              save();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Save bag')}
            style={{ borderRadius: 16, backgroundColor: ORANGE, paddingVertical: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}
          >
            <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}>{t('Save bag')}</Text>
          </PressableBounce>

          {bag ? (
            <Pressable
              onPress={() => {
                Alert.alert(t('Remove this bag?'), bag.name, [
                  { text: t('Cancel'), style: 'cancel' },
                  { text: t('Remove'), style: 'destructive', onPress: () => void onDelete(bag.id) },
                ]);
              }}
              accessibilityRole="button"
              style={{ marginTop: 30, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10 }}
            >
              <Ionicons name="trash-outline" size={17} color="#DC2626" />
              <Text style={{ color: '#DC2626', fontSize: 16, fontWeight: '700' }}>{t('Remove bag')}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
    </>
  );
}

export default TripBagsCard;
