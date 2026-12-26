import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { useLoyaltyStatuses } from '../lib/loyalty';
import { addFlightToWallet, addPassportToWallet, addStayToWallet, canAddWalletPasses, flightCanBePass, googleWallet, passportCardReady, stayHasDates, stayLoyalty, walletPassesSupported, type WalletPassport, type WalletResult, type WalletStay } from '../lib/walletPass';
import { baseHotelId, type TransportLeg } from '../lib/tripExport';
import { HotelStatusSheet } from './HotelStatusSheet';

/**
 * "Add to Apple Wallet" for a booked stay (build 1.3.5+), in the style of Apple's badge: black, the Wallet glyph,
 * "Add to / Apple Wallet". Draws nothing on Android (no Google Wallet issuer account yet), on builds without the
 * StayOddsWallet module, on phones that can't add passes, and for stays without both dates.
 */
export function WalletPassButton({
  stay,
  style,
  height = 40,
}: {
  stay: WalletStay;
  style?: StyleProp<ViewStyle>;
  height?: number;
}) {
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const dated = stayHasDates(stay.checkIn, stay.checkOut);
  // the hotel's loyalty programme: "Add your status", or "About 23,400 Bonvoy points with your Titanium Elite status"
  const statuses = useLoyaltyStatuses();
  const [sheet, setSheet] = useState(false);
  const [info, setInfo] = useState<Awaited<ReturnType<typeof stayLoyalty>> | null>(null);
  useEffect(() => {
    if (!can || !dated || sheet) return;
    let live = true;
    void stayLoyalty(stay)
      .then((v) => live && setInfo(v))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [can, dated, sheet, statuses, stay.hotel.id, stay.checkIn, stay.checkOut]);

  useEffect(() => {
    let live = true;
    if (dated && walletPassesSupported()) {
      void canAddWalletPasses().then((ok) => {
        if (live) setCan(ok);
      });
    }
    return () => {
      live = false;
    };
  }, [dated]);

  if (!can || !dated) return null;

  const onPress = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setNote(null);
    const r = await addStayToWallet(stay);
    setBusy(false);
    const msg =
      r === 'added'
        ? WALLET_ADDED()
        : r === 'exists'
        ? null
        : r === 'offline'
        ? t("Couldn't reach StayOdds. Check your connection and try again.")
        : r === 'error' || r === 'invalid'
        ? t("Couldn't make the pass just now. Try again in a minute.")
        : null;
    setNote(msg);
    if (msg) AccessibilityInfo.announceForAccessibility?.(msg);
  };

  return (
    <View style={[{ alignSelf: 'flex-start', gap: 4 }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={WALLET_LABEL()}
        accessibilityHint={t('Adds this stay to Wallet with its dates, so it shows on your Lock Screen on check-in day.')}
        accessibilityState={{ busy }}
        onPress={onPress}
        style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
      >
        <WalletBadge height={height} busy={busy} />
      </Pressable>
      {note ? (
        <Text style={{ fontSize: 12, color: '#8E8E93' }} numberOfLines={2}>
          {note}
        </Text>
      ) : null}
      {info?.programme ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            lightImpact();
            setSheet(true);
          }}
          hitSlop={6}
          style={{ maxWidth: 320 }}
        >
          <Text style={{ fontSize: 12.5, color: '#8E8E93' }} numberOfLines={2}>
            {info.estimate
              ? info.estimate.tier
                ? t('About {n} {points} with your {tier} status', { n: info.estimate.points.toLocaleString('en-GB'), points: info.estimate.pointsName, tier: info.estimate.tier })
                : t('About {n} {points} for this stay', { n: info.estimate.points.toLocaleString('en-GB'), points: info.estimate.pointsName })
              : info.status
              ? [info.programme.name, info.status.tier].filter(Boolean).join(' · ')
              : null}
            {info.estimate || info.status ? '  ' : ''}
            <Text style={{ fontSize: 12.5, color: '#C2410C', fontWeight: '700' }}>
              {!info.status ? t('Add your {programme} status', { programme: info.programme.name }) : !info.price ? t('What did you pay?') : t('Edit')}
            </Text>
          </Text>
        </Pressable>
      ) : null}
      {sheet ? (
        <HotelStatusSheet
          visible={sheet}
          onClose={() => setSheet(false)}
          only={info?.programme?.id}
          stay={{ hotelId: baseHotelId(stay.hotel.id), hotelName: stay.hotel.name, checkIn: stay.checkIn, checkOut: stay.checkOut }}
        />
      ) : null}
    </View>
  );
}

