import { LaptopTop } from '../../../components/LaptopTop';
import { useLaptop } from '../../../lib/laptop';
import { Ionicons } from '../../../lib/SystemIcon';
import React, { useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../lib/TText';
import { FullTop, LineRow, type PageTab } from '../../../components/FullPage';
import { PressableBounce } from '../../../components/Motion';
import { Image } from '../../../components/SafeImage';
import { FullFrame, GroupColumns, SearchField, useDeepOrange, useRoom, useTeal } from '../../../components/SmallPageParts';
import { InlineVideo } from '../../../components/video/InlineVideo';
import { VideoHotels } from '../../../components/video/VideoHotels';
import { YouTubeFrame } from '../../../components/video/YouTubeFrame';
import { youtubeId } from '../../../components/video/youtube';
import { hotelsInVideo } from '../../../lib/videoMatch';
import { computeStayOdds } from '../../../lib/scoring';
import { useRouter } from 'expo-router';
import { openExternalUrl } from '../../../lib/api';
import { lightImpact } from '../../../lib/haptics';
import { useAdaptiveLayout } from '../../../lib/layout';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { VideoItem } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { withSimple } from '../../../components/SimplePages';
import { SimpleWatch } from '../../../components/SimplePagesMore';
import { t } from '../../../lib/i18n';

const SHORTS = '#shorts';
const FEW = 10;
const SHORTS_PAGE = 24;

/** Our films: a tab for each group, the newest one big and the rest as lines. A line plays in the big one's place. */
export function WatchScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { videos, shorts, hotels, refreshing, refresh } = useStayOdds();
  const { horizontalPadding } = useAdaptiveLayout();
  const { isDark, colors } = useThemeColors();
  const teal = useTeal();
  const orange = useDeepOrange();
  const [room, onRoom] = useRoom();
  const inner = Math.min(room, 1200) - horizontalPadding * 2;
  const wide = inner >= 680;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lap = useLaptop({ off: !videos.length });

  const [tab, setTab] = useState('All');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const [shortsShown, setShortsShown] = useState(SHORTS_PAGE);

  const tabs = useMemo<PageTab[]>(() => {
    const counts = new Map<string, number>();
    videos.forEach((v) => v.category && counts.set(v.category, (counts.get(v.category) || 0) + 1));
    return [{ k: 'All', n: 'All' }, ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => ({ k, n: k })), ...(shorts.length ? [{ k: SHORTS, n: 'Shorts' }] : [])];
  }, [videos, shorts]);

  const q = query.trim().toLowerCase();
  const films = useMemo(
    () =>
      videos.filter((v) => {
        if (tab !== 'All' && v.category !== tab) return false;
        return !q || [v.title, v.location, v.summary?.tldr].filter(Boolean).join(' ').toLowerCase().includes(q);
      }),
    [videos, tab, q]
  );
  const shortFilms = useMemo(() => (q ? shorts.filter((v) => v.title.toLowerCase().includes(q)) : shorts), [shorts, q]);
  // a film about one hotel goes by the hotel's name, with its score
  const about = useMemo(
    () =>
      new Map(
        videos.map((v) => {
          const hs = hotelsInVideo(v, hotels);
          return [v.id, hs.length === 1 ? { name: hs[0].name.split(',')[0], odds: computeStayOdds(hs[0]).greatStayOdds } : null] as const;
        })
      ),
    [videos, hotels]
  );

  const chosen = picked ? (videos.find((v) => v.id === picked) ?? null) : null;
  // while searching, the results come straight under the search box
  const big = chosen ?? (q ? null : (films[0] ?? null));
  // half folded like a laptop: the film stands in the top half, also while searching and on Shorts
  const topFilm = big ?? films[0] ?? videos[0];
  const rest = films.filter((v) => v !== (lap.on ? topFilm : big));
  const rows = all || q ? rest : rest.slice(0, FEW);
  const meta = (v: VideoItem) => [v.location, v.publishedDate ? fmtDate(v.publishedDate) : null].filter(Boolean).join(' · ');

  const play = (v: VideoItem) => {
    lightImpact();
    if (!youtubeId(v.url)) {
      openExternalUrl(v.url);
      return;
    }
    setPicked(v.id);
    setMore(false);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  const bigFilm = (v: VideoItem) => (
    <View style={wide ? { flexDirection: 'row', gap: 20, alignItems: 'flex-start' } : { gap: 12 }}>
      {lap.on ? null : <View style={wide ? { flex: 1.35 } : undefined}>
        {chosen ? (
          <View style={s.player}><YouTubeFrame key={v.id} id={youtubeId(v.url) as string} /></View>
        ) : (
          <InlineVideo key={v.id} url={v.url} thumbnail={v.thumbnail || v.fallbackThumbnail} badge={v.category || undefined} style={{ borderRadius: 22 }} />
        )}
      </View>}
      <View style={[{ gap: 5 }, wide && { flex: 1, minWidth: 0 }]}>
        <Text style={[s.title, { color: colors.inkPrimary }]}>{v.title}</Text>
        <Text style={{ color: colors.inkSecondary, fontSize: 14.5, lineHeight: 19, fontWeight: '600' }}>{meta(v)}</Text>
        {v.summary?.tldr ? (
          <Text onPress={() => setMore((x) => !x)} style={{ color: colors.inkPrimary, fontSize: 15.5, lineHeight: 22, marginTop: 3 }} numberOfLines={more ? undefined : wide ? 6 : 3}>{v.summary.tldr}</Text>
        ) : null}
        <VideoHotels video={v} hotels={hotels} dark={isDark} />
        <PressableBounce scaleTo={0.97} wrapStyle={{ alignSelf: 'flex-start' }} onPress={() => openExternalUrl(v.url)} style={s.link} accessibilityRole="link">
          <Ionicons name="logo-youtube" size={18} color="#DC2626" />
          <Text style={{ color: teal, fontWeight: '700', fontSize: 15.5 }}>{t('Open on YouTube')}</Text>
        </PressableBounce>
      </View>
    </View>
  );

  const line = (v: VideoItem) => {
    const a = about.get(v.id);
    return (
      <PressableBounce key={v.id} scaleTo={0.98} onPress={() => play(v)} style={s.row} accessibilityRole="button" accessibilityLabel={[t('Play'), v.title, a?.odds != null ? `${a.odds}%` : ''].filter(Boolean).join('. ')}>
        <View style={s.thumb}>
          <Image source={{ uri: v.thumbnail || v.fallbackThumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <View style={s.dot}><Ionicons name="play" size={13} color="#FFFFFF" /></View>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ color: colors.inkPrimary, fontWeight: '700', fontSize: 16.5, lineHeight: 21 }} numberOfLines={3}>{a?.name ?? v.title}</Text>
          <Text style={{ color: colors.inkSecondary, fontSize: 14, lineHeight: 18 }} numberOfLines={3}>{meta(v)}</Text>
        </View>
        {a?.odds != null ? <Text style={{ color: orange, fontSize: 18, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{a.odds}%</Text> : null}
      </PressableBounce>
    );
  };

  const across = Math.min(6, Math.max(2, Math.floor((inner + 12) / 172)));
  const shortW = Math.floor((inner - 12 * (across - 1)) / across);
  const search = <SearchField key="search" value={query} onChange={(v) => { setQuery(v); setPicked(null); }} placeholder={t('Search hotels, places or cameras…')} />;

  return (
    <>
    <ScrollView
      ref={scroll}
      onLayout={onRoom}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      style={[{ flex: 1, backgroundColor: colors.sand }, lap.body]}
      contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 8, paddingBottom: 56, gap: 16, width: '100%', maxWidth: 1200, alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={orange} />}
    >
      {embedded ? <FullFrame /> : null}
      <FullTop
        page="watch"
        title="Watch"
        tab={!embedded}
        edge={horizontalPadding}
        tabs={tabs}
        value={tab}
        onChange={(k) => { setTab(k); setPicked(null); setAll(false); setMore(false); }}
        style={{ paddingBottom: 0 }}
      />

      {tab === SHORTS ? (
        <>
          {search}
          {shortFilms.length ? null : <Text style={[s.none, { color: colors.inkSecondary }]}>{t('Nothing matches that search.')}</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 }}>
            {shortFilms.slice(0, shortsShown).map((v) => <Short key={v.id} v={v} w={shortW} />)}
          </View>
          {shortFilms.length > shortsShown ? <GroupColumns cols={1}><LineRow title={t('Show more')} value={String(shortFilms.length - shortsShown)} chevron="down" onPress={() => setShortsShown((n) => n + SHORTS_PAGE)} /></GroupColumns> : null}
        </>
      ) : (
        <>
          {big ? bigFilm(big) : null}
          {search}
          {!films.length ? <Text style={[s.none, { color: colors.inkSecondary }]}>{t('Nothing matches that search.')}</Text> : null}
          <GroupColumns cols={wide ? (inner >= 1100 ? 3 : 2) : 1}>{rows.map(line)}</GroupColumns>
          {rest.length > rows.length ? <GroupColumns cols={1}><LineRow title={t('Show all')} value={String(rest.length)} chevron="down" onPress={() => setAll(true)} /></GroupColumns> : null}
        </>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 }}>
        <Text style={{ flexShrink: 1, color: colors.inkSecondary, fontSize: 15, lineHeight: 21 }}>{t('{0} reviews, {1} shorts', { 0: videos.length, 1: shorts.length })}. {t('Self-funded, honest, and scored.')}</Text>
        <PressableBounce scaleTo={0.96} onPress={() => openExternalUrl('https://www.youtube.com/@TheUnchartedItinerary?sub_confirmation=1')} style={s.link} accessibilityRole="link" accessibilityLabel={t('Subscribe on YouTube')}>
          <Ionicons name="logo-youtube" size={22} color="#DC2626" />
          <Text style={{ color: teal, fontWeight: '800', fontSize: 16.5 }}>{t('Subscribe')}</Text>
        </PressableBounce>
      </View>
    </ScrollView>
    <LaptopTop lap={lap} bg="#000000">
      {!topFilm ? null : chosen ? <YouTubeFrame key={chosen.id} id={youtubeId(chosen.url) as string} /> : (
        <PressableBounce key={topFilm.id} scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={() => play(topFilm)} accessibilityRole="button" accessibilityLabel={`${t('Play')}. ${topFilm.title}`}>
          <Image source={{ uri: topFilm.thumbnail || topFilm.fallbackThumbnail }} placeholder={topFilm.fallbackThumbnail ? { uri: topFilm.fallbackThumbnail } : undefined} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <View style={{ position: 'absolute', left: 16, bottom: 14 }}><Ionicons name="play-circle" size={54} color="#DC2626" /></View>
        </PressableBounce>
      )}
    </LaptopTop>
    </>
  );
}

