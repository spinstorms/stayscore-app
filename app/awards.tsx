import { Image } from '../components/SafeImage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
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
  guestScore,
  laListeScore,
  tlRank,
  w50Rank,
  type AwardListId,
} from '../lib/awards';
import { withSimple } from '../components/SimplePages';
import { SimpleAwards } from '../components/SimplePagesMore';
import { t } from '../lib/i18n';
import { useStayOdds } from '../lib/store';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';
import { LogoGuide } from '../components/LogoGuide';
import { ScoreLogo } from '../components/ScoreLogo';
import { logoTier } from '../lib/scoreLogo';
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
  // our own award comes first (Oliver, 28 Dec 2026: "Always give preference to mine")
  const [active, setActive] = useState<AwardListId | 'gold'>(AWARD_LISTS.find((l) => l.id === params.list)?.id ?? 'gold');
  // a second link while the page is already open
  const [seen, setSeen] = useState(params.list);
  if (params.list !== seen) {
    setSeen(params.list);
    const l = AWARD_LISTS.find((x) => x.id === params.list);
    if (l || params.list === 'gold') setActive(l?.id ?? 'gold');
  }
  const def = AWARD_LISTS.find((l) => l.id === active);
  const rows = useMemo(() => {
    if (active !== 'gold') return awardList(hotels, active);
    // where we stayed first, then the highest score, then the most reviews
    return hotels
      .map((h) => ({ h, v: computeStayOdds(h).greatStayOdds ?? 0 }))
      .filter((x) => logoTier(x.v, x.h) !== 'plain')
      .sort((a, b) => Number(!!b.h.visitedByUs) - Number(!!a.h.visitedByUs) || b.v - a.v || (b.h.verifiedGuest?.licensed?.reviewCount ?? 0) - (a.h.verifiedGuest?.licensed?.reviewCount ?? 0))
      .map((x) => x.h);
  }, [hotels, active]);
  const explainer =
    active === 'w50'
      ? W50_EXPLAINER
      : active === 'tl100'
        ? TL_EXPLAINER
        : active === 'laliste'
          ? LALISTE_EXPLAINER
          : MICHELIN_EXPLAINER;

  const look = awardLook(LIST_AWARD[active === 'gold' ? 'w50' : active]);
  const renderItem = ({ item, index }: { item: Hotel; index: number }) => {
    const odds = computeStayOdds(item).greatStayOdds;
    const g = active === 'gold' ? odds : guestScore(item);
    const ll = active === 'laliste' ? laListeScore(item) : null;
    const rankNum = active === 'w50' ? w50Rank(item) : active === 'tl100' ? tlRank(item) : index + 1;
    return (
      <PressableBounce scaleTo={0.98} wrapStyle={{ width: cellW }} accessibilityRole="button" style={[styles.row, card]} onPress={() => { lightImpact(); router.push({ pathname: '/hotel/[id]', params: { id: item.id } }); }}>
        {active === 'gold' ? (
          <Text style={[styles.rank, { color: orange }]} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit>{rankNum}</Text>
        ) : (
          <View style={{ minWidth: 38, minHeight: 38, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: look.bg === '#FFFFFF' ? '#C8102E' : look.bg, backgroundImage: look.bg2, experimental_backgroundImage: look.bg2 } as object}>
            <Text style={{ color: look.bg === '#FFFFFF' ? '#FFFFFF' : look.ink, fontSize: 17, fontWeight: '800' }} maxFontSizeMultiplier={1.1} numberOfLines={1}>{rankNum}</Text>
          </View>
        )}
        <Image source={resolveHotelPhotoSource(item.id, item.thumbnail)} placeholder={regionalPhotoForHotel(item.id) ?? regionalPhotoForPlace(item.country)} placeholderContentFit="cover" style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
        <View style={styles.rowBody}>
          <Text style={[styles.name, ink]}>{item.name}</Text>
          <Text style={[styles.meta, ink2]}>{[item.location, item.country].filter(Boolean).join(', ')}</Text>
          <BrandPlate brand={item.brand} hotelId={item.id} height={15} maxWidth={84} style={{ marginTop: 4 }} />
        </View>
        <View style={styles.scoreBox}>
          <ScoreLogo tier={logoTier(odds, item)} size={30} specialOnly />
          <Text style={[styles.score, { color: orange }]} maxFontSizeMultiplier={1.3}>{active === 'laliste' && ll != null ? ll : g != null ? `${Math.round(g)}%` : '—'}</Text>
          <Text style={[styles.scoreLbl, ink2]} maxFontSizeMultiplier={1.3}>{active === 'laliste' && ll != null ? 'LA LISTE' : active === 'gold' ? 'StayOdds' : g != null ? t('guests') : t('No score yet')}</Text>
        </View>
      </PressableBounce>
    );
  };

  const header = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      <FullTop
        page="brands"
        title="Awards"
        tabs={[{ k: 'gold' as const, n: t('StayOdds Gold'), mark: <ScoreLogo tier="gold" size={26} /> }, ...AWARD_LISTS.map((l) => ({ k: l.id, n: l.id === 'w50' ? "World's 50 Best" : l.short, markOnly: l.id === 'laliste' || l.id === 'tl100', mark: <AwardMark award={LIST_AWARD[l.id]} height={28} words={l.id === 'laliste' || l.id === 'tl100' ? <Text style={{ fontSize: 16, fontWeight: '700', color: active === l.id ? '#FFFFFF' : colors.inkPrimary }}>{l.short}</Text> : null} /> }))]}
        value={active}
        onChange={setActive}
        edge={horizontalPadding}
        style={{ paddingBottom: 0 }}
      />
      {def ? <AwardBanner key={active} award={LIST_AWARD[def.id]} title={def.title} sub={def.note(rows.length)} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, borderRadius: 24, padding: 20, backgroundColor: '#1B2A5E' }}>
          <ScoreLogo tier="gold" size={84} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#F2D492', fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.3}>{t('StayOdds Gold')}</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '500' }} maxFontSizeMultiplier={1.3}>{t('{0} hotels, with the ones we stayed at first', { 0: rows.length })}</Text>
          </View>
        </View>
      )}
      {active !== 'gold' ? <Group>
        <LineRow icon="globe-outline" title={t('Explore these hotels on 3D Globe')} onPress={() => router.push(routes.map(active) as never)} />
      </Group> : null}
    </View>
  );

  const footer = active === 'gold' ? <View style={{ marginTop: 10 }}><LogoGuide isDark={isDark} /></View> : (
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
        contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 8, paddingBottom: 44, width: '100%', maxWidth: 1240, alignSelf: 'center' }}
        data={rows}
        keyExtractor={(h) => h.id}
        renderItem={renderItem}
        key={`cols-${cols}`}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        initialNumToRender={12}
      />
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
