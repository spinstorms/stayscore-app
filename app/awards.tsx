import { GuestPill, LaptopHotel, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Image } from '../components/SafeImage';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { BrandPlate } from '../components/BrandPlate';
import { FullTop, Group, LineRow } from '../components/FullPage';
import { PressableBounce } from '../components/Motion';
import { FullFrame, useDeepOrange, useRoom, useTeal } from '../components/SmallPageParts';
import { lightImpact } from '../lib/haptics';
import { useAdaptiveLayout } from '../lib/layout';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
// a bundled photo of the hotel's country shows at once, and stays if the hotel's own photo can't load (Oliver 22 Dec: on
// mobile data the Award Lists had empty photo boxes)
import { regionalPhotoForHotel, regionalPhotoForPlace } from '../lib/regionalPhotos';
import {
  AWARD_LISTS,
  LALISTE_EXPLAINER,
  MICHELIN_EXPLAINER,
  TL_EXPLAINER,
  W50_EXPLAINER,
  awardList,
  bestStar,
  guestScore,
  laListeScore,
  tlRank,
  w50Rank,
  type AwardListId,
} from '../lib/awards';
import { loadGuestRanks } from '../lib/ranks';
import { withSimple } from '../components/SimplePages';
import { SimpleAwards } from '../components/SimplePagesMore';
import { t } from '../lib/i18n';
import { fmtNum } from '../lib/format';
import { useStayOdds } from '../lib/store';
import type { Hotel } from '../lib/types';
import { openMapFrom } from '../lib/openMap';
import { LogoGuide } from '../components/LogoGuide';
import { ScoreLogo } from '../components/ScoreLogo';
import { logoTier } from '../lib/scoreLogo';
import { useCollections } from '../lib/collections';
import { computeStayOdds } from '../lib/scoring';
import { AwardBanner, AwardMark } from '../components/AwardMark';
import { awardLook } from '../components/AwardFace';
import type { OfficialAward } from '../lib/types';

/** each list's award, for its logo and colours */
const LIST_AWARD: Record<AwardListId, OfficialAward> = {
  w50: { awardBody: "The World's 50 Best Hotels", label: 'No. 1' },
  tl100: { awardBody: "Travel + Leisure World's Best Awards", label: 'No. 1' },
  laliste: { awardBody: 'LaListe', label: 'LaListe' },
  michelin3: { awardBody: 'MICHELIN Guide', label: '3 MICHELIN Keys' },
  michelin2: { awardBody: 'MICHELIN Guide', label: '2 MICHELIN Keys' },
  michelin1: { awardBody: 'MICHELIN Guide', label: '1 MICHELIN Key' },
} as unknown as Record<AwardListId, OfficialAward>;

type OurList = 'top10' | 'gold' | 'ours';
type ListId = OurList | 'stars' | AwardListId;
const listFrom = (x?: string): ListId => (x === 'gold' || x === 'ours' || x === 'top10' || x === 'stars' ? x : AWARD_LISTS.find((l) => l.id === x)?.id ?? 'michelin3');
const STAR = (n: number) => ({ awardBody: 'MICHELIN Guide', label: `${n} MICHELIN Star${n > 1 ? 's' : ''}` }) as unknown as OfficialAward;
/** the best known first (Oliver, 28 Dec 2026: "I think we should put the other awards first, such as Michelin Keys") */
const ORDER: (AwardListId | 'stars')[] = ['michelin3', 'stars', 'w50', 'tl100', 'laliste', 'michelin2', 'michelin1'];

