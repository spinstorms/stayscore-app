import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { collectTripMail, deleteTripMailAddress, dropWaitingMail, makeTripMailAddress, tripMailAddress, tripMailOn, waitingMail, type WaitingMail } from '../lib/tripMail';

/** Import sheet: forward a booking to your own StayOdds address, and the ones that have arrived (31 Dec 2026) */
export function TripMailCard({ onOpen }: { onOpen: (m: WaitingMail) => void }) {
  const { isDark } = useThemeColors();
  const ink = isDark ? '#F5F2EC' : '#1B1A17';
  const sub = isDark ? '#C2B9AD' : '#4A443C';
  const box = isDark ? dkTone('#26211D') : '#FFFFFF';
  const line = isDark ? dkTone('#3A322B') : '#ECE0D3';
  const tap = isDark ? '#FF8B5E' : '#C2410C';
  const [address, setAddress] = useState<string | null>(null);
  const [mails, setMails] = useState<WaitingMail[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const check = useCallback(async (say: boolean) => {
    setBusy(true);
    try {
      const list = await collectTripMail();
      setMails(list);
      setNote(say && !list.length ? t('Nothing new yet. A forwarded email usually takes a minute.') : null);
    } catch {
      if (say) setNote(t('Could not reach StayOdds. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!tripMailOn()) return;
    void tripMailAddress().then((a) => {
      setAddress(a);
      if (a) void waitingMail().then(setMails).then(() => check(false));
    });
  }, [check]);

  if (!tripMailOn()) return null;

  const make = async () => {
    lightImpact();
    setBusy(true);
    setNote(null);
    try {
      setAddress(await makeTripMailAddress());
    } catch {
      setNote(t('Could not reach StayOdds. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!address) return;
    lightImpact();
    await Clipboard.setStringAsync(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const stop = () =>
    Alert.alert(t('Stop using this address?'), t('Emails sent to it will no longer reach you. You can get a new address at any time.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Stop using it'),
        style: 'destructive',
        onPress: () =>
          void deleteTripMailAddress()
            .then(() => { setAddress(null); setMails([]); setNote(null); })
            .catch(() => setNote(t('Could not reach StayOdds. Check your connection and try again.'))),
      },
    ]);

  return (
    <View style={[s.card, { backgroundColor: box, borderColor: line }]}>
      <Pressable accessibilityRole="button" disabled={busy || Boolean(address)} onPress={make} style={s.row}>
        <View style={s.icon}>
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="mail" size={22} color="#FFFFFF" />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.title, { color: ink }]} numberOfLines={2}>{t('Forward a booking email')}</Text>
          <Text style={[s.sub, { color: sub }]} numberOfLines={3}>
            {address ? t('Send it to your address below. We pick it up by itself.') : t('Tap to get your own StayOdds address.')}
          </Text>
        </View>
        {address ? null : <Ionicons name="chevron-forward" size={20} color={tap} />}
      </Pressable>

      {address ? (
        <>
          <Text selectable style={[s.address, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{address}</Text>
          <View style={s.buttons}>
            <Pressable accessibilityRole="button" onPress={copy} style={[s.button, s.main]}>
              <Text style={[s.buttonText, { color: '#FFFFFF' }]} numberOfLines={1}>{copied ? t('Copied') : t('Copy address')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { lightImpact(); void check(true); }} style={[s.button, { borderColor: tap, borderWidth: 1.5 }]}>
              <Text style={[s.buttonText, { color: tap }]} numberOfLines={1}>{t('Check for mail')}</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      {mails.map((m) => (
        <View key={m.k} style={[s.mail, { borderColor: line }]}>
          <Pressable accessibilityRole="button" onPress={() => { lightImpact(); onOpen(m); }} style={s.mailTap}>
            <Ionicons name="mail-unread-outline" size={20} color={tap} />
            <Text style={[s.mailText, { color: ink }]} numberOfLines={2}>{m.subject || t('Forwarded email')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Remove')} hitSlop={12} onPress={() => void dropWaitingMail(m.k).then(setMails)}>
            <Ionicons name="close" size={20} color={sub} />
          </Pressable>
        </View>
      ))}

      {note ? <Text style={[s.sub, { color: sub }]}>{note}</Text> : null}
      {address ? (
        <Pressable accessibilityRole="button" onPress={stop} hitSlop={8}>
          <Text style={[s.sub, { color: tap, fontWeight: '700' }]}>{t('Stop using this address')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' },
  title: { fontSize: 16, fontWeight: '800' },
  sub: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  address: { fontSize: 18, fontWeight: '800' },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  main: { backgroundColor: '#C2410C' },
  buttonText: { fontSize: 14, fontWeight: '800' },
  mail: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingTop: 12 },
  mailTap: { flexDirection: 'row', alignItems: 'center', gap: 10, flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 32 },
  mailText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
});
