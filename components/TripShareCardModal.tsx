import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import { lightImpact } from '../lib/haptics';
import { computeStayOdds } from '../lib/scoring';
import { cardSize } from './ShareCardV2';
import type { ShareFormat } from '../lib/shareCard';
import {
  formatFullDateIso,
  legPairKey,
  TRANSPORT_MODES,
  type ScheduledStop,
  type TransportLeg,
} from '../lib/tripExport';
import { useSheetTop } from '../lib/useSheetTop';

const C = {
  ink: '#1B1A17',
  sub: '#4A443C',
  muted: '#6B6257',
  orange: '#E8501A',
  deep: '#C2410C',
  bg: '#FFEFE4',
  line: '#F2D7C3',
};

export interface TripShareCardModalProps {
  visible: boolean;
  onClose: () => void;
  tripName: string;
  startDateIso: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  totalNights: number;
  estimatedTotal: number | null;
  estimatedTotalLabel?: string | null;
  avgOdds: number | null;
}

function TripCardCanvas({
  tripName,
  startDateIso,
  schedule,
  legsByPair,
  totalNights,
  estimatedTotal,
  estimatedTotalLabel,
  avgOdds,
  format,
  w,
}: Omit<TripShareCardModalProps, 'visible' | 'onClose'> & { format: ShareFormat; w: number }) {
  const { W, H, u } = cardSize(format, w);
  const wide = format === '16:9';
  const story = format === '9:16';
  const maxStops = story ? 5 : wide ? 4 : 4;
  const shown = schedule.slice(0, maxStops);
  const extraCount = Math.max(0, schedule.length - shown.length);

  const dateSpan = useMemo(() => {
    if (!schedule.length) return formatFullDateIso(startDateIso);
    const first = schedule[0];
    const last = schedule[schedule.length - 1];
    return `${formatFullDateIso(first.checkIn)} – ${formatFullDateIso(last.checkOut)}`;
  }, [schedule, startDateIso]);

  const padX = (wide ? 64 : story ? 56 : 48) * u;
  const padY = (wide ? 52 : story ? 68 : 44) * u;
  const headerSize = (wide ? 38 : story ? 40 : 32) * u;

  const stopCards = (
    <View style={{ gap: (story ? 18 : wide ? 16 : 12) * u, flex: 1, justifyContent: 'center' }}>
      {shown.map((stop, idx) => {
        const odds = computeStayOdds(stop.hotel).greatStayOdds;
        const nextStop = idx < shown.length - 1 ? shown[idx + 1] : null;
        const leg = nextStop ? legsByPair[legPairKey(stop.hotel.id, nextStop.hotel.id)] : undefined;
        const modeInfo = leg ? TRANSPORT_MODES.find((m) => m.key === leg.mode) : undefined;
        const imgW = (story ? 156 : wide ? 164 : 132) * u;
        const imgH = (story ? 124 : wide ? 118 : 98) * u;
        return (
          <React.Fragment key={stop.hotel.id}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderRadius: 22 * u,
                padding: (story ? 16 : 12) * u,
                gap: (story ? 18 : 14) * u,
                borderWidth: Math.max(1, 1.5 * u),
                borderColor: C.line,
              }}
            >
              <View
                style={{
                  width: imgW,
                  height: imgH,
                  borderRadius: 15 * u,
                  overflow: 'hidden',
                  backgroundColor: '#F6C9AD',
                  position: 'relative',
                }}
              >
                {stop.hotel.thumbnail ? (
                  <Image source={{ uri: stop.hotel.thumbnail }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : null}
                <View
                  style={{
                    position: 'absolute',
                    top: 8 * u,
                    left: 8 * u,
                    backgroundColor: C.orange,
                    borderRadius: 999,
                    paddingHorizontal: 10 * u,
                    paddingVertical: 3 * u,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: (story ? 15 : 13) * u, fontWeight: '900' }}>
                    STOP {stop.stopNumber}
                  </Text>
                </View>
              </View>

              <View style={{ flex: 1, minWidth: 0, gap: 4 * u }}>
                <Text
                  style={{ fontSize: (story ? 28 : wide ? 26 : 23) * u, fontWeight: '800', color: C.ink }}
                  numberOfLines={1}
                >
                  {stop.hotel.name}
                </Text>
                <Text
                  style={{ fontSize: (story ? 20 : wide ? 19 : 16) * u, color: C.sub, fontWeight: '600' }}
                  numberOfLines={1}
                >
                  {stop.hotel.location}, {stop.hotel.country}
                </Text>
                <Text
                  style={{ fontSize: (story ? 18 : wide ? 17 : 15) * u, color: C.deep, fontWeight: '800' }}
                  numberOfLines={1}
                >
                  {stop.rangeLabel} · {stop.nights} {stop.nights === 1 ? 'night' : 'nights'}
                </Text>
              </View>

              <View style={{ alignItems: 'flex-end', paddingLeft: 6 * u }}>
                <Text
                  style={{
                    fontSize: (story ? 44 : wide ? 44 : 38) * u,
                    fontWeight: '900',
                    color: C.orange,
                    letterSpacing: -1.5 * u,
                    lineHeight: (story ? 46 : wide ? 46 : 40) * u,
                  }}
                >
                  {odds != null ? `${odds}%` : '★'}
                </Text>
                <Text
                  style={{
                    fontSize: (story ? 12 : 11) * u,
                    fontWeight: '800',
                    color: C.deep,
                    letterSpacing: 1 * u,
                  }}
                >
                  STAYODDS
                </Text>
              </View>
            </View>

            {leg ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 * u }}>
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: 999,
                    borderWidth: Math.max(1, 1.2 * u),
                    borderColor: C.line,
                    paddingHorizontal: 16 * u,
                    paddingVertical: 5 * u,
                  }}
                >
                  <Text style={{ fontSize: (story ? 16 : 14) * u, fontWeight: '700', color: C.deep }}>
                    {modeInfo?.emoji ?? '✈'} {leg.carrier || modeInfo?.label || 'Transfer'}
                    {leg.duration ? ` · ${leg.duration}` : ''}
                  </Text>
                </View>
              </View>
            ) : null}
          </React.Fragment>
        );
      })}
      {extraCount > 0 ? (
        <Text style={{ fontSize: 18 * u, fontWeight: '800', color: C.deep, textAlign: 'center' }}>
          + {extraCount} more {extraCount === 1 ? 'stop' : 'stops'} on stayodds.com/trips
        </Text>
      ) : null}
    </View>
  );

  const statPills = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 * u }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 18 * u, paddingVertical: 8 * u }}>
        <Text style={{ fontSize: (story ? 22 : wide ? 22 : 18) * u, fontWeight: '800', color: C.ink }}>
          <Text style={{ color: C.deep }}>{schedule.length}</Text> {schedule.length === 1 ? 'Stop' : 'Stops'} ·{' '}
          <Text style={{ color: C.deep }}>{totalNights}</Text> {totalNights === 1 ? 'Night' : 'Nights'}
        </Text>
      </View>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 18 * u, paddingVertical: 8 * u }}>
        <Text style={{ fontSize: (story ? 22 : wide ? 22 : 18) * u, fontWeight: '700', color: C.ink }}>
          {dateSpan}
        </Text>
      </View>
      {estimatedTotalLabel || (estimatedTotal != null && estimatedTotal > 0) ? (
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 18 * u, paddingVertical: 8 * u }}>
          <Text style={{ fontSize: (story ? 22 : wide ? 22 : 18) * u, fontWeight: '800', color: C.deep }}>
            Est. {estimatedTotalLabel || `$${estimatedTotal!.toLocaleString()}`}
          </Text>
        </View>
      ) : null}
    </View>
  );

  if (wide) {
    return (
      <View style={{ width: W, height: H, backgroundColor: C.bg, overflow: 'hidden', paddingHorizontal: padX, paddingVertical: padY, gap: 28 * u }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * u }}>
            <Image source={require('../assets/images/stayodds-key.png')} style={{ width: headerSize, height: headerSize }} />
            <Text style={{ fontSize: headerSize * 1.06, fontWeight: '800', color: C.ink, letterSpacing: -0.5 * u }}>
              StayOdds<Text style={{ color: C.orange }}>.</Text>
            </Text>
          </View>
          <Text style={{ fontSize: headerSize * 0.5, fontWeight: '800', color: C.deep, letterSpacing: 2 * u }}>
            TRIP ITINERARY
          </Text>
        </View>

        <View style={{ flex: 1, flexDirection: 'row', gap: 46 * u, alignItems: 'center' }}>
          <View style={{ width: 620 * u, gap: 18 * u }}>
            {avgOdds != null ? (
              <View>
                <Text style={{ fontSize: 152 * u, fontWeight: '900', color: C.orange, letterSpacing: -6 * u, lineHeight: 156 * u }}>
                  {avgOdds}%
                </Text>
                <Text style={{ fontSize: 22 * u, fontWeight: '800', color: C.deep, letterSpacing: 2 * u }}>
                  AVG STAYODDS SCORE
                </Text>
              </View>
            ) : null}
            <Text style={{ fontSize: 54 * u, fontWeight: '900', color: C.ink, lineHeight: 60 * u }} numberOfLines={2}>
              {tripName}
            </Text>
            {statPills}
          </View>
          <View style={{ flex: 1 }}>{stopCards}</View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 19 * u, fontWeight: '700', color: C.muted }}>stayodds.com/trips</Text>
          <Text style={{ fontSize: 19 * u, fontWeight: '700', color: C.muted }}>Real ratings only, nothing made up</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ width: W, height: H, backgroundColor: C.bg, overflow: 'hidden', paddingHorizontal: padX, paddingVertical: padY, gap: (story ? 22 : 16) * u }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u }}>
          <Image source={require('../assets/images/stayodds-key.png')} style={{ width: headerSize, height: headerSize }} />
          <Text style={{ fontSize: headerSize * 1.06, fontWeight: '800', color: C.ink, letterSpacing: -0.5 * u }}>
            StayOdds<Text style={{ color: C.orange }}>.</Text>
          </Text>
        </View>
        <Text style={{ fontSize: headerSize * 0.5, fontWeight: '800', color: C.deep, letterSpacing: 2 * u }}>
          TRIP ITINERARY
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 * u }}>
        <View style={{ flex: 1, gap: 6 * u }}>
          <Text style={{ fontSize: (story ? 56 : 44) * u, fontWeight: '900', color: C.ink, lineHeight: (story ? 62 : 48) * u }} numberOfLines={2}>
            {tripName}
          </Text>
        </View>
        {avgOdds != null ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: (story ? 98 : 82) * u, fontWeight: '900', color: C.orange, letterSpacing: -3.5 * u, lineHeight: (story ? 100 : 84) * u }}>
              {avgOdds}%
            </Text>
            <Text style={{ fontSize: (story ? 15 : 13) * u, fontWeight: '800', color: C.deep, letterSpacing: 1.2 * u }}>
              AVG ODDS
            </Text>
          </View>
        ) : null}
      </View>

      {statPills}
      {stopCards}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: (story ? 21 : 17) * u, fontWeight: '700', color: C.muted }}>stayodds.com/trips</Text>
        <Text style={{ fontSize: (story ? 21 : 17) * u, fontWeight: '700', color: C.muted }}>Real ratings only, nothing made up</Text>
      </View>
    </View>
  );
}

