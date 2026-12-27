import { Stack } from 'expo-router';
import React from 'react';
import { useSideInsetStyle } from '../lib/layout';
import { useThemeColors } from '../lib/theme';
import { InsightsScreen } from './(tabs)/(insights)/insights';

export default function GuestInsightsRoute() {
  const { colors } = useThemeColors();
  const side = useSideInsetStyle();
  return (
    <>
      {/* the strip beside the page on a Duo is the page's own colour */}
      <Stack.Screen options={{ contentStyle: { backgroundColor: colors.sand, ...side } }} />
      <InsightsScreen />
    </>
  );
}
