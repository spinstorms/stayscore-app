import React from 'react';
import { TabStack } from '../../../components/TabStack';
import { t } from '../../../lib/i18n';

// the map can open in this tab too: without this, Android, which loads the tabs before you open them, started on the map (30 Dec 2026)
export const unstable_settings = { anchor: 'compare' };

export default function Layout() {
  return <TabStack screen="compare" title={t("Compare")} tone="sand" map />;
}