function AwardListsScreen() {
  const router = useRouter();
  // wide screens: two columns, bigger photos, so a list of 100 doesn't run as thin strips across an empty screen
  // (QA 12 Dec 2026)
  const { horizontalPadding } = useAdaptiveLayout();
  const [room, onRoom] = useRoom();
  const cols = room >= 760 ? 2 : 1;
  const cellW = Math.floor((Math.min(room, 1240) - horizontalPadding * 2 - 10 * (cols - 1)) / cols);
  const { isDark, colors } = useThemeColors();
  const orange = useDeepOrange();
  const teal = useTeal();
  const card = { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#EADDCD' };
  const ink = { color: colors.inkPrimary };
  const ink2 = { color: colors.inkSecondary };
  const params = useLocalSearchParams<{ list?: string }>();
  const { hotels } = useStayOdds();
  // our own three come last (Oliver, 28 Dec 2026: "it's a bit pretentious to have our awards at the top"). They are not the
  // same: Gold is a grade any hotel can earn; the Top 10 is our own ranking, for hotels with an expert award only, 1,000 reviews
  // on three sites, and guests set the order (scripts/build_top_lists.py on the website, since 11 Dec)
  const collections = useCollections();
  const [active, setActive] = useState<ListId>(listFrom(params.list));
  const navigation = useNavigation();
  const openGlobe = () => openMapFrom(navigation, active === 'stars' ? { awards: 'stars' } : active ? { scope: active } : {}, active ? `/awards?list=${active}` : '/awards');
  // a second link while the page is already open
  const [seen, setSeen] = useState(params.list);
  if (params.list !== seen) {
    setSeen(params.list);
    if (params.list) setActive(listFrom(params.list));
  }
  const def = AWARD_LISTS.find((l) => l.id === active);
  const ours = active === 'gold' || active === 'top10' || active === 'ours';
  const [dining, setDining] = useState<Record<string, { name: string; distinction: string }[] | undefined>>({});
  useEffect(() => {
    let on = true;
    loadGuestRanks().then((d) => { if (on && d?.extras) setDining(Object.fromEntries(Object.entries(d.extras).map(([id, x]) => [id, x.dining]))); });
    return () => { on = false; };
  }, []);
  const rows = useMemo(() => {
    if (active === 'stars') {
      return hotels
        .map((h) => ({ h, n: bestStar(h, dining)?.stars ?? 0, g: guestScore(h) ?? -1 }))
        .filter((x) => x.n)
        .sort((a, b) => b.n - a.n || b.g - a.g || a.h.name.localeCompare(b.h.name))
        .map((x) => x.h);
    }
    if (active === 'top10') {
      const byId = new Map(hotels.map((h) => [h.id, h]));
      const ten = (collections.find((c) => c.slug === 'top-10')?.ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Hotel[];
      const pct = new Map(ten.map((h) => [h.id, computeStayOdds(h).guest100 ?? 0]));
      return ten.map((h, i) => ({ h, i })).sort((a, b) => pct.get(b.h.id)! - pct.get(a.h.id)! || a.i - b.i).map((x) => x.h);
    }
    if (active !== 'gold' && active !== 'ours') return awardList(hotels, active);
    // the highest score, then the most reviews; a hotel that is Gold and Recommended is in both lists
    return hotels
      .map((h) => ({ h, v: computeStayOdds(h).greatStayOdds ?? 0 }))
      .filter((x) => { const k = logoTier(x.v, x.h); return k === 'goldOurs' || k === active; })
      .sort((a, b) => b.v - a.v || (b.h.verifiedGuest?.licensed?.reviewCount ?? 0) - (a.h.verifiedGuest?.licensed?.reviewCount ?? 0))
      .map((x) => x.h);
  }, [hotels, active, collections, dining]);
  const explainer =
    active === 'w50'
      ? W50_EXPLAINER
      : active === 'tl100'
        ? TL_EXPLAINER
        : active === 'laliste'
          ? LALISTE_EXPLAINER
          : MICHELIN_EXPLAINER;

  // half folded like a laptop: the first hotel stands in the top half, and the list goes on from the second
  const lap = useLaptop({ off: !rows.length });
  const skip = lap.on ? 1 : 0;
  const best = rows[0];
  const bestG = best && (active === 'laliste' ? laListeScore(best) : active === 'top10' ? computeStayOdds(best).guest100 : ours ? null : guestScore(best));
  const look = awardLook(LIST_AWARD[ours || active === 'stars' ? 'michelin3' : (active as AwardListId)]);
  const renderItem = ({ item, index }: { item: Hotel; index: number }) => {
    const odds = computeStayOdds(item).greatStayOdds;
    const g = active === 'top10' ? computeStayOdds(item).guest100 : ours ? odds : guestScore(item);
    const ll = active === 'laliste' ? laListeScore(item) : null;
    const star = active === 'stars' ? bestStar(item, dining) : null;
    const rankNum = active === 'w50' ? w50Rank(item) : active === 'tl100' ? tlRank(item) : index + 1 + skip;
    return (
      <PressableBounce scaleTo={0.98} wrapStyle={{ width: cellW }} accessibilityRole="button" style={[styles.row, card]} onPress={() => { lightImpact(); router.push({ pathname: '/hotel/[id]', params: { id: item.id } }); }}>
        {ours ? (
          <Text style={[styles.rank, { color: orange }]} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit>{rankNum}</Text>
        ) : star ? null : (
          <View style={{ minWidth: 38, minHeight: 38, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: look.bg === '#FFFFFF' ? '#C8102E' : look.bg, backgroundImage: look.bg2, experimental_backgroundImage: look.bg2 } as object}>
            <Text style={{ color: look.bg === '#FFFFFF' ? '#FFFFFF' : look.ink, fontSize: 17, fontWeight: '800' }} maxFontSizeMultiplier={1.1} numberOfLines={1}>{rankNum}</Text>
          </View>
        )}
        <Image source={resolveHotelPhotoSource(item.id, item.thumbnail)} placeholder={regionalPhotoForHotel(item.id) ?? regionalPhotoForPlace(item.country)} placeholderContentFit="cover" style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
        <View style={styles.rowBody}>
          <Text style={[styles.name, ink]}>{item.name}</Text>
          <Text style={[styles.meta, ink2]}>{[item.location, item.country].filter(Boolean).join(', ')}</Text>
          {star ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 3, marginTop: 5 }}>
              <AwardMark award={STAR(star.stars)} height={26} words={<Text style={[styles.meta, ink]}>{STAR(star.stars).label}</Text>} />
              <Text style={[styles.meta, ink, { fontWeight: '700', flexShrink: 1 }]}>{star.name}</Text>
            </View>
          ) : null}
          <BrandPlate brand={item.brand} hotelId={item.id} height={15} maxWidth={84} style={{ marginTop: 4 }} />
        </View>
        <View style={styles.scoreBox}>
          <ScoreLogo tier={logoTier(odds, item)} size={30} specialOnly />
          <Text style={[styles.score, { color: active === 'top10' ? (isDark ? '#4CC79E' : '#0F7A5C') : orange }]} maxFontSizeMultiplier={1.3}>{active === 'laliste' && ll != null ? ll : g != null ? `${Math.round(g)}%` : '—'}</Text>
          <Text style={[styles.scoreLbl, ink2]} maxFontSizeMultiplier={1.3}>{active === 'laliste' && ll != null ? 'LA LISTE' : ours && active !== 'top10' ? 'StayOdds' : g != null ? t('guests') : t('No score yet')}</Text>
        </View>
      </PressableBounce>
    );
  };

  const header = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      <FullTop
        page="brands"
        title="Awards"
        tabs={[
          ...ORDER.map((id) => {
            if (id === 'stars') return { k: 'stars' as const, n: t('Stars'), mark: <AwardMark award={STAR(1)} height={28} /> };
            const l = AWARD_LISTS.find((y) => y.id === id)!;
            return { k: l.id, n: l.id === 'w50' ? "World's 50 Best" : l.short, markOnly: l.id === 'laliste' || l.id === 'tl100', mark: <AwardMark award={LIST_AWARD[l.id]} height={28} words={l.id === 'laliste' || l.id === 'tl100' ? <Text style={{ fontSize: 16, fontWeight: '700', color: active === l.id ? '#FFFFFF' : colors.inkPrimary }}>{l.short}</Text> : null} /> };
          }),
          { k: 'top10' as const, n: t('Top 10'), mark: <ScoreLogo tier="plain" size={26} /> }, { k: 'gold' as const, n: t('StayOdds Gold'), mark: <ScoreLogo tier="gold" size={26} /> }, { k: 'ours' as const, n: t('Recommended'), mark: <ScoreLogo tier="ours" size={26} /> },
        ]}
        value={active}
        onChange={setActive}
        edge={horizontalPadding}
        style={{ paddingBottom: 0 }}
      />
      {active === 'top10' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, borderRadius: 24, padding: 20, backgroundColor: '#E8501A' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 70, lineHeight: 78, fontWeight: '900', letterSpacing: -4 }} maxFontSizeMultiplier={1.1}>10</Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.3}>{t('StayOdds Top 10')}</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 23, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{t('The ten best of StayOdds Gold')}</Text>
          </View>
        </View>
      ) : active === 'stars' ? (
        <AwardBanner award={STAR(3)} title={t('MICHELIN-starred restaurants')} sub={t('{0} hotels with a starred restaurant inside', { 0: rows.length })} />
      ) : def ? <AwardBanner key={active} award={LIST_AWARD[def.id]} title={def.title} sub={def.note(rows.length)} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, borderRadius: 24, padding: 20, backgroundColor: active === 'ours' ? '#E8501A' : '#1B2A5E' }}>
          <View style={active === 'ours' ? { borderRadius: 22, borderWidth: 2, borderColor: '#FFFFFF' } : null}><ScoreLogo tier={active === 'ours' ? 'ours' : 'gold'} size={84} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: active === 'ours' ? '#FFFFFF' : '#F2D492', fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.3}>{t(active === 'ours' ? 'StayOdds Recommended' : 'StayOdds Gold')}</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '500' }} maxFontSizeMultiplier={1.3}>{t(active === 'ours' ? '{0} hotels we stayed in ourselves and recommend' : '{0} hotels have earned it', { 0: rows.length })}</Text>
          </View>
        </View>
      )}
      {!ours ? <Group>
        <LineRow icon="globe-outline" title={t('Explore these hotels on 3D Globe')} onPress={openGlobe} />
      </Group> : null}
    </View>
  );

  const footer = active === 'top10' ? <TopTenGuide isDark={isDark} /> : ours ? <View style={{ marginTop: 10 }}><LogoGuide isDark={isDark} /></View> : active === 'stars' ? undefined : (
    <View style={[styles.about, card]}>
      <Text style={[styles.aboutTitle, ink]}>{explainer.title}</Text>
      <Text style={[styles.aboutBody, ink2]}>{explainer.body}</Text>
      {'levels' in explainer
        ? (explainer as typeof MICHELIN_EXPLAINER).levels.map((l) => (
            <Text key={l} style={[styles.aboutBullet, ink]}>
              • {l}
            </Text>
          ))
        : null}
      {'footer' in explainer ? <Text style={[styles.aboutBody, ink2]}>{(explainer as typeof MICHELIN_EXPLAINER).footer}</Text> : null}
      <PressableBounce wrapStyle={{ alignSelf: 'flex-start' }} accessibilityRole="link" onPress={() => openExternalUrl(explainer.sourceUrl)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: teal, fontSize: 16, fontWeight: '800' }}>{t('Source')} ↗</Text>
      </PressableBounce>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }} onLayout={onRoom}>
      <FullFrame />
      <FlatList
        style={lap.body}
        contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 8, paddingBottom: 44, width: '100%', maxWidth: 1240, alignSelf: 'center' }}
        data={skip ? rows.slice(1) : rows}
        keyExtractor={(h) => h.id}
        renderItem={renderItem}
        key={`cols-${cols}`}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        initialNumToRender={12}
      />
      <LaptopTop lap={lap}>{best ? <LaptopHotel h={best} line={[`${t('No.')} ${(active === 'w50' ? w50Rank(best) : active === 'tl100' ? tlRank(best) : null) ?? 1}`, best.location, best.country].filter(Boolean).join(' · ')} score={bestG != null ? <GuestPill value={active === 'laliste' ? `${bestG}` : `${Math.round(bestG)}%`} plain={active === 'laliste'} /> : undefined} /> : null}</LaptopTop>
    </View>
  );
}

