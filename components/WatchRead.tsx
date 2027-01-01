import React, { useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { openExternalUrl } from '../lib/api';
import { awardListHref, awardListIdOf, awardShortLabel } from '../lib/awards';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { isScoreUnverified } from '../lib/scoring';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import type { EditorialRating, LinkedYoutubeReview, OfficialAward } from '../lib/types';
import { Pic } from './HotelPhotoWall';
import { shade } from '../lib/palette';
import { AwardFace, awardLook } from './AwardFace';
import { AwardMark } from './AwardMark';
import type { SectionColors } from './HotelSections';
import { PressableBounce } from './Motion';
import { youtubeId } from './video/youtube';
import { ScoreLogo } from './ScoreLogo';
import { TIER_NAME, type LogoTier } from '../lib/scoreLogo';

/**
 * Critics, films, guests and awards as a wall of scores (Oliver, 28 Dec 2026: "I actually like option B with a score ... Always
 * give preference to mine"). One colour, one meaning, the same all over the app: orange is StayOdds and our own stay, green is
 * guests, near-black is a critic (written or filmed), an award wears its owner's colours (AwardFace.tsx), white is words only.
 */
const ORANGE = '#E8501A';
const INK = '#0F2B33';
const DARK = 'linear-gradient(to bottom, rgba(10,8,7,0) 30%, rgba(10,8,7,0.88) 100%)';

interface Film { /** our own film */ ours?: boolean; id: string; url: string; name: string; line?: string; score?: string }
interface Page { name: string; line?: string; score?: string; url?: string }

const words = (x?: string | null) => { const s = x || ''; const i = s.indexOf(':'); return (i >= 0 ? s.slice(i + 1) : s).toLowerCase().replace(/[^a-z0-9]+/g, ''); };
const shortName = (n: string) => n.replace(/\s*\(@.*?\)/, '').replace(/^The Flip-Flop/, 'Flip-Flop').replace(/^Walker Hotel Index \((.+)\)$/, '$1');
const scoreOf = (raw?: string | null) => raw?.match(/^\s*([\d.]+\/\d+)/)?.[1];
/** what the reviewer said, without our own labels and without the score, which is shown big */
function lineOf(x?: string | null): string | undefined {
  const film = x?.match(/^Video:\s*"(.+)"\s*$/)?.[1];
  const s = (film ?? x ?? '')
    .replace(/\s*\(as listed by isthewaterfree\.com\)/gi, '')
    .replace(/^Verified [^:]*:\s*[\d.]+\/\d+\s*(\([\d.]+\/100\))?\s*[\u2014\u2013•-]?\s*/i, '')
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s*•\s*/g, ' · ')
    .trim();
  return s && !/^review\.?$/i.test(s) ? s : undefined;
}

export function splitReviews(eds: EditorialRating[], yts: LinkedYoutubeReview[], ours?: { url: string; score?: string } | null): { films: Film[]; pages: Page[] } {
  const films: Film[] = [];
  const pages: Page[] = [];
  const ourId = youtubeId(ours?.url);
  if (ours && ourId) films.push({ ours: true, id: ourId, url: ours.url, name: 'The Uncharted Itinerary', line: t('Our filmed stay'), score: ours.score });
  const add = (id: string, f: Omit<Film, 'id'>) => {
    const had = films.find((x) => x.id === id);
    if (had) {
      had.score ??= f.score;
      had.line ??= f.line;
    } else films.push({ id, ...f });
  };
  for (const y of yts) {
    const id = youtubeId(y.sourceUrl);
    const line = isScoreUnverified(y) ? t('Score unverified') : lineOf(y.takeaway);
    if (id) add(id, { url: y.sourceUrl, name: shortName(y.creatorName), line });
    else pages.push({ name: shortName(y.creatorName), line, url: y.sourceUrl });
  }
  for (const e of eds) {
    const bad = isScoreUnverified(e);
    const score = bad ? undefined : scoreOf(e.rawScore) ?? (e.normalized100 != null ? `${e.normalized100}/100` : undefined);
    const line = bad ? t('Score unverified') : lineOf(e.takeaway);
    const id = youtubeId(e.sourceUrl);
    if (id) {
      add(id, { url: e.sourceUrl, name: shortName(e.sourceName), line, score });
      continue;
    }
    // a creator's own table of scores says the same as their film: the score goes on the film
    const mine = words(e.takeaway);
    const y = mine.length >= 12 ? yts.find((x) => { const v = words(x.takeaway); return v.length >= 12 && (v.includes(mine) || mine.includes(v)); }) : undefined;
    const film = y ? films.find((x) => x.id === youtubeId(y.sourceUrl)) : undefined;
    if (film) film.score ??= score;
    else pages.push({ name: shortName(e.sourceName), line, score, url: e.sourceUrl && !/isthewaterfree\.com/i.test(e.sourceUrl) ? e.sourceUrl : undefined });
  }
  return { films, pages };
}

