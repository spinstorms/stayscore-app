import React from 'react';
import { TabStack } from '../../../components/TabStack';
import { t } from '../../../lib/i18n';
import { usePageView } from '../../../lib/simpleHome';

export default function Layout() {
  // the full page is a night globe, the Quick view is light
  const view = usePageView('trips');
  return <TabStack screen="my-trips" title={t('My Trips')} transparentHeader tone="sand" back={view === 'simple' ? 'sand' : 'night'} />;
}
