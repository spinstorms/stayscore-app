/**
 * What every full page shares (Oliver, 27 Dec 2026: "I really like these, and I like the tabs"): one tidy line on top, a big
 * title with a small way back to Quick view, and the page's parts as tabs. The tab you are on is solid orange and the
 * others are outlined ("I want it to be clear that there are tabs. I don't want it to be missed"). Nothing was taken out:
 * what used to be one long page is behind a tab or a line that opens (FoldRow).
 *
 * iPhone and iPad: the menu, the plane and the red Watch button are the phone's own header buttons.
 * Android: the title and the buttons are in the header on phones, and drawn here on open foldables and tablets.
 */
import { Stack, useIsFocused, useSegments } from 'expo-router';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { walkRef } from '../lib/homeWalk';
import { useAdaptiveLayout } from '../lib/layout';
import { setSimplePages, type SimplePageKey } from '../lib/simpleHome';
import { Ionicons } from '../lib/SystemIcon';
import { STRONG, useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { planeBelongs, watchBelongs } from '../lib/watchPlaces';
import { FitRow } from './FitRow';
import { FullWalk } from './HomeWalk';
import { Pic, type Photo } from './HotelPhotoWall';
import { BoxIn, PressableBounce } from './Motion';
import { useSafeAreaInsets } from '../lib/safeArea';
import { StayOddsWordmark } from './TabStack';
import { FlightsRound, PageCovered, SimpleAgain } from './SimplePageBar';
import { noWatchHeader, planeHeader, WatchRound, watchIconHeader } from './WatchHeader';

const IOS = Platform.OS === 'ios';
export const TAB_ORANGE = '#E8501A';
type Icon = React.ComponentProps<typeof Ionicons>['name'];
export type PageTab<K extends string = string> = { k: K; n: string; i?: Icon; /** a small number or a dot's worth of news */ badge?: string; /** a logo beside the words */ mark?: React.ReactNode; /** the logo is the name: no words beside it */ markOnly?: boolean };

/** The way back to the calm page, as a small link. */
export function QuickLink({ page, onPhoto, again: held }: { /** from a header, which is drawn outside the page */ again?: (() => void) | null; page: SimplePageKey; /** white, over a photo or a map */ onPhoto?: boolean }) {
  const { isDark } = useThemeColors();
  const mine = useContext(SimpleAgain);
  const again = held ?? mine;
  const ink = onPhoto ? '#FFFFFF' : isDark ? '#FF8B5E' : '#C2410C';
  return (
    <PressableBounce
      scaleTo={0.94}
      hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
      onPress={() => {
        lightImpact();
        again?.();
        setSimplePages([page], true);
      }}
      accessibilityRole="button"
      accessibilityLabel={t('Back to Quick view')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 }}
    >
      <Ionicons name="chevron-back" size={16} color={ink} />
      <Text style={{ fontSize: 16, fontWeight: '700', color: ink }} maxFontSizeMultiplier={1.3} numberOfLines={1}>{t('Quick view')}</Text>
    </PressableBounce>
  );
}