/** "24/25" as a big number and a small "/25" */
function Big({ score, size, color }: { score: string; size: number; color: string }) {
  const [a, b] = score.split('/');
  return (
    <Text style={{ color, fontSize: size, lineHeight: size * 1.08, fontWeight: HEAVY, letterSpacing: -size / 22 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.15}>
      {a}
      {b ? <Text style={{ color, fontSize: size * 0.42, letterSpacing: 0 }}>{`/${b}`}</Text> : null}
    </Text>
  );
}

interface Tile { key: string; span: 1 | 2; bg: string; /** a gradient over it */ bg2?: string; say: string; go?: () => void; body: React.ReactNode }

/** fills each line: a tile that would leave a hole beside it takes the hole */
function pack(tiles: Tile[], cols: number): (Tile & { w: number })[][] {
  const rows: (Tile & { w: number })[][] = [];
  let row: (Tile & { w: number })[] = [];
  let used = 0;
  const close = () => {
    if (row.length) { row[row.length - 1].w += cols - used; rows.push(row); }
    row = []; used = 0;
  };
  tiles.forEach((x) => {
    if (used + x.span > cols) close();
    row.push({ ...x, w: x.span });
    used += x.span;
    if (used === cols) close();
  });
  close();
  return rows;
}

function FilmPhoto({ f, h, big }: { f: Film; h: number; big?: boolean }) {
  return (
    <PressableBounce scaleTo={0.97} accessibilityRole="button" accessibilityLabel={[t('Watch'), f.name, f.line].filter(Boolean).join(', ')} onPress={() => { lightImpact(); void openExternalUrl(f.url); }} style={{ height: h, borderRadius: 24, overflow: 'hidden', backgroundColor: '#2A2420' }}>
      <Pic photo={{ source: { uri: `https://i.ytimg.com/vi/${f.id}/hq720.jpg` }, backup: { uri: `https://i.ytimg.com/vi/${f.id}/hqdefault.jpg` } }} shade={false} />
      <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, { backgroundImage: DARK, experimental_backgroundImage: DARK } as object]} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: 12, width: big ? 46 : 38, height: big ? 46 : 38, borderRadius: 23, backgroundColor: '#DA1F26', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="play" size={big ? 23 : 19} color="#FFFFFF" />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
        <Text style={{ color: '#FFFFFF', fontSize: big ? 21 : 16.5, fontWeight: STRONG }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{f.name}</Text>
        {f.line ? <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: big ? 16 : 14, lineHeight: big ? 21 : 18, fontWeight: '500' }} numberOfLines={big ? 2 : 3} maxFontSizeMultiplier={1.2}>{f.line}</Text> : null}
      </View>
    </PressableBounce>
  );
}

/** our own logo, on our own numbers (Oliver, 28 Dec 2026: "If we got logos for everyone else, then why wouldn't we have our own") */
function OurMark({ size, color, tier = 'plain' }: { tier?: LogoTier; size: number; /** the name beside it; none: the logo alone */ color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessible={false}>
      <ScoreLogo tier={tier} size={tier === 'plain' ? size : size * 1.3} />
      {color ? <Text style={{ color, fontSize: size * 0.62, fontWeight: HEAVY, letterSpacing: -0.5 }} maxFontSizeMultiplier={1.1}>StayOdds<Text style={{ color: ORANGE }}>.</Text></Text> : null}
    </View>
  );
}

/** the StayOdds score and what it is made of */
export interface WallScore { value: number; tier: LogoTier; parts: { name: string; value: number; weight: number; color: string }[]; /** the figures behind it, opened by a tap */ why?: React.ReactNode; /** what pulled it down: "Critics 88%" */ held?: string }

/** beside the award's own logo: "No. 2", "98.5", "Five-Star"; nothing beside MICHELIN's Keys, which are drawn */
function briefAward(a: OfficialAward): string {
  const label = String(a.label || '');
  if (/^[123] MICHELIN (Key|Star)/i.test(label)) return '';
  return label.match(/No\.\s*\d+/i)?.[0] ?? label.match(/([\d.]+)\/100/)?.[1] ?? label.replace(/^forbes\s+/i, '');
}

