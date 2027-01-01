/**
 * "Why this score?" on the hotel page (Dec 2026): a card under the verdict that opens to three short lines on why the
 * StayOdds score is what it is, and not higher or lower, quoting the real figures (guest score and reviews by site,
 * critics, our own stay, awards, the weakest part).
 * - Phones with on-device AI (Apple Intelligence / Gemini Nano) get the lines reworded by the model, checked so every
 *   number in them is in StayOdds' data (lib/onDeviceAI.ts whyThisScoreAI), with a small sparkles mark.
 * - Every other phone, or when the check fails, gets the plain version built here from the same figures.
 * Worked out once per hotel and kept in memory.
 */
import { PAGE, shade } from '../lib/palette';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, LayoutAnimation, Pressable, StyleSheet, View } from 'react-native';
import { fmtNum, fmtNumEn } from '../lib/format';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useOnDeviceAI, whyThisScoreAI } from '../lib/onDeviceAI';
import { computeStayOdds, isScoreUnverified } from '../lib/scoring';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import type { SectionColors } from './HotelSections';

type Odds = ReturnType<typeof computeStayOdds>;
type Why = { lines: [string, string, string]; facts: string; /** what pulled it down, in two or three words: "Critics 88%" */ held?: string };

const GREEN = '#0F7A5C';
const AMBER = '#B45309';

const SUBS: { key: 'rooms' | 'grounds' | 'food' | 'service' | 'value'; label: string }[] = [
  { key: 'rooms', label: 'rooms' },
  { key: 'grounds', label: 'grounds' },
  { key: 'food', label: 'food' },
  { key: 'service', label: 'service' },
  { key: 'value', label: 'value' },
];