/** The Wallet glyph: a dark wallet with four coloured cards tucked in the top. */
function WalletGlyph({ size }: { size: number }) {
  const w = size;
  const h = size * 0.78;
  const r = size * 0.16;
  const card = h * 0.2;
  const colours = ['#3AA3E3', '#58C25B', '#F6B42C', '#F0563B'];
  return (
    <View style={{ width: w, height: h, borderRadius: r, backgroundColor: '#D9D9DE', overflow: 'hidden', padding: size * 0.07 }}>
      <View style={{ flex: 1, borderRadius: r * 0.7, overflow: 'hidden', backgroundColor: '#1C1C1E' }}>
        {colours.map((c, i) => (
          <View key={c} style={{ position: 'absolute', left: 0, right: 0, top: i * card * 0.62, height: card, borderRadius: card * 0.3, backgroundColor: c }} />
        ))}
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: h * 0.46,
            backgroundColor: '#D9D9DE',
            borderTopLeftRadius: r * 0.5,
            borderTopRightRadius: r * 0.5,
          }}
        />
      </View>
    </View>
  );
}

/**
 * The same "Add to Apple Wallet" badge for any pass (airline status card, flight details). Draws nothing where
 * Wallet passes can't be added (Android, older builds, restricted phones).
 */
const WALLET_LABEL = () => (googleWallet ? t('Add to Google Wallet') : t('Add to Apple Wallet'));
// iPhone only: Android's Google Wallet says itself when the pass is saved
const WALLET_ADDED = () => (googleWallet ? t('Added to Google Wallet') : t('Added to Apple Wallet'));

/** Google Wallet's mark: four overlapping cards in Google's blue, red, yellow and green */
function GoogleWalletGlyph({ size }: { size: number }) {
  const bar = (top: number, color: string) => (
    <View style={{ position: 'absolute', left: 0, right: 0, top: top * size, height: size * 0.36, borderRadius: size * 0.1, backgroundColor: color }} />
  );
  return (
    <View style={{ width: size, height: size * 0.92 }} accessible={false}>
      {bar(0, '#4285F4')}
      {bar(0.18, '#EA4335')}
      {bar(0.36, '#FBBC04')}
      {bar(0.56, '#34A853')}
    </View>
  );
}

/** the button face: Apple's black "Add to Apple Wallet" on iPhone, Google's dark pill "Add to Google Wallet" on Android */
function WalletBadge({ height, busy }: { height: number; busy: boolean }) {
  const s = height / 40;
  if (googleWallet) {
    return (
      <View style={{ height, paddingHorizontal: 16 * s, borderRadius: height / 2, backgroundColor: '#1F1F1F', borderWidth: 1, borderColor: '#747775', flexDirection: 'row', alignItems: 'center', gap: 10 * s }}>
        {busy ? <ActivityIndicator size="small" color="#fff" /> : <GoogleWalletGlyph size={20 * s} />}
        <Text style={{ color: '#fff', fontSize: 15 * s, fontWeight: '500', letterSpacing: 0.1 }} maxFontSizeMultiplier={1.2} numberOfLines={1}>
          {t('Add to Google Wallet')}
        </Text>
      </View>
    );
  }
  return (
    <View
      style={{
        height,
        minWidth: 132 * s,
        paddingLeft: 9 * s,
        paddingRight: 12 * s,
        borderRadius: 8 * s,
        backgroundColor: '#000',
        borderWidth: 1,
        borderColor: '#A6A6A6',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8 * s,
      }}
    >
      {busy ? (
        <View style={{ width: 26 * s, alignItems: 'center' }}>
          <ActivityIndicator size="small" color="#fff" />
        </View>
      ) : (
        <WalletGlyph size={26 * s} />
      )}
      <View>
        <Text style={{ color: '#fff', fontSize: 10 * s, lineHeight: 12 * s, fontWeight: '500' }} maxFontSizeMultiplier={1.2}>
          {t('Add to')}
        </Text>
        <Text style={{ color: '#fff', fontSize: 16 * s, lineHeight: 19 * s, fontWeight: '600', letterSpacing: -0.2 }} maxFontSizeMultiplier={1.2}>
          Apple Wallet
        </Text>
      </View>
    </View>
  );
}