/** the number one thing on the page (Oliver, 28 Dec 2026: "surely it should say 97% ... that should be the number 1 at the top") */
function ScoreFace({ s, awards, wide, open, c }: { s: WallScore; /** named beside the score: with "Why?" open their own boxes are off the screen (Oliver, 1 Jan 2027) */ awards: OfficialAward[]; wide: boolean; open: boolean; c: SectionColors }) {
  const size = wide ? 104 : 84;
  // a long line of awards goes under both halves: beside the bars it squeezed "Critics" down to nothing (iPad, 1 Jan 2027)
  const under = wide && awards.length > 2;
  const named = awards.length ? (
          <View style={{ flexDirection: awards.length > 2 ? 'row' : 'column', flexWrap: 'wrap', columnGap: 14, rowGap: 8, marginTop: 12 }}>
            {awards.map((a, i) => {
              // one or two are named in full; with more, the logo says whose it is and only the place stands beside it
              const say = awards.length > 2 ? briefAward(a) : awardShortLabel(a);
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <AwardMark award={a} height={30} words={say === awardShortLabel(a) ? <Ionicons name="trophy" size={20} color="#C08A1E" /> : <Text style={{ color: c.ink, fontSize: 15, fontWeight: STRONG }}>{awardLook(a).logo?.name ?? a.awardBody}</Text>} />
                  {say ? <Text style={{ flexShrink: 1, color: c.ink, fontSize: 17, lineHeight: 22, fontWeight: STRONG }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{say}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null;
  return (
    <View>
    <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch', gap: wide ? 34 : 14 }}>
      <View style={wide ? { maxWidth: '56%' } : undefined}>
        <OurMark size={wide ? 42 : 38} color={c.ink} tier={s.tier} />
        <Text style={{ color: c.isDark ? '#FF7A3D' : ORANGE, fontSize: size, lineHeight: size * 1.06, fontWeight: HEAVY, letterSpacing: -4 }} numberOfLines={1} maxFontSizeMultiplier={1.1}>{`${s.value}%`}</Text>
        <Text style={{ color: c.ink, fontSize: 19, lineHeight: 24, fontWeight: STRONG }} maxFontSizeMultiplier={1.2}>{t('likely to love your stay')}</Text>
        {s.tier !== 'plain' ? <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: STRONG, marginTop: 3 }} maxFontSizeMultiplier={1.2}>{t(TIER_NAME[s.tier])}</Text> : null}
        {under ? null : named}
      </View>
      <View style={{ flex: wide ? 1 : undefined, gap: 11 }}>
        {s.parts.map((p) => (
          <View key={p.name} style={{ gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ flex: 1, color: c.ink, fontSize: 16, fontWeight: STRONG }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{p.name}</Text>
              {s.parts.length > 1 ? <Text style={{ color: c.sub, fontSize: 13.5, fontWeight: '500' }} maxFontSizeMultiplier={1.2}>{t('{0}% of the score', { 0: p.weight })}</Text> : null}
              <Text style={{ color: c.ink, fontSize: 19, fontWeight: HEAVY }} maxFontSizeMultiplier={1.2}>{`${p.value}%`}</Text>
            </View>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: c.isDark ? '#3A322B' : '#F1E7D8', overflow: 'hidden' }}>
              <View style={{ height: 10, borderRadius: 5, width: `${Math.max(4, Math.min(100, p.value))}%`, backgroundColor: p.color }} />
            </View>
          </View>
        ))}
        {s.held ? (
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: shade('care', c.isDark).bg }}>
            <Ionicons name="trending-down" size={20} color={shade('care', c.isDark).ink} />
            <Text style={{ flexShrink: 1, fontSize: 16, lineHeight: 21, fontWeight: '800', color: shade('care', c.isDark).ink }} maxFontSizeMultiplier={1.25}>{t('Held back by: {0}', { 0: s.held })}</Text>
          </View>
        ) : null}
        {s.why ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.isDark ? '#FF8B5E' : '#C2410C' }} maxFontSizeMultiplier={1.25}>{t('Why {0}%?', { 0: s.value })}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.isDark ? '#FF8B5E' : '#C2410C'} />
          </View>
        ) : null}
      </View>
    </View>
    {under ? named : null}
    </View>
  );
}

export interface WallSite { name: string; rating: number; url?: string }