const num = (v: number) => String(Math.round(v * 10) / 10);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const andList = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${t('and')} ${xs[xs.length - 1]}`);

/** Guest sites behind the guest score: the licensed breakdown, or the one Google rating. */
function guestSites(h: Hotel, o: Odds) {
  const src = ((h.verifiedGuest?.licensed as any)?.sources || []) as { name?: string; rating?: number; scale?: number; normalized100?: number; reviewCount?: number | null }[];
  const sites = src
    .filter((x) => x?.name && typeof x.rating === 'number')
    .map((x) => ({ name: String(x.name), rating: Number(x.rating), scale: Number(x.scale || 5), pct: (Number(x.rating) / Number(x.scale || 5)) * 100, reviews: x.reviewCount ?? null }));
  // the booking sites are one line here as in the green box under it: "Booking.com 8.9" stood above "Booking guests 9.4" (Oliver, 1 Jan 2027)
  const bookers = sites.filter((x) => !/google|tripadvisor/i.test(x.name));
  if (bookers.length) {
    const rating = Math.round((bookers.reduce((a, x) => a + x.pct, 0) / bookers.length / 10) * 10) / 10;
    const reviews = bookers.reduce((a, x) => a + Number(x.reviews || 0), 0);
    return [...sites.filter((x) => !bookers.includes(x)), { name: t('Booking guests'), rating, scale: 10, pct: rating * 10, reviews: reviews || null }];
  }
  if (sites.length) return sites;
  const g = o.verifiedGuest;
  return g && /google/i.test(g.sourceName) ? [{ name: 'Google', rating: g.rating, scale: g.scale, pct: (g.rating / g.scale) * 100, reviews: g.reviewCount }] : [];
}

/** The plain three lines and the figures behind them, from computeStayOdds and the hotel's own data only. */
export function buildWhyThisScore(h: Hotel, o: Odds): Why | null {
  const score = o.greatStayOdds;
  if (score == null) return null;
  const g = o.guest100;
  const c = o.critic100;
  const ours = o.ours100;
  const reviews = o.verifiedGuest?.reviewCount ?? null;
  const sites = guestSites(h, o);
  const critics = (o.editorialRatings || [])
    .filter((e) => typeof e.normalized100 === 'number' && !isScoreUnverified(e))
    .map((e) => ({ name: e.sourceName.replace(/^Walker Hotel Index \((.+)\)$/, '$1'), v: Math.round(Number(e.normalized100)) }));
  const criticName = critics.length === 1 ? critics[0].name : t('{0} critics', { 0: critics.length });
  const subs = o.firstHand && h.scores
    ? SUBS.filter((s) => typeof h.scores?.[s.key] === 'number').map((s) => ({ label: s.label, v: Number(h.scores?.[s.key]) }))
    : [];
  const weakest = subs.length ? subs.reduce((a, b) => (b.v < a.v ? b : a)) : null;
  const best = subs.length ? subs.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const ourLabel = (o.personalScoreLabel || '').replace(/\s/g, '');
  const fromReviews = reviews ? ` ${t('from {0} reviews', { 0: fmtNum(reviews) })}` : '';

  // 1. what it's built from
  let built: string;
  if (o.scoreTrack === 'verified' && ours != null) {
    built = o.marketOdds != null
      ? t('{0}% blends our own stay, scored {1} ({2}%), at 70% with guests and critics at 30% ({3}%).', { 0: score, 1: ourLabel || `${ours}%`, 2: ours, 3: o.marketOdds })
      : t('{0}% is our own stay score of {1}, as there are no guest or critic scores yet.', { 0: score, 1: ourLabel || `${ours}%` });
  } else if (g != null && c != null) {
    built = t('{0}% blends guests at {1}%{2} (65%) with {3} at {4}% (35%).', { 0: score, 1: g, 2: fromReviews, 3: criticName, 4: c });
  } else if (g != null) {
    built = sites.length > 1
      ? t('{0}% is the guest score{1}, across {2}.', { 0: score, 1: fromReviews, 2: andList(sites.map((s) => s.name)) })
      : t('{0}% is the guest score{1}.', { 0: score, 1: fromReviews });
  } else {
    built = t('{0}% comes from {1} alone, as there are no guest scores yet.', { 0: score, 1: criticName });
  }

  // 2. why not higher
  const lowSite = sites.length > 1 ? sites.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;
  const highSite = sites.length > 1 ? sites.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const lowCritic = critics.length > 1 ? critics.reduce((a, b) => (b.v < a.v ? b : a)) : null;
  let higher: string;
  if (o.scoreTrack === 'verified' && ours != null && o.marketOdds != null && o.marketOdds < ours) {
    higher = t('Guests and critics come in lower at {0}%, against our {1}%.', { 0: o.marketOdds, 1: ours });
  } else if (weakest && weakest.v < 5) {
    higher = t('{0} was our weakest score at {1}/5, which holds it back.', { 0: cap(t(weakest.label)), 1: num(weakest.v) });
  } else if (g != null && c != null && c < g) {
    higher = lowCritic
      ? t('Critics are lower at {0}%, with {1} the toughest at {2}%.', { 0: c, 1: lowCritic.name, 2: lowCritic.v })
      : t('{0} is tougher than guests at {1}%, which pulls it down.', { 0: criticName, 1: c });
  } else if (g != null && c != null && g < c) {
    higher = t('Guests are lower at {0}% than critics at {1}%, and guests count for 65%.', { 0: g, 1: c });
  } else if (lowSite && highSite && highSite.pct - lowSite.pct >= 2) {
    higher = t('The lowest guest score is {1}/{2} from {0}, which holds the average back.', { 0: lowSite.name, 1: num(lowSite.rating), 2: lowSite.scale });
  } else if (reviews != null && reviews > 0 && reviews < 100) {
    higher = t('It rests on only {0} guest reviews, so it can still move.', { 0: fmtNum(reviews) });
  } else if (g != null && c == null && ours == null) {
    // never as if the missing critics were the reason (Reddit feedback, 1 Jan 2027: "critics usually skip places like that")
    higher = t('It is simply what guests say. No critic has scored it, and that never counts against a hotel.');
  } else {
    higher = t('Little holds it back: every source sits close to {0}%.', { 0: score });
  }

  const held =
    o.scoreTrack === 'verified' && ours != null && o.marketOdds != null && o.marketOdds < ours
      ? c != null && (g == null || c < g) ? `${t('Critics')} ${c}%` : g != null ? `${t('Guests')} ${g}%` : undefined
      : weakest && weakest.v < 5 ? `${cap(t(weakest.label))} ${num(weakest.v)}/5`
      : g != null && c != null && c < g ? `${lowCritic ? lowCritic.name : criticName} ${lowCritic ? lowCritic.v : c}%`
      : g != null && c != null && g < c ? `${t('Guests')} ${g}%`
      : lowSite && highSite && highSite.pct - lowSite.pct >= 2 ? `${lowSite.name} ${num(lowSite.rating)}/${lowSite.scale}`
      : undefined;

  // 3. why not lower
  const parts = [
    ...(g != null ? [{ k: 'g', v: g }] : []),
    ...(c != null ? [{ k: 'c', v: c }] : []),
    ...(ours != null ? [{ k: 'o', v: ours }] : []),
  ].sort((a, b) => b.v - a.v);
  const strong = parts[0]?.k;
  let lower: string;
  if (strong === 'o' && best) {
    lower = t('Our best mark was {0} at {1}/5, and we scored the stay {2}%.', { 0: t(best.label), 1: num(best.v), 2: ours as number });
  } else if (strong === 'c' && critics.length) {
    const top = critics.reduce((a, b) => (b.v > a.v ? b : a));
    lower = t('{0} rates it {1}%, its strongest score.', { 0: top.name, 1: top.v });
  } else if (highSite && lowSite && highSite !== lowSite) {
    lower = t('{0} guests rate it {1}/{2}, the highest of any site.', { 0: highSite.name.replace(/\s+guests$/i, ''), 1: num(highSite.rating), 2: highSite.scale });
  } else if (g != null && reviews && reviews >= 500) {
    lower = t('{0} guest reviews at {1}% keep it steady.', { 0: fmtNum(reviews), 1: g });
  } else if (g != null) {
    lower = t('Guests hold it up at {0}%.', { 0: g });
  } else {
    lower = t('{0} hold it up at {1}%.', { 0: criticName, 1: c ?? score });
  }

  // the figures for the on-device AI (it may only reword these)
  const facts = [
    `StayOdds score: ${score}%`,
    o.scoreTrack === 'verified' && ours != null
      ? o.marketOdds != null
        ? `Worked out as: 70% our own stay (${ours}%) plus 30% guests and critics together (${o.marketOdds}%)`
        : 'Worked out as: 100% our own stay'
      : g != null && c != null
      ? 'Worked out as: 65% guests plus 35% critics'
      : g != null
      ? 'Worked out as: the guest score only'
      : 'Worked out as: critics only',
    g != null ? `Guests: ${g}%${reviews ? ` from ${fmtNumEn(reviews)} reviews` : ''}` : 'Guests: no score yet',
    sites.length ? `Guest sites: ${sites.map((s) => `${s.name} ${num(s.rating)}/${s.scale}${s.reviews ? ` (${fmtNumEn(s.reviews)} reviews)` : ''}`).join('; ')}` : '',
    c != null ? `Critics: ${c}% from ${critics.length} critic${critics.length === 1 ? '' : 's'}: ${critics.map((x) => `${x.name} ${x.v}%`).join('; ')}` : 'Critics: no score yet (this does not lower the score)',
    ours != null ? `Our own stay: ${ours}%${ourLabel ? `, scored ${ourLabel}` : ''}${subs.length ? ` (${subs.map((s) => `${s.label} ${num(s.v)}/5`).join(', ')})` : ''}` : 'We have not stayed here ourselves.',
    weakest ? `Our weakest sub-score: ${weakest.label} ${num(weakest.v)}/5` : '',
    'Awards never change the score, so leave them out.',
    'Plain version to reword:',
    `1. ${built}`,
    `2. ${higher}`,
    `3. ${lower}`,
  ].filter(Boolean).join('\n');

  return { lines: [built, higher, lower], facts, held };
}

const cache = new Map<string, { key: string; lines: string[]; ai: boolean }>();

export function WhyThisScore({ hotel, odds, c, start = false }: { hotel: Hotel; odds?: Odds; c: SectionColors; /** open from the first moment */ start?: boolean }) {
  const ai = useOnDeviceAI();
  const o = odds || computeStayOdds(hotel);
  const why = buildWhyThisScore(hotel, o);
  const key = `${o.greatStayOdds}|${o.guest100}|${o.verifiedGuest?.reviewCount ?? ''}`;
  const hit = cache.get(hotel.id);
  const [open, setOpen] = useState(start);
  const [res, setRes] = useState<{ lines: string[]; ai: boolean } | null>(hit && hit.key === key ? hit : null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const h = cache.get(hotel.id);
    setRes(h && h.key === key ? h : null);
  }, [hotel.id, key]);

  useEffect(() => {
    if (!open || !why || res) return;
    let live = true;
    const done = cache.get(hotel.id);
    if (done && done.key === key) {
      setRes(done);
      return;
    }
    if (!ai.available) {
      const r = { key, lines: why.lines, ai: false };
      cache.set(hotel.id, r);
      setRes(r);
      return;
    }
    setBusy(true);
    void whyThisScoreAI(hotel, why.facts).then((lines) => {
      const r = { key, lines: lines || why.lines, ai: Boolean(lines) };
      cache.set(hotel.id, r);
      setBusy(false);
      if (!live) return;
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setRes(r);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, res, ai.available, hotel.id, key]);

  if (!why) return null;

  const toggle = () => {
    lightImpact();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((p) => !p);
  };

  const tint = c.isDark ? 'rgba(255,107,53,0.16)' : '#FFF1E8';
  // in the colours of the rest of the app: what holds it back in amber, what holds it up in green (lib/palette.ts)
  const care = shade('care', c.isDark);
  const good = shade('guests', c.isDark);
  const rows: { icon: keyof typeof Ionicons.glyphMap; ink: string; bg: string; label: string }[] = [
    { icon: 'layers', ink: c.ink, bg: PAGE[c.isDark ? 'dark' : 'light'].page, label: t('Built from') },
    { icon: 'trending-down', ink: care.ink, bg: care.bg, label: t('Why not higher') },
    { icon: 'trending-up', ink: good.ink, bg: good.bg, label: t('Why not lower') },
  ];

  return (
    <View style={[s.card, { backgroundColor: c.card, borderColor: c.border }]}>
      {/* opened from "Why 94%?" right above it: the heading would say the same again */}
      {start ? null : <Pressable
        onPress={toggle}
        style={({ pressed }) => [s.head, pressed && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('Why this score?')}
      >
        <View style={[s.badge, { backgroundColor: tint }]}>
          <Ionicons name="help" size={18} color={c.orange} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.title, { color: c.ink }]}>{t('Why this score?')}</Text>
          <Text style={[s.sub, { color: c.muted }]} numberOfLines={1}>
            {t('The figures behind {0}%', { 0: o.greatStayOdds as number })}
          </Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
      </Pressable>}
      {open ? (
        <View style={[s.body, { borderTopColor: c.border }, start && { borderTopWidth: 0, paddingTop: 14 }]}>
          {busy && !res ? (
            <View style={s.loading}>
              <ActivityIndicator color={c.orange} />
              <Text style={[s.sub, { color: c.muted }]}>{t('Reading the figures')}</Text>
            </View>
          ) : (
            <View style={s.blocks}>
            {/* nothing is higher than 100% */}
            {(res?.lines || why.lines).map((line, i) => i === 1 && (o.greatStayOdds ?? 0) >= 100 ? null : (
              <View key={i} style={[s.block, { backgroundColor: rows[i].bg }]}>
                <View style={s.row}>
                  <Ionicons name={rows[i].icon} size={20} color={rows[i].ink} />
                  <Text style={[s.label, { color: rows[i].ink }]}>{rows[i].label}</Text>
                </View>
                <Text style={[s.line, { color: rows[i].ink }]}>{line}</Text>
              </View>
            ))}
            </View>
          )}
          {res ? (
            <View style={s.foot}>
              <Ionicons name={res.ai ? 'sparkles' : 'stats-chart-outline'} size={13} color={res.ai ? c.orange : c.muted} />
              <Text style={[s.footTxt, { color: c.muted }]}>
                {res.ai ? t('Written on your device from StayOdds data') : t('From StayOdds data')}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800' },
  sub: { fontSize: 13, marginTop: 1 },
  body: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, paddingBottom: 12, gap: 14 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  blocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  block: { flexGrow: 1, flexShrink: 1, flexBasis: 210, borderRadius: 18, padding: 14, gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1, fontSize: 18, lineHeight: 22, fontWeight: '800' },
  line: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -2 },
  footTxt: { fontSize: 12.5 },
});
