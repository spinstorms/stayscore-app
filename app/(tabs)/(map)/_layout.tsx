import React from 'react';
import { TabStack } from '../../../components/TabStack';
import { t } from '../../../lib/i18n';

/** Android's own Map button in the bar. iPhone and iPad open the map from the top of any tab (see routes.map). */
export default function Layout() {
  return <TabStack screen="hotel-map" title={t('World Hotel Map')} transparentHeader tone="map" />;
}
