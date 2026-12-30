import React from 'react';
import { TabStack } from '../../../components/TabStack';
import { t } from '../../../lib/i18n';

export default function Layout() {
  return <TabStack screen="my-trips" title={t('My Trips')} transparentHeader tone="sand" back="sand" map />;
}
