import React from 'react';
import { TabStack } from '../../../components/TabStack';
import { t } from '../../../lib/i18n';

// the map can open in this tab too: without this, Android, which loads the tabs before you open them, started on the map (30 Dec 2026)
export const unstable_settings = { anchor: 'my-trips' };

export default function Layout() {
  return <TabStack screen="my-trips" title={t('My Trips')} transparentHeader tone="sand" back="sand" map />;
}