/** The page's parts, never cut off at the edge: what does not fit whole is behind the last button (components/FitRow). */
export function PageTabs<K extends string>({ tabs, value, onChange, style, night, fit }: { /** four short names in half a screen: narrower, all in sight at once */ fit?: boolean; tabs: readonly PageTab<K>[]; value: K; onChange: (k: K) => void; /** the page's own side room */ edge?: number; style?: StyleProp<ViewStyle>; /** over the night globe */ night?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const dark = isDark || night;
  // the tour lights up the row of the page on screen
  const focused = useIsFocused();
  const look = (on: boolean) => [st.tab, { justifyContent: 'center' as const }, fit ? { paddingHorizontal: 10 } : null, on ? { backgroundColor: TAB_ORANGE, borderColor: TAB_ORANGE } : { backgroundColor: dark ? '#26211D' : '#FFFFFF', borderColor: dark ? '#4A4038' : '#E0CDB8' }];
  const words = (on: boolean) => ({ fontSize: fit ? 15 : 16, fontWeight: on ? ('800' as const) : ('700' as const), color: on ? '#FFFFFF' : dark ? '#F5F2EC' : colors.inkPrimary });
  const items = tabs.map((x) => {
    const on = x.k === value;
    return {
      k: x.k,
      name: x.badge ? `${t(x.n)}  ${x.badge}` : t(x.n),
      el: (
        <PressableBounce
          scaleTo={0.94}
          onPress={() => {
            if (on) return;
            selectionTick();
            onChange(x.k);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          accessibilityLabel={x.badge ? `${t(x.n)}, ${x.badge}` : t(x.n)}
          style={look(on)}
        >
          {x.i ? <Ionicons name={x.i} size={16} color={words(on).color} /> : null}
          {x.mark}
          {x.markOnly ? null : <Text style={words(on)} maxFontSizeMultiplier={1.35} numberOfLines={1}>{t(x.n)}</Text>}
          {x.badge ? <Text style={{ fontSize: 13, fontWeight: '800', color: on ? '#FFFFFF' : TAB_ORANGE }} maxFontSizeMultiplier={1.2}>{x.badge}</Text> : null}
        </PressableBounce>
      ),
    };
  });
  return (
    <View ref={focused ? walkRef('tabs') : undefined} collapsable={false} accessibilityRole="tablist" style={[{ flexGrow: 0, paddingVertical: 2 }, style]}>
      <FitRow
        items={items}
        value={value}
        gap={fit ? 6 : 8}
        fill={fit}
        onPick={(k) => { selectionTick(); onChange(k); }}
        more={(label, on, open) => (
          <PressableBounce scaleTo={0.94} onPress={open} accessibilityRole="button" accessibilityLabel={label} style={look(on)}>
            <Text style={words(on)} maxFontSizeMultiplier={1.35} numberOfLines={1}>{label}</Text>
            <Ionicons name="chevron-down" size={15} color={words(on).color} />
          </PressableBounce>
        )}
      />
    </View>
  );
}

/**
 * The top of a full page: title, Quick view and the tabs. Put it first inside the page's own scroll, or above it to keep
 * the tabs in view. Android phones have the title, Quick view, the plane and Watch in the header itself, so no height is lost.
 */
export function FullTop<K extends string>({ page, title, tabs, value, onChange, edge = 16, right, style, tab, noPlane, noWatch, noQuick, header = true, bg, brand, lead, fitTabs }: {
  /** before the title: a way back, on a page with no header of its own */
  lead?: React.ReactNode;
  /** all the tabs in sight at once, in half a screen */
  fitTabs?: boolean;
  /** Home: our logo and name instead of a title; the tab bar already says where you are (Oliver, 28 Dec 2026) */
  brand?: boolean;
  /** the page's own colour behind the header, when it is not the usual cream */
  bg?: string;
  page: SimplePageKey;
  title: string;
  tabs?: readonly PageTab<K>[];
  value?: K;
  onChange?: (k: K) => void;
  edge?: number;
  /** a small thing of the page's own beside Quick view */
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** one of the app's own tabs: on an open Android foldable or a tablet it has no header, so the title and buttons are drawn here */
  tab?: boolean;
  noPlane?: boolean;
  noWatch?: boolean;
  noQuick?: boolean;
  /** false: the page sets its header itself */
  header?: boolean;
}) {
  const { colors, isDark } = useThemeColors();
  const { isSplitScreen } = useAdaptiveLayout();
  const again = useContext(SimpleAgain);
  // opened over the tabs (Insights from a card) the page has a header of its own, on every size
  const inTabs = (useSegments() as string[]).includes('(tabs)');
  const focused = useIsFocused();
  // the tour lights up this page's own tabs and way back
  const covered = useContext(PageCovered);
  const walk = focused && !noQuick && !covered;
  const watch = !noWatch && watchBelongs(page);
  const plane = !noPlane && planeBelongs(page);
  const inPage = IOS || !header || Boolean(tab && inTabs && isSplitScreen);
  // The Duo's side column has the clock, any live cards, two round buttons and the tab bar: with two live cards a third
  // button slid under the bar (Oliver, 30 Dec 2026: "YouTube button stuck under nav"), so there Watch is on the page.
  const insets = useSafeAreaInsets();
  const column = IOS && (insets.left > 40 || insets.right > 40);
  return (
    <View style={[{ gap: 12, paddingBottom: 14 }, style]}>
      {header ? (
        <Stack.Screen
          options={
            IOS
              ? { title: '', headerTitle: '', headerStyle: { backgroundColor: bg ?? colors.sand }, ...(watch && !column ? watchIconHeader(isDark, !plane) : plane ? planeHeader(isDark) : noWatchHeader) }
              : { title: t(title), headerTitle: t(title), headerStyle: { backgroundColor: bg ?? colors.sand }, headerTitleStyle: { fontSize: 26, fontWeight: STRONG, color: colors.inkPrimary }, headerRight: () => <View style={{ marginRight: 4, flexDirection: 'row', alignItems: 'center', gap: 10 }}>{noQuick ? null : <QuickLink page={page} again={again} />}{right}{!plane && !tab ? null : <FlightsRound tab={tab} page={page} />}{watch ? <WatchRound size={38} /> : null}</View> }
          }
        />
      ) : null}
      {inPage ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: IOS ? 'wrap' : 'nowrap', columnGap: IOS && !(column && watch) ? 12 : 8, rowGap: 2 }}>
          {lead}
          {/* beside an open hotel the column is narrow: the title gets smaller, never broken in two */}
          {brand ? <View accessible accessibilityRole="header" accessibilityLabel="StayOdds" style={{ flexGrow: 1, flexShrink: 1 }}><StayOddsWordmark big /></View> : (
          <Text accessibilityRole="header" numberOfLines={IOS ? undefined : 1} adjustsFontSizeToFit={!IOS} minimumFontScale={0.6} style={{ flexGrow: 1, flexShrink: 1, fontSize: 33, lineHeight: 40, fontWeight: STRONG, letterSpacing: -0.8, color: colors.inkPrimary }} maxFontSizeMultiplier={1.25}>{t(title)}</Text>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: IOS && !(column && watch) ? 12 : 8 }}>
            {/* Quick view first, then the round buttons together (Oliver, 28 Dec 2026) */}
            {noQuick ? null : <View ref={walk ? walkRef('quick') : undefined} collapsable={false}><QuickLink page={page} /></View>}
            {right}
            {column && watch ? <WatchRound size={32} /> : null}
            {IOS ? null : <>{noPlane || (!plane && !tab) ? null : <FlightsRound tab={tab} page={page} />}{watch ? <WatchRound size={38} /> : null}</>}
          </View>
        </View>
      ) : null}
      {tabs && value != null && onChange ? <PageTabs tabs={tabs} value={value} onChange={onChange} edge={edge} fit={fitTabs} /> : null}
      {noQuick ? null : <FullWalk ready={walk} />}
    </View>
  );
}

