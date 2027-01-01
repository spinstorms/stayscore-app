import { Ionicons } from '../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Modal } from './SheetModal';
import { Switch } from './Switch';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { passportUsesCloud } from '../lib/cloudPassport';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import type { TripCollection } from '../lib/store';
import {
  deleteServerCopy,
  getPersonalSpace,
  getSyncStatus,
  isTripShared,
  linkToSpace,
  onSyncStatus,
  setSyncEnabled,
  shareTripForEditing,
  spaceLink,
  syncNow,
  type SyncSpace,
  type SyncStatus,
} from '../lib/sync';
import { useThemeColors } from '../lib/theme';
import { QrMatrixBox } from './ShareCardModal';
import { dkTone } from '../lib/appearance';
import { closeUnlessTyping } from '../lib/tapAway';

/** "Sync & share": share the open trip for editing, and link your other devices. */
export function SyncShareModal({
  visible,
  onClose,
  trip,
}: {
  visible: boolean;
  onClose: () => void;
  trip: TripCollection | null;
}) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  const [space, setSpace] = useState<SyncSpace | null>(null);
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  // just deleted: said in the card until the window closes or sync goes on again
  const [deleted, setDeleted] = useState(false);

  useEffect(() => onSyncStatus(setStatus), []);
  useEffect(() => {
    if (!visible) return;
    setMessage(null);
    void getPersonalSpace().then(setSpace);
    if (trip) void isTripShared(trip.id).then(setShared);
  }, [visible, trip]);

  const shareTrip = async () => {
    if (!trip) return;
    lightImpact();
    setBusy(true);
    try {
      const url = await shareTripForEditing(trip);
      setShared(true);
      await Share.share({
        message: `${t('Plan this trip with me on StayOdds')}: ${trip.name}\n${url}`,
        url: Platform.OS === 'ios' ? url : undefined,
      });
    } catch {
      setMessage(t("Couldn't create the link. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  const linkDevice = async () => {
    const m = linkText.match(/[?&#]c=([^&\s]+)&k=([^&\s#]+)/);
    if (!m) {
      setMessage(t('Paste the link from your other device.'));
      return;
    }
    setBusy(true);
    const ok = await linkToSpace({ code: decodeURIComponent(m[1]), key: decodeURIComponent(m[2]) });
    setBusy(false);
    setMessage(ok ? t('Linked. Your trips will sync between both devices.') : t("Couldn't link. Check the link and try again."));
    if (ok) setLinkText('');
  };

  const deleteCopy = () => {
    lightImpact();
    Alert.alert(t('Delete your copy?'), t('Your trips, flights and saved hotels are deleted from our server, and sync stops on all your devices. They stay on this phone. This cannot be undone.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          setMessage(null);
          void deleteServerCopy().then((ok) => {
            setBusy(false);
            setShowQr(false);
            setDeleted(ok);
            if (!ok) setMessage(t("Couldn't delete it. Check your connection and try again."));
          });
        },
      },
    ]);
  };

  const card = { backgroundColor: isDark ? dkTone('#221E1B') : '#FFFFFF', borderColor: isDark ? dkTone('#383029') : '#E6D6C5' };
  const last = status.lastSyncedAt ? new Date(status.lastSyncedAt) : null;
  const deviceLink = space ? spaceLink(space, 'link') : '';

  return (
    <Modal visible={visible} dims onRequestClose={onClose} statusBarTranslucent>
      {/* the backdrop is a sibling, not a wrapper: a Pressable around the sheet took the touch and the list never
          scrolled to the QR code (Oliver 20 Dec, folded Duo) */}
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: isDark ? dkTone('#171412') : '#FBF7F2', paddingBottom: insets.bottom + 16 },
            // folded iPhone Duo: stop short of the clock column, as the Flights card does; Android on its side: the same for
            // the navigation buttons, whichever edge they are on
            insets.right > 40 ? { marginRight: insets.right + 6, borderBottomRightRadius: 26 } : null,
            insets.left > 40 ? { marginLeft: insets.left + 6, borderBottomLeftRadius: 26 } : null,
          ]}
        >
          <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
            <View style={styles.headRow}>
              <Text style={[styles.title, { color: colors.inkPrimary }]} accessibilityRole="header">
                {t('Sync & share')}
              </Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')}>
                <Ionicons name="close" size={24} color={colors.inkSecondary} />
              </Pressable>
            </View>

            {trip ? (
              <View style={[styles.card, card]}>
                <View style={styles.row}>
                  <Ionicons name="people" size={20} color="#E8501A" />
                  <Text style={[styles.cardTitle, { color: colors.inkPrimary }]}>{t('Plan together')}</Text>
                </View>
                <Text style={[styles.body, { color: colors.inkSecondary }]}>
                  {shared
                    ? t('This trip is shared. Anyone with the link can add hotels and travel, and you both see the changes.')
                    : t('Send a link so your partner can add hotels and travel to this trip from their own phone.')}
                </Text>
                <Pressable style={styles.primary} onPress={() => void shareTrip()} accessibilityRole="button" disabled={busy}>
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryText}>
                      {shared ? t('Send the link again') : t('Share "{name}" to edit').replace('{name}', trip.name)}
                    </Text>
                  )}
                </Pressable>
              </View>
            ) : null}

            <View style={[styles.card, card]}>
              <View style={styles.row}>
                <Ionicons name="sync" size={20} color="#E8501A" />
                <Text style={[styles.cardTitle, { color: colors.inkPrimary, flex: 1 }]}>{t('Sync my devices')}</Text>
                <Switch
                  value={status.enabled}
                  onValueChange={(v) => void setSyncEnabled(v)}
                  thumbColor="#FFFFFF"
                  trackColor={{ true: '#E8501A', false: isDark ? dkTone('#4A3F37') : '#D9CBBE' }}
                  accessibilityLabel={t('Sync my devices')}
                />
              </View>
              <Text style={[styles.body, { color: colors.inkSecondary }]}>
                {status.enabled ? t('Your trips, flights and saved hotels are kept on our server, so they are on your other devices and there if you install the app again. No account needed.') : t('Turn this on to have your trips, flights and saved hotels on your other devices. They are then kept on our server. No account needed.')}
                {passportUsesCloud() ? ` ${t('Your past flights and photo trips sync through your own iCloud, not our server.')}` : ''}
              </Text>
              <Text style={[styles.small, { color: colors.inkSecondary }]}>
                {deleted && !status.enabled
                  ? t('Deleted from our server. Sync is off.')
                  : !status.enabled
                  ? t('Sync is off. Nothing new is sent to our server.')
                  : status.busy
                  ? t('Syncing…')
                  : status.error
                    ? t("Couldn't sync just now. It will try again.")
                    : last
                      ? `${t('Last synced')} ${last.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : t('Not synced yet')}
              </Text>
              {status.enabled ? <View style={styles.rowWrap}>
                <Pressable style={[styles.secondary, { borderColor: '#E8501A' }]} onPress={() => void syncNow()} accessibilityRole="button">
                  <Text style={styles.secondaryText}>{t('Sync now')}</Text>
                </Pressable>
                <Pressable
                  style={[styles.secondary, { borderColor: '#E8501A' }]}
                  onPress={() => setShowQr((v) => !v)}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryText}>{showQr ? t('Hide QR code') : t('Link another device')}</Text>
                </Pressable>
              </View> : null}
              {showQr && deviceLink ? (
                <View style={{ alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <QrMatrixBox value={deviceLink} size={240} />
                  <Text style={[styles.small, { color: colors.inkSecondary, textAlign: 'center' }]}>
                    {t('Scan this with the camera on your other phone or tablet. It opens StayOdds and links the two.')}
                  </Text>
                  <Pressable
                    onPress={() => {
                      void Clipboard.setStringAsync(deviceLink);
                      setMessage(t('Link copied. Paste it on your other device.'));
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.secondaryText, { textDecorationLine: 'underline' }]}>{t('Copy link instead')}</Text>
                  </Pressable>
                  <Text style={[styles.small, { color: colors.inkSecondary, textAlign: 'center' }]}>
                    {t('Keep this code private: anyone with it can see and change your trips.')}
                  </Text>
                </View>
              ) : null}
              <TextInput
                value={linkText}
                onChangeText={setLinkText}
                placeholder={t('Or paste a link from your other device')}
                placeholderTextColor={isDark ? '#8E8478' : '#9A8E82'}
                style={[styles.input, { color: colors.inkPrimary, borderColor: card.borderColor }]}
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={() => void linkDevice()}
                accessibilityLabel={t('Paste a link from your other device')}
              />
              {linkText.trim() ? (
                <Pressable style={styles.primary} onPress={() => void linkDevice()} accessibilityRole="button">
                  <Text style={styles.primaryText}>{t('Link this device')}</Text>
                </Pressable>
              ) : null}
              {deleted ? null : (
                <Pressable onPress={deleteCopy} disabled={busy} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 6, minHeight: 32, justifyContent: 'center' }}>
                  {busy ? <ActivityIndicator color="#B3261E" /> : <Text style={{ fontSize: 15, fontWeight: '800', color: isDark ? '#FF9A8A' : '#B3261E' }}>{t('Delete my copy from the server')}</Text>}
                </Pressable>
              )}
            </View>

            {message ? <Text style={[styles.body, { color: colors.inkPrimary, textAlign: 'center' }]}>{message}</Text> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, maxHeight: '90%' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  body: { fontSize: 13.5, lineHeight: 19 },
  small: { fontSize: 12, lineHeight: 16 },
  primary: { backgroundColor: '#E8501A', borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  secondary: { borderWidth: 1.5, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  secondaryText: { color: '#E8501A', fontSize: 13.5, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 4 },
});