export function WatchRead({ score, films, pages, awards, oursSub, sites, guest100, guestCount, guests, bring, c, startWhy = false }: { /** the score was tapped: what is behind it is open already */ startWhy?: boolean; /** scrolls the page so that what stands at this height of the window comes to the top */ bring?: (windowY: number) => void; /** only where the page has no score of its own above */ score?: WallScore; films: Film[]; pages: Page[]; awards: OfficialAward[]; /** "Rooms 5/5 \u00b7 Food 5/5" under our own score */ oursSub?: string; sites: WallSite[]; guest100?: number | null; guestCount?: string; /** the guest scores in full, folded away under the wall */ guests?: React.ReactNode; c: SectionColors }) {
  const [w, setW] = useState(0);
  const [open, setOpen] = useState(false);
  const [whyOpen, setWhyOpen] = useState(startWhy);
  const guestRow = useRef<React.ComponentRef<typeof View>>(null);
  // the details open right under the green box, and the page moves up so they are in sight (Oliver, 28 Dec 2026, Amanpuri: they
  // opened below every other box, so the button seemed to do nothing)
  const showGuests = () => {
    if (!open) setTimeout(() => guestRow.current?.measureInWindow((_x, y) => bring?.(y)), 90);
    setOpen(!open);
  };
  if (!score && !films.length && !pages.length && !awards.length) return null;
  // nothing but guests: their scores are open from the start
  const only = !films.length && !pages.length && !awards.length;
  const cols = w >= 620 ? 4 : 2;
  const gap = 12;
  const unit = (w - gap * (cols - 1)) / cols;
  const wide = cols === 4;
  const num = wide ? 52 : 44;
  const name = (x: string, color = '#FFFFFF') => <Text style={{ color, fontSize: 18, lineHeight: 23, fontWeight: STRONG }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{x}</Text>;
  const small = (x: string, color = 'rgba(255,255,255,0.94)', lines?: number) => <Text style={{ color, fontSize: 15, lineHeight: 20, fontWeight: '500' }} numberOfLines={lines} maxFontSizeMultiplier={1.25}>{x}</Text>;
  const openUrl = (u?: string) => (u ? () => void openExternalUrl(u) : undefined);

  const mine = films.find((f) => f.ours);
  const tiles: Tile[] = [
    // ours first, and the biggest (Oliver, 28 Dec 2026: "always give preference to mine")
    ...(mine?.score ? [{ key: 'ours', span: 2 as const, bg: ORANGE, say: [t('Our filmed stay'), mine.score, oursSub].filter(Boolean).join(', '), go: openUrl(mine.url), body: (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Big score={mine.score} size={wide ? 84 : 76} color="#FFFFFF" />
          <OurMark size={wide ? 46 : 40} />
        </View>
        <View>{name(t('Our filmed stay'))}{oursSub ? small(oursSub) : null}</View>
      </>
    ) }] : []),
    ...awards.map((a, i): Tile => {
      const list = awardListIdOf(a);
      const look = awardLook(a);
      const label = `${a.label}${a.year && !String(a.label).includes(String(a.year)) ? ` (${a.year})` : ''}`;
      return { key: `a${i}`, span: i === 0 || label.length > 26 ? 2 : 1, bg: look.bg, bg2: look.bg2, say: [label, a.awardBody].filter(Boolean).join(', '), go: list ? () => router.push(awardListHref(list) as never) : openUrl(a.sourceUrl), body: (
        <>
          <AwardFace a={a} lead={i === 0 || label.length > 26} wide={wide} />
        </>
      ) };
    }),
    ...(sites.length ? [{ key: 'guests', span: 2 as const, bg: shade('guests', c.isDark).bg, say: sites.map((s) => `${s.name} ${s.rating}`).join(', '), go: guests && !only ? showGuests : undefined, body: (
      <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 6 }}>
          {sites.map((s) => (
            <View key={s.name} style={{ flexGrow: 1 }}>
              <Text style={{ color: '#FFFFFF', fontSize: wide ? 44 : 34, lineHeight: wide ? 48 : 38, fontWeight: HEAVY, letterSpacing: -1.4 }} maxFontSizeMultiplier={1.1}>{s.rating}</Text>
              {small(s.name)}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>{name(guest100 != null ? t('{0}% from guests', { 0: guest100 }) : t('Guests'))}{guestCount ? small(guestCount) : null}</View>
          {guests && !only ? <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={22} color="#FFFFFF" /> : null}
        </View>
      </>
    ) }] : []),
    ...films.filter((f) => !f.ours && f.score).map((f): Tile => ({ key: f.id, span: 1, bg: shade('critics', c.isDark).bg, say: [f.name, f.score, t('Watch')].join(', '), go: openUrl(f.url), body: (
      <>
        <Big score={f.score as string} size={num} color="#FFFFFF" />
        <View>{name(f.name)}{small(t('Watch'))}</View>
      </>
    ) })),
    ...pages.filter((p) => p.score).map((p, i): Tile => ({ key: `p${i}`, span: (p.line?.length ?? 0) > 60 ? 2 : 1, bg: shade('critics', c.isDark).bg, say: [p.name, p.score, p.line].filter(Boolean).join(', '), go: openUrl(p.url), body: (
      <>
        <Big score={p.score as string} size={num} color="#FFFFFF" />
        <View>{name(p.name)}{small(p.line ?? t('Read'), undefined, 3)}</View>
      </>
    ) })),
    ...pages.filter((p) => !p.score).map((p, i): Tile => ({ key: `r${i}`, span: 2, bg: '#FFFFFF', say: [p.name, p.line].filter(Boolean).join(', '), go: openUrl(p.url), body: (
      <>
        <View style={{ gap: 5 }}>
          <Text style={{ color: INK, fontSize: 24, lineHeight: 29, fontWeight: STRONG, letterSpacing: -0.5 }} maxFontSizeMultiplier={1.2}>{p.name}</Text>
          {p.line ? small(p.line, '#33464B') : null}
        </View>
        {p.url ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#C2410C' }}>{t('Read the review')}</Text>
            <Ionicons name="open-outline" size={14} color="#C2410C" />
          </View>
        ) : null}
      </>
    ) })),
  ];
  // our film first and widest, the others after it
  const reel = pack([...films].sort((a, b) => Number(b.ours ?? false) - Number(a.ours ?? false)).map((f): Tile => ({ key: f.id, span: f.ours ? 2 : 1, bg: '', say: '', body: null })), cols);
  const across = (n: number) => unit * n + gap * (n - 1);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 20, marginBottom: 20 }}>
      {w ? (
        <View style={{ gap }}>
          {score ? (
            <>
              <PressableBounce scaleTo={0.985} disabled={!score.why} accessibilityRole={score.why ? 'button' : undefined} accessibilityState={{ expanded: whyOpen }} accessibilityLabel={[`${score.value}% ${t('likely to love your stay')}`, ...awards.map(awardShortLabel), ...score.parts.map((p) => `${p.name} ${p.value}%`)].join(', ')} onPress={() => { lightImpact(); setWhyOpen(!whyOpen); }} style={{ borderRadius: 24, padding: wide ? 22 : 18, backgroundColor: c.isDark ? c.card : '#FFFFFF', borderWidth: 1, borderColor: c.border }}>
                <ScoreFace s={score} awards={awards} wide={wide} open={whyOpen} c={c} />
              </PressableBounce>
              {whyOpen ? score.why : null}
            </>
          ) : null}
          {pack(tiles, cols).map((row, i) => (
            <React.Fragment key={i}>
            <View ref={row.some((x) => x.key === 'guests') ? guestRow : undefined} collapsable={false} style={{ flexDirection: 'row', gap }}>
              {row.map((x) => (
                <PressableBounce key={x.key} scaleTo={0.97} disabled={!x.go} wrapStyle={{ width: across(x.w) }} accessibilityRole={x.go ? 'button' : undefined} accessibilityLabel={x.say} onPress={() => { lightImpact(); x.go?.(); }} style={{ flexGrow: 1, minHeight: row.every((y) => y.key.startsWith('a')) ? 132 : wide ? 168 : 146, borderRadius: 24, padding: wide ? 18 : 16, gap: 12, justifyContent: 'space-between', backgroundColor: x.bg, ...(x.bg2 ? ({ backgroundImage: x.bg2, experimental_backgroundImage: x.bg2 } as object) : null) }}>
                  {x.body}
                </PressableBounce>
              ))}
            </View>
            {open && !only && row.some((x) => x.key === 'guests') ? guests : null}
            </React.Fragment>
          ))}
          {only || !sites.length ? guests : null}
        </View>
      ) : null}
      {w && films.length ? (
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ fontSize: 26, lineHeight: 31, fontWeight: STRONG, letterSpacing: -0.6, color: c.ink }}>{t('Watch')}</Text>
          {reel.map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', gap }}>
              {row.map((x) => {
                const f = films.find((y) => y.id === x.key) as Film;
                return <View key={x.key} style={{ width: across(x.w) }}><FilmPhoto f={f} big={x.w > 1} h={wide ? 270 : x.w > 1 ? 206 : 210} /></View>;
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