/** White card that groups lines. */
export function Group({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useThemeColors();
  const kids = React.Children.toArray(children).filter(Boolean);
  return (
    <BoxIn style={[{ borderRadius: 20, overflow: 'hidden', backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: isDark ? '#3A322B' : '#EADDCD' }, style]}>
      {kids.map((k, i) => (
        <View key={(k as React.ReactElement).key ?? i}>
          {i ? <View style={{ height: StyleSheet.hairlineWidth, marginLeft: 14, marginRight: 14, backgroundColor: isDark ? '#3A322B' : '#E8DCCB' }} /> : null}
          {k}
        </View>
      ))}
    </BoxIn>
  );
}

/** One quiet line: a picture or an icon, words, and what is chosen or a chevron. */
export function LineRow({ icon, iconColor, lead, title, sub, value, end, chevron = true, onPress, label, selected }: { icon?: Icon; iconColor?: string; /** a photo or a logo in place of the icon */ lead?: React.ReactNode; title: string; sub?: string; value?: string; /** a switch, a button */ end?: React.ReactNode; chevron?: boolean | 'down' | 'up'; onPress?: () => void; label?: string; selected?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const body = (
    <View style={st.line}>
      {lead ?? (icon ? <View style={[st.icon, { backgroundColor: isDark ? '#2B2521' : '#F7F0E3' }]}><Ionicons name={icon} size={20} color={iconColor ?? colors.inkPrimary} /></View> : null)}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '700', color: colors.inkPrimary }} maxFontSizeMultiplier={1.6}>{title}</Text>
        {sub ? <Text style={{ fontSize: 14.5, lineHeight: 19, color: colors.inkSecondary }} maxFontSizeMultiplier={1.6}>{sub}</Text> : null}
      </View>
      {value ? <Text style={{ flexShrink: 1, maxWidth: '46%', textAlign: 'right', fontSize: 16, fontWeight: '700', color: selected ? (isDark ? '#FF8B5E' : '#C2410C') : colors.inkSecondary }} maxFontSizeMultiplier={1.5}>{value}</Text> : null}
      {/* a switch sits at the top of its row by itself */}
      {end ? <View style={{ justifyContent: 'center' }}>{end}</View> : null}
      {onPress && chevron && !end ? <Ionicons name={chevron === 'down' ? 'chevron-down' : chevron === 'up' ? 'chevron-up' : 'chevron-forward'} size={18} color={isDark ? '#948B80' : '#A79C8D'} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <PressableBounce scaleTo={0.98} onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? [title, value, sub].filter(Boolean).join(', ')} accessibilityState={selected != null ? { selected } : undefined}>
      {body}
    </PressableBounce>
  );
}

