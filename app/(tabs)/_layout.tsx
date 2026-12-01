import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';
import { useAdaptiveLayout } from '../../lib/layout';
import { useThemeColors } from '../../lib/theme';
import { t as tr } from '../../lib/i18n';

const IOS = process.env.EXPO_OS === 'ios';

type IonName = keyof typeof Ionicons.glyphMap;
// Standardize folded phones & iPhone Duo primary rail to the exact same 5 core tabs:
// Home, Trips, Explore, Map, Compare.
// Insights, Watch, Deals, and Holidays sit in the secondary shortcut rail (wideOnly on Android, RailShortcuts on iOS).
const TABS: { name: string; label: string; ion: IonName; ionOn: IonName; wideOnly?: boolean }[] = [
  { name: '(trip)', label: 'Home', ion: 'sparkles-outline', ionOn: 'sparkles' },
  { name: '(trips)', label: 'Trips', ion: 'briefcase-outline', ionOn: 'briefcase' },
  { name: '(explore)', label: 'Explore', ion: 'search-outline', ionOn: 'search' },
  { name: '(map)', label: 'Map', ion: 'map-outline', ionOn: 'map' },
  { name: '(compare)', label: 'Compare', ion: 'git-compare-outline', ionOn: 'git-compare' },
  { name: '(insights)', label: 'Insights', ion: 'stats-chart-outline', ionOn: 'stats-chart', wideOnly: true },
  { name: '(watch)', label: 'Watch', ion: 'play-circle-outline', ionOn: 'play-circle', wideOnly: true },
  { name: '(deals)', label: 'Deals', ion: 'pricetag-outline', ionOn: 'pricetag', wideOnly: true },
  { name: '(holidays)', label: 'Holidays', ion: 'gift-outline', ionOn: 'gift', wideOnly: true },
];

export default function TabsLayout() {
  const { isSplitScreen } = useAdaptiveLayout();
  const { colors } = useThemeColors();

  if (IOS) {
    return (
      <NativeTabs tintColor={colors.accent} minimizeBehavior="onScrollDown">
        <NativeTabs.Trigger name="(trip)">
          <NativeTabs.Trigger.Icon sf={{ default: 'sparkles', selected: 'sparkles' }} md="auto_awesome" />
          <NativeTabs.Trigger.Label>{tr('Home')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(trips)">
          <NativeTabs.Trigger.Icon sf={{ default: 'suitcase', selected: 'suitcase.fill' }} md="work" />
          <NativeTabs.Trigger.Label>{tr('Trips')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(explore)">
          <NativeTabs.Trigger.Icon sf={{ default: 'magnifyingglass', selected: 'magnifyingglass' }} md="search" />
          <NativeTabs.Trigger.Label>{tr('Explore')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(map)">
          <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} md="map" />
          <NativeTabs.Trigger.Label>{tr('Map')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(compare)">
          <NativeTabs.Trigger.Icon sf="arrow.left.arrow.right" md="compare_arrows" />
          <NativeTabs.Trigger.Label>{tr('Compare')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  const labelled = TABS.map((t) => ({ ...t, label: tr(t.label) }));
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar state={props.state} tabs={labelled} rail={isSplitScreen} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bgCanvas },
        tabBarPosition: 'bottom',
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: tr(t.label),
            ...(t.wideOnly && !isSplitScreen ? { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } } : null),
            tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? t.ionOn : t.ion} size={22} color={color as string} />,
          }}
        />
      ))}
    </Tabs>
  );
}
