import { fmtNum } from '../lib/format';
import { Ionicons } from '../lib/SystemIcon';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { regionalPhotoForHotel } from '../lib/regionalPhotos';
import { brandLogoSource } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Modal } from './SheetModal';
import { Text } from '../lib/TText';
import { shareImageFile } from '../lib/shareImage';
import type ViewShot from 'react-native-view-shot';
import { FullSizeShot } from './FullSizeShot';
import { routeSkyReady, skyLoading } from './flights/RouteSky';
import { lightImpact } from '../lib/haptics';
import { computeStayOdds } from '../lib/scoring';
import { buildSatelliteLayout } from '../lib/staticRouteMap';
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
import { t } from '../lib/i18n';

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

/**
 * A stop's photo on the card: its own (bundled, else its listing's), the regional photo if that fails to load, and
 * always the brand's logo plate (or the hotel's name) over its foot, so the picture is never a plain box (QA 12 Dec:
 * stop 3 came out as a flat blue square)
 */
function StopPhoto({ hotel, u }: { hotel: ScheduledStop['hotel']; u: number }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? regionalPhotoForHotel(hotel.id) : resolveHotelPhotoSource(hotel.id, hotel.thumbnail);
  const hasLogo = !!brandLogoSource(hotel.brand, hotel.id, false);
  return (
    <>
      {src ? <Image source={src as never} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' /* its own size won over absoluteFill: a zoomed corner of the photo showed */ }} resizeMode="cover" onError={() => setFailed(true)} /> : null}
      <View style={{ position: 'absolute', left: 6 * u, right: 6 * u, bottom: 6 * u, alignItems: 'flex-start' }}>
        {hasLogo ? (
          <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={13 * u} maxWidth={90 * u} />
        ) : (
          <View style={{ backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 6 * u, paddingHorizontal: 6 * u, paddingVertical: 2 * u, maxWidth: '100%' }}>
            <Text style={{ color: C.ink, fontSize: 10.5 * u, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {hotel.name.split(/[,(—–]/)[0].trim()}
            </Text>
          </View>
        )}
      </View>
    </>
  );
}

function RouteMapSnapshot({
  schedule,
  width,
  height,
  u,
}: {
  schedule: ScheduledStop[];
  width: number;
  height: number;
  u: number;
}) {
  const layout = useMemo(
    () =>
      buildSatelliteLayout(
        schedule.map((s) => s.hotel),
        width,
        height
      ),
    [schedule, width, height]
  );

  if (!layout) return null;

  const pinSz = 50 * u;
  // stops close together on the map share one pin ("3–4") instead of two pins on top of each other (QA 12 Dec)
  const pins = (() => {
    const out: { id: string; x: number; y: number; nums: number[] }[] = [];
    for (const p of layout.pins) {
      const hit = out.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < pinSz * 2 /* a shared pin ("2 to 4") is wider than one number */);
      if (hit) hit.nums.push(p.stopNumber);
      else out.push({ id: p.id, x: p.x, y: p.y, nums: [p.stopNumber] });
    }
    return out.map((o) => ({
      ...o,
      label: o.nums.length === 1 ? String(o.nums[0]) : o.nums.every((v, k) => k === 0 || v === o.nums[k - 1] + 1) ? `${o.nums[0]} to ${o.nums[o.nums.length - 1]}` : o.nums.join(','),
    }));
  })();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 22 * u,
        overflow: 'hidden',
        backgroundColor: '#0B2038',
        position: 'relative',
      }}
    >
      {layout.tiles.map((tile) => (
        <Image
          key={tile.key}
          source={{ uri: tile.url }}
          style={{
            position: 'absolute',
            left: tile.left,
            top: tile.top,
            width: tile.size,
            height: tile.size,
          }}
          fadeDuration={0}
          onLoadStart={() => skyLoading(tile.url, true)}
          onLoadEnd={() => skyLoading(tile.url, false)}
        />
      ))}

      {layout.segments.map((seg) => (
        <View
          key={seg.key}
          style={{
            position: 'absolute',
            left: seg.cx - seg.length / 2,
            top: seg.cy - 3 * u,
            width: seg.length,
            height: 6 * u,
            backgroundColor: '#FFFFFF',
            borderRadius: 999,
            transform: [{ rotate: `${seg.angleDeg}deg` }],
          }}
        />
      ))}

      {pins.map((pin) => (
        <View
          key={pin.id}
          style={{
            position: 'absolute',
            left: pin.x - (pin.nums.length > 1 ? pinSz * 0.85 : pinSz / 2),
            top: pin.y - pinSz / 2,
            minWidth: pinSz,
            paddingHorizontal: pin.nums.length > 1 ? 14 * u : 0,
            height: pinSz,
            borderRadius: pinSz / 2,
            backgroundColor: C.orange,
            borderWidth: 4 * u,
            borderColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 25 * u, fontWeight: '900' }}>
            {pin.label}
          </Text>
        </View>
      ))}

      <View
        style={{
          position: 'absolute',
          right: 10 * u,
          bottom: 8 * u,
          backgroundColor: 'rgba(0,0,0,0.45)',
          borderRadius: 999,
          paddingHorizontal: 8 * u,
          paddingVertical: 2 * u,
        }}
      >
        <Text style={{ fontSize: 15 * u, fontWeight: '700', color: '#FFFFFF' }}>
          Map: Esri
        </Text>
      </View>
    </View>
  );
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
  // the wide card's map takes whatever the title and the pills leave
  const [leftMapH, setLeftMapH] = useState(0);
  const maxStops = story ? 5 : wide ? 4 : 3;
  const shown = schedule.slice(0, maxStops);
  // fewer stops, bigger photos and words: the rows share all the room there is
  const f = story ? (shown.length <= 2 ? 1.7 : shown.length === 3 ? 1.5 : shown.length === 4 ? 1.35 : 1.2) : wide ? (shown.length <= 2 ? 1.6 : shown.length === 3 ? 1.4 : 1.25) : shown.length <= 2 ? 1.4 : 1.2;
  const extraCount = Math.max(0, schedule.length - shown.length);

  const dateSpan = useMemo(() => {
    if (!schedule.length) return formatFullDateIso(startDateIso);
    const first = schedule[0];
    const last = schedule[schedule.length - 1];
    return `${formatFullDateIso(first.checkIn)} to ${formatFullDateIso(last.checkOut)}`;
  }, [schedule, startDateIso]);

  const padX = (wide ? 60 : story ? 52 : 44) * u;
  const padY = (wide ? 46 : story ? 60 : 38) * u;
  const headerSize = (wide ? 36 : story ? 38 : 30) * u;

  const stopCards = (
    <View style={{ gap: (story ? 14 : wide ? 14 : 10) * u, flex: 1, justifyContent: 'center' }}>
      {shown.map((stop, idx) => {
        const odds = computeStayOdds(stop.hotel).greatStayOdds;
        const nextStop = idx < shown.length - 1 ? shown[idx + 1] : null;
        const leg = nextStop ? legsByPair[legPairKey(stop.hotel.id, nextStop.hotel.id)] : undefined;
        const modeInfo = leg ? TRANSPORT_MODES.find((m) => m.key === leg.mode) : undefined;
        const imgW = (story ? 300 : wide ? 290 : 250) * u;
        return (
          <React.Fragment key={stop.hotel.id}>
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderRadius: 24 * u,
                overflow: 'hidden',
                paddingRight: 20 * u,
                gap: 20 * u,
                borderWidth: Math.max(1, 1.5 * u),
                borderColor: C.line,
              }}
            >
              <View
                style={{
                  width: imgW,
                  height: '100%',
                  overflow: 'hidden',
                  backgroundColor: '#F6C9AD',
                  position: 'relative',
                }}
              >
                <StopPhoto hotel={stop.hotel} u={u * 1.7} />
                <View
                  style={{
                    position: 'absolute',
                    top: 6 * u,
                    left: 6 * u,
                    backgroundColor: C.orange,
                    borderRadius: 999,
                    paddingHorizontal: 9 * u,
                    paddingVertical: 2 * u,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 19 * u, fontWeight: '900' }}>
                    STOP {stop.stopNumber}
                  </Text>
                </View>
              </View>

              <View style={{ flex: 1, minWidth: 0, gap: 3 * u }}>
                <Text
                  style={{ fontSize: 24 * f * u, lineHeight: 28 * f * u, includeFontPadding: false, fontWeight: '800', color: C.ink }}
                  numberOfLines={story ? 2 : 1}
                  adjustsFontSizeToFit={!story}
                  minimumFontScale={0.75}
                >
                  {stop.hotel.name}
                </Text>
                <Text
                  style={{ fontSize: 17 * f * u, lineHeight: 21 * f * u, includeFontPadding: false, color: C.sub, fontWeight: '600' }}
                  numberOfLines={1}
                >
                  {[stop.hotel.location, stop.hotel.country].filter(Boolean).join(", ")}
                </Text>
                <Text
                  style={{ fontSize: 16 * f * u, lineHeight: 20 * f * u, includeFontPadding: false, color: C.deep, fontWeight: '800' }}
                  numberOfLines={1}
                >
                  {stop.rangeLabel.replace(' – ', ' to ')} · {stop.nights} {stop.nights === 1 ? 'night' : 'nights'}
                </Text>
              </View>

              <View style={{ alignItems: 'flex-end', paddingLeft: 6 * u }}>
                <Text
                  style={{
                    fontSize: 42 * f * u,
                    fontWeight: '900',
                    color: C.orange,
                    letterSpacing: -1.4 * u,
                    lineHeight: 44 * f * u,
                  }}
                >
                  {odds != null ? `${odds}%` : '★'}
                </Text>
                <Text
                  style={{
                    fontSize: 11 * f * u,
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
                    paddingHorizontal: 14 * u,
                    paddingVertical: 4 * u,
                  }}
                >
                  <Text style={{ fontSize: (story ? 22 : 18) * u, fontWeight: '700', color: C.deep }}>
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
        <Text style={{ fontSize: (story ? 24 : 19) * u, fontWeight: '800', color: C.deep, textAlign: 'center' }}>
          {t('+ {0} more on stayodds.com/trips', { 0: extraCount })}
        </Text>
      ) : null}
    </View>
  );

  const statPills = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 * u }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 16 * u, paddingVertical: 7 * u }}>
        <Text style={{ fontSize: (story ? 27 : wide ? 24 : 21) * u, fontWeight: '800', color: C.ink }}>
          <Text style={{ color: C.deep }}>{schedule.length}</Text> {schedule.length === 1 ? 'Stop' : 'Stops'} ·{' '}
          <Text style={{ color: C.deep }}>{totalNights}</Text> {totalNights === 1 ? 'Night' : 'Nights'}
        </Text>
      </View>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 16 * u, paddingVertical: 7 * u }}>
        <Text style={{ fontSize: (story ? 27 : wide ? 24 : 21) * u, fontWeight: '700', color: C.ink }}>
          {dateSpan}
        </Text>
      </View>
      {estimatedTotalLabel || (estimatedTotal != null && estimatedTotal > 0) ? (
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 16 * u, paddingVertical: 7 * u }}>
          <Text style={{ fontSize: (story ? 27 : wide ? 24 : 21) * u, fontWeight: '800', color: C.deep }}>
            Est. {estimatedTotalLabel || `$${fmtNum(estimatedTotal!)}`}
          </Text>
        </View>
      ) : null}
    </View>
  );

  if (wide) {
    const leftW = 640 * u;
    return (
      <View style={{ width: W, height: H, backgroundColor: C.bg, overflow: 'hidden', paddingHorizontal: padX, paddingVertical: padY, gap: 22 * u }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * u }}>
            <Image source={require('../assets/images/stayodds-key-plane.png')} style={{ width: headerSize, height: headerSize }} />
            <Text style={{ fontSize: headerSize * 1.06, fontWeight: '800', color: C.ink, letterSpacing: -0.5 * u }}>
              StayOdds<Text style={{ color: C.orange }}>.</Text>
            </Text>
          </View>
          <Text style={{ fontSize: headerSize * 0.5, fontWeight: '800', color: C.deep, letterSpacing: 2 * u }}>
            TRIP ITINERARY
          </Text>
        </View>

        <View style={{ flex: 1, flexDirection: 'row', gap: 40 * u, alignItems: 'stretch' }}>
          <View style={{ width: leftW, gap: 14 * u, justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 * u }}>
              <Text style={{ flex: 1, fontSize: 48 * u, fontWeight: '900', color: C.ink, lineHeight: 52 * u }} numberOfLines={2}>
                {tripName}
              </Text>
              {avgOdds != null ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 84 * u, fontWeight: '900', color: C.orange, letterSpacing: -3 * u, lineHeight: 86 * u }}>
                    {avgOdds}%
                  </Text>
                  <Text style={{ fontSize: 13 * u, fontWeight: '800', color: C.deep, letterSpacing: 1.4 * u }}>
                    AVG ODDS
                  </Text>
                </View>
              ) : null}
            </View>
            {statPills}
            <View style={{ flex: 1 }} onLayout={(e) => setLeftMapH(Math.round(e.nativeEvent.layout.height))}>
              {leftMapH > 40 ? <RouteMapSnapshot schedule={schedule} width={leftW} height={leftMapH} u={u} /> : null}
            </View>
          </View>
          <View style={{ flex: 1 }}>{stopCards}</View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 22 * u, fontWeight: '700', color: C.muted }}>stayodds.com/trips</Text>
          <Text style={{ fontSize: 22 * u, fontWeight: '700', color: C.muted }}>Real ratings only, nothing made up</Text>
        </View>
      </View>
    );
  }

  const innerMapW = W - padX * 2;
  const mapH = (story ? (shown.length >= 5 ? 400 : 540) : shown.length >= 3 ? 232 : 270) * u;

  return (
    <View style={{ width: W, height: H, backgroundColor: C.bg, overflow: 'hidden', paddingHorizontal: padX, paddingVertical: padY, gap: (story ? 18 : 13) * u }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u }}>
          <Image source={require('../assets/images/stayodds-key-plane.png')} style={{ width: headerSize, height: headerSize }} />
          <Text style={{ fontSize: headerSize * 1.06, fontWeight: '800', color: C.ink, letterSpacing: -0.5 * u }}>
            StayOdds<Text style={{ color: C.orange }}>.</Text>
          </Text>
        </View>
        <Text style={{ fontSize: headerSize * 0.5, fontWeight: '800', color: C.deep, letterSpacing: 2 * u }}>
          TRIP ITINERARY
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 * u }}>
        <View style={{ flex: 1, gap: 4 * u }}>
          <Text style={{ fontSize: (story ? 66 : 48) * u, fontWeight: '900', color: C.ink, lineHeight: (story ? 70 : 52) * u }} numberOfLines={2}>
            {tripName}
          </Text>
        </View>
        {avgOdds != null ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: (story ? 88 : 74) * u, fontWeight: '900', color: C.orange, letterSpacing: -3 * u, lineHeight: (story ? 90 : 76) * u }}>
              {avgOdds}%
            </Text>
            <Text style={{ fontSize: (story ? 14 : 12) * u, fontWeight: '800', color: C.deep, letterSpacing: 1.2 * u }}>
              AVG ODDS
            </Text>
          </View>
        ) : null}
      </View>

      {statPills}
      <RouteMapSnapshot schedule={schedule} width={innerMapW} height={mapH} u={u} />
      {stopCards}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: (story ? 24 : 19) * u, fontWeight: '700', color: C.muted }}>stayodds.com/trips</Text>
        <Text style={{ fontSize: (story ? 24 : 19) * u, fontWeight: '700', color: C.muted }}>Real ratings only, nothing made up</Text>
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
  const { width: winW, height: winH } = useWindowDimensions();
  const big = Math.min(winW, winH) >= 700;

  const previewW = Math.min(winW - 36, format === '16:9' ? (big ? 760 : 560) : format === '9:16' ? (big ? Math.min(440, ((winH - 420) * 9) / 16) : 320) : big ? 640 : 420);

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
        showToast(t('Link copied'));
        return;
      }
      await routeSkyReady();
      const uri = await shotRef.current?.capture?.();
      if (!uri) throw new Error('Capture returned empty URI');
      if (!(await shareImageFile(uri, { title: `${tripName}, StayOdds Trip Card`, mimeType: 'image/jpeg', UTI: 'public.jpeg' }))) {
        await Share.share({
          title: `${tripName}, StayOdds Trip`,
          message: `${tripName} (${schedule.length} ${schedule.length === 1 ? 'stop' : 'stops'} · ${totalNights} ${totalNights === 1 ? 'night' : 'nights'}${avgOdds != null ? ` · ${avgOdds}% avg StayOdds` : ''}) ${shareUrl}`,
          url: shareUrl,
        });
      }
    } catch {
      await Share.share({
        title: `${tripName}, StayOdds Trip`,
        message: `${tripName} (${schedule.length} ${schedule.length === 1 ? 'stop' : 'stops'} · ${totalNights} ${totalNights === 1 ? 'night' : 'nights'}) ${shareUrl}`,
      }).catch(() => {});
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, sheetTop ? { paddingTop: sheetTop } : null]}>
        <SafeAreaView edges={['right']} mode="padding" style={styles.head}>
          <View>
            <Text style={styles.kicker}>{t('Share picture')}</Text>
            <Text style={styles.title} numberOfLines={1}>
              {tripName}
            </Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={22} color={C.ink} />
          </Pressable>
        </SafeAreaView>

        <SafeAreaView edges={['right']} mode="padding" style={styles.formatRow}>
          {/* the same three as a hotel's share page */}
          {([
            ['1:1', t('Square'), 'Instagram, Facebook'],
            ['16:9', t('Wide'), 'X, LinkedIn, YouTube'],
            ['9:16', t('Story'), 'Stories, TikTok'],
          ] as const).map(([f, name, where]) => {
            const on = format === f;
            return (
              <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} key={f} onPress={() => { lightImpact(); setFormat(f); }} style={[styles.fmtPill, on && styles.fmtPillOn]}>
                <Text style={[styles.fmtText, on && styles.fmtTextOn]}>{name}</Text>
                <Text style={styles.fmtSub}>{where}</Text>
              </Pressable>
            );
          })}
        </SafeAreaView>

        <ScrollView contentContainerStyle={styles.previewWrap} showsVerticalScrollIndicator={false}>
          <FullSizeShot shotRef={shotRef} dots={format === '16:9' ? 1920 : 1080} previewW={previewW} style={styles.shotFrame}>
            {(w) => <TripCardCanvas {...props} format={format} w={w} />}
          </FullSizeShot>
          {toast ? <Text style={styles.toast}>{toast}</Text> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable accessibilityRole="button" onPress={handleSharePng} style={styles.shareBtn} disabled={exporting}>
            {exporting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="share-outline" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.shareBtnText}>
              {exporting ? t('Making the picture…') : t('Share picture')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#F7F0E3', paddingTop: 14 },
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
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  fmtPill: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#F2D7C3',
    backgroundColor: '#FFFFFF',
  },
  fmtPillOn: { backgroundColor: '#FFEFE4', borderColor: '#C2410C' },
  fmtText: { fontSize: 13.5, fontWeight: '800', color: '#1B1A17' },
  fmtTextOn: { color: '#C2410C' },
  fmtSub: { fontSize: 11, color: '#4A443C', marginTop: 2 },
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
    backgroundColor: '#F7F0E3',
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