const TOP_STEPS: [string, string][] = [
  ['1', 'expert award: a MICHELIN Key, Forbes Five-Star or World\'s 50 Best'],
  ['1,000', 'guest reviews or more, on at least three sites'],
  ['10', 'best by our score, in the order guests rate them'],
];
/** how the Top 10 is chosen, and what makes it different from Gold (Oliver, 28 Dec 2026: "I think we need to clarify it") */
function TopTenGuide({ isDark }: { isDark: boolean }) {
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  return (
    <View style={{ marginTop: 10, borderRadius: 22, padding: 18, gap: 16, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }}>
      <Text style={{ color: ink, fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 }} maxFontSizeMultiplier={1.3}>{t('How the ten are chosen')}</Text>
      {TOP_STEPS.map(([big, words]) => (
        <View key={big} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Text style={{ width: 82, color: isDark ? '#FF8B5E' : '#E8501A', fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.8 }} numberOfLines={1} maxFontSizeMultiplier={1.1}>{big === '1,000' ? fmtNum(1000) : big}</Text>
          <Text style={{ flex: 1, color: ink, fontSize: 16, lineHeight: 21, fontWeight: '500' }} maxFontSizeMultiplier={1.3}>{t(words)}</Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, padding: 14, backgroundColor: '#1B2A5E' }}>
        <ScoreLogo tier="gold" size={48} />
        <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{t('All ten come from StayOdds Gold: hotels with an expert award, lots of reviews and 97% or more.')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 20, padding: 11, marginBottom: 10, borderWidth: StyleSheet.hairlineWidth },
  rank: { width: 34, textAlign: 'center', fontSize: 18, fontWeight: '800' },
  thumb: { width: 84, height: 84, borderRadius: 14 },
  rowBody: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 16.5, lineHeight: 21, fontWeight: '700' },
  meta: { fontSize: 14, lineHeight: 18 },
  scoreBox: { alignItems: 'flex-end', maxWidth: 84 },
  score: { fontSize: 21, fontWeight: '800', letterSpacing: -0.5 },
  scoreLbl: { fontSize: 13, fontWeight: '600', textAlign: 'right' },
  about: { marginTop: 10, borderRadius: 20, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  aboutTitle: { fontSize: 18, fontWeight: '800', marginBottom: 6 },
  aboutBody: { fontSize: 15, lineHeight: 21, marginBottom: 6 },
  aboutBullet: { fontSize: 15, lineHeight: 21, marginBottom: 2 },
});

export default withSimple('brands', AwardListsScreen, SimpleAwards, (p) => p.list ?? '', true);