export function AddToWalletButton({
  make,
  label,
  style,
  height = 40,
  caption,
}: {
  make: () => Promise<WalletResult>;
  /** a line under the button, only there when the button is (an iPad has no Wallet) */
  caption?: string;
  /** what the button adds, for VoiceOver */
  label?: string;
  style?: StyleProp<ViewStyle>;
  height?: number;
}) {
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (walletPassesSupported()) {
      void canAddWalletPasses().then((ok) => {
        if (live) setCan(ok);
      });
    }
    return () => {
      live = false;
    };
  }, []);
  if (!can) return null;
  const onPress = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setNote(null);
    const r = await make();
    setBusy(false);
    const msg =
      r === 'added'
        ? WALLET_ADDED()
        : r === 'offline'
        ? t("Couldn't reach StayOdds. Check your connection and try again.")
        : r === 'error' || r === 'invalid'
        ? t("Couldn't make the pass just now. Try again in a minute.")
        : null;
    setNote(msg);
    if (msg) AccessibilityInfo.announceForAccessibility?.(msg);
  };
  return (
    <View style={[{ alignSelf: 'flex-start', gap: 4 }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `${WALLET_LABEL()}: ${label}` : WALLET_LABEL()}
        accessibilityState={{ busy }}
        onPress={onPress}
        style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1, alignSelf: 'flex-start' }]}
      >
        <WalletBadge height={height} busy={busy} />
      </Pressable>
      {note ? (
        <Text style={{ fontSize: 12, color: '#8E8E93' }} numberOfLines={2}>
          {note}
        </Text>
      ) : null}
      {caption ? <Text style={{ fontSize: 12, color: '#8E8E93' }}>{caption}</Text> : null}
    </View>
  );
}

/** "Add to Apple Wallet" for a flight with a number, a date and both airports: its details, not a boarding pass. */
export function FlightWalletButton({ leg, style }: { leg: TransportLeg; style?: StyleProp<ViewStyle> }) {
  if (!flightCanBePass(leg)) return null;
  return (
    <View style={[{ gap: 4, marginTop: 4 }, style]}>
      <AddToWalletButton label={`${leg.carrier} ${leg.fromCode} ${leg.toCode}`} make={() => addFlightToWallet(leg)} caption={t('Flight details for your Lock Screen on the day. Not a boarding pass.')} />
    </View>
  );
}

/** Your flight Passport as a Wallet card: a world map with your countries lit up, and your totals (Oliver 25 Dec) */
export function PassportWalletButton({ make, style }: { make: () => WalletPassport; style?: StyleProp<ViewStyle> }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    if (walletPassesSupported()) void passportCardReady().then((ok) => live && setReady(ok));
    return () => {
      live = false;
    };
  }, []);
  if (!ready) return null;
  return (
    <View style={[{ gap: 4 }, style]}>
      <AddToWalletButton label={t('Flight Passport')} make={() => addPassportToWallet(make())} caption={t('Your totals and a map of your countries. Add it again any time to bring it up to date.')} />
    </View>
  );
}