/** A line that opens to show what is under it. What is inside is built only when it is first opened. */
export function FoldRow({ icon, title, sub, start, open: held, onToggle, children }: { icon?: Icon; title: string; sub?: string; /** open from the start */ start?: boolean; /** held by the page */ open?: boolean; onToggle?: (open: boolean) => void; children: React.ReactNode }) {
  const [mine, setMine] = useState(Boolean(start));
  const open = held ?? mine;
  return (
    <View>
      <LineRow
        icon={icon}
        title={title}
        sub={open ? undefined : sub}
        chevron={open ? 'up' : 'down'}
        onPress={() => {
          selectionTick();
          setMine(!open);
          onToggle?.(!open);
        }}
      />
      {open ? children : null}
    </View>
  );
}

/** Square feature buttons: every feature with its name, four across on a phone and more where there is room. */
export function ToolGrid({ title, items, width }: { title?: string; items: { icon: Icon; name: string; onPress: () => void; color?: string; /** a photo of what it opens */ photo?: Photo }[]; /** the row's own width */ width: number }) {
  const { colors, isDark } = useThemeColors();
  const across = Math.min(items.length > 4 && width >= 560 ? 6 : Math.min(4, items.length), Math.max(3, Math.floor((width + 9) / 87)));
  const w = Math.floor((width - 9 * (across - 1)) / across);
  return (
    <BoxIn style={{ gap: 9 }}>
      {title ? <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: STRONG, letterSpacing: -0.3, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{t(title)}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        {items.map((x) => (
          <PressableBounce key={x.name} scaleTo={0.95} onPress={() => { lightImpact(); x.onPress(); }} accessibilityRole="button" accessibilityLabel={t(x.name)} style={{ width: w, minHeight: 84, borderRadius: 17, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 4, paddingVertical: 10, overflow: 'hidden', ...(x.photo ? { minHeight: 122, justifyContent: 'flex-end' as const, alignItems: 'flex-start' as const, paddingHorizontal: 14, paddingBottom: 12, borderRadius: 24 } : null), backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderWidth: x.photo ? 0 : StyleSheet.hairlineWidth, borderColor: isDark ? '#3A322B' : '#EADDCD' }}>
            {x.photo ? <Pic photo={x.photo} /> : null}
            <Ionicons name={x.icon} size={25} color={x.photo ? '#FFFFFF' : x.color ?? colors.inkPrimary} />
            {/* the tile's whole width: measured as just fitting, "Airline loyalty" was drawn on two lines and lost its second word (Android, open fold) */}
            <Text style={{ alignSelf: 'stretch', fontSize: x.photo ? 17 : 13, lineHeight: x.photo ? 21 : 16, fontWeight: '700', textAlign: x.photo ? 'left' : 'center', color: x.photo ? '#FFFFFF' : colors.inkPrimary }} maxFontSizeMultiplier={1.2} numberOfLines={t(x.name).includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.75}>{t(x.name)}</Text>
          </PressableBounce>
        ))}
      </View>
    </BoxIn>
  );
}

const st = StyleSheet.create({
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingHorizontal: 16, borderRadius: 21, borderWidth: 1.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10 },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