function Short({ v, w }: { v: VideoItem; w: number }) {
  const router = useRouter();
  const { hotels } = useStayOdds();
  const { colors, isDark } = useThemeColors();
  const orange = useDeepOrange();
  // the hotel in this Short and its score, one tap to its page (Oliver 5 Dec)
  const h = useMemo(() => hotelsInVideo(v, hotels)[0], [v, hotels]);
  const odds = h ? computeStayOdds(h).greatStayOdds : null;
  return (
    <View style={{ width: w }}>
      <InlineVideo url={v.url} thumbnail={v.thumbnail || v.fallbackThumbnail} aspect={9 / 16} style={{ borderRadius: 18 }} />
      <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.inkPrimary, marginTop: 7, lineHeight: 19 }} numberOfLines={4}>{v.title}</Text>
      {h ? (
        <PressableBounce
          scaleTo={0.97}
          onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${h.name}${odds != null ? `, StayOdds ${odds} percent` : ''}. Open hotel`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, minHeight: 44, backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderRadius: 13, paddingHorizontal: 10, paddingVertical: 6 }}
        >
          {odds != null ? <Text style={{ color: orange, fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{odds}%</Text> : null}
          <Text style={{ color: colors.inkPrimary, fontSize: 13.5, lineHeight: 17, fontWeight: '700', flex: 1 }} numberOfLines={3} maxFontSizeMultiplier={1.4}>{h.name.split(',')[0]}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.inkSecondary} />
        </PressableBounce>
      ) : null}
    </View>
  );
}

function fmtDate(d: string) {
  const dt = new Date(`${d.slice(0, 10)}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const s = StyleSheet.create({
  player: { width: '100%', aspectRatio: 16 / 9, borderRadius: 22, overflow: 'hidden', backgroundColor: '#000000' },
  title: { fontSize: 21, fontWeight: '800', letterSpacing: -0.3, lineHeight: 27 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 84, paddingHorizontal: 12, paddingVertical: 10 },
  // the whole picture, always 16 by 9: the words on our thumbnails run to every edge
  thumb: { width: 116, aspectRatio: 16 / 9, borderRadius: 11, overflow: 'hidden', backgroundColor: '#1D1916' },
  dot: { position: 'absolute', right: 5, bottom: 5, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DC2626' },
  none: { textAlign: 'center', padding: 24, fontSize: 16 },
});

export default lazyTab(withSimple('watch', WatchScreen, SimpleWatch), undefined, undefined, 3500);