export function TripShareCardModal(props: TripShareCardModalProps) {
  const { visible, onClose, tripName, schedule, totalNights, avgOdds } = props;
  const [format, setFormat] = useState<ShareFormat>('1:1');
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState('');
  const shotRef = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const sheetTop = useSheetTop();
  const { width: winW } = useWindowDimensions();

  const previewW = Math.min(winW - 36, format === '16:9' ? 560 : format === '9:16' ? 320 : 420);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2600);
  };

  const shareUrl = useMemo(() => {
    const ids = schedule.map((s) => s.hotel.id).slice(0, 3);
    if (ids.length >= 2) {
      const base = `https://stayodds.com/compare/?a=${encodeURIComponent(ids[0])}&b=${encodeURIComponent(ids[1])}`;
      return ids[2] ? `${base}&c=${encodeURIComponent(ids[2])}` : base;
    }
    return 'https://stayodds.com/trips/';
  }, [schedule]);

  const handleSharePng = async () => {
    if (exporting) return;
    lightImpact();
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        await Clipboard.setStringAsync(shareUrl).catch(() => {});
        showToast('Trip link copied! Open on iOS/Android or stayodds.com/trips to export PNG.');
        return;
      }
      const uri = await shotRef.current?.capture?.();
      if (!uri) throw new Error('Capture returned empty URI');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: `${tripName} — StayOdds Trip Card`,
          UTI: 'public.png',
        });
      } else {
        await Share.share({
          title: `${tripName} — StayOdds Trip`,
          message: `${tripName} (${schedule.length} stops · ${totalNights} nights${avgOdds != null ? ` · ${avgOdds}% avg StayOdds` : ''}) ${shareUrl}`,
          url: shareUrl,
        });
      }
    } catch {
      await Share.share({
        title: `${tripName} — StayOdds Trip`,
        message: `${tripName} (${schedule.length} stops · ${totalNights} nights) ${shareUrl}`,
      }).catch(() => {});
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, sheetTop ? { paddingTop: sheetTop } : null]}>
        <View style={styles.head}>
          <View>
            <Text style={styles.kicker}>SHARE TRIP CARD</Text>
            <Text style={styles.title} numberOfLines={1}>
              {tripName}
            </Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={C.ink} />
          </Pressable>
        </View>

        <View style={styles.formatRow}>
          {(['1:1', '9:16', '16:9'] as ShareFormat[]).map((f) => {
            const on = format === f;
            const lbl = f === '1:1' ? 'Square (1:1)' : f === '9:16' ? 'Story (9:16)' : 'Wide (16:9)';
            return (
              <Pressable
                key={f}
                onPress={() => {
                  lightImpact();
                  setFormat(f);
                }}
                style={[styles.fmtPill, on && styles.fmtPillOn]}
              >
                <Text style={[styles.fmtText, on && styles.fmtTextOn]}>{lbl}</Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView contentContainerStyle={styles.previewWrap} showsVerticalScrollIndicator={false}>
          <View style={styles.shotFrame}>
            <ViewShot ref={shotRef} options={{ format: 'png', quality: 1, result: 'tmpfile' }}>
              <TripCardCanvas {...props} format={format} w={previewW} />
            </ViewShot>
          </View>
          {toast ? <Text style={styles.toast}>{toast}</Text> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable onPress={handleSharePng} style={styles.shareBtn} disabled={exporting}>
            {exporting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="image-outline" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.shareBtnText}>
              {exporting ? 'Rendering PNG…' : 'Export & Share Image'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#FAF6F0', paddingTop: 14 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: '#F2D7C3',
  },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.3, color: '#C2410C' },
  title: { fontSize: 19, fontWeight: '900', color: '#1B1A17', marginTop: 2 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFEFE4',
    borderWidth: 1,
    borderColor: '#F2D7C3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  fmtPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F2D7C3',
    backgroundColor: '#FFFFFF',
  },
  fmtPillOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  fmtText: { fontSize: 12.5, fontWeight: '800', color: '#1B1A17' },
  fmtTextOn: { color: '#FFFFFF' },
  previewWrap: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 24,
    gap: 12,
  },
  shotFrame: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F2D7C3',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  toast: { fontSize: 13, fontWeight: '700', color: '#C2410C', textAlign: 'center' },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: '#F2D7C3',
    backgroundColor: '#FAF6F0',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8501A',
    borderRadius: 999,
    paddingVertical: 14,
  },
  shareBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
