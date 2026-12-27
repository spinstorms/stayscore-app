import React from 'react';
import { withSimple } from '../components/SimplePages';
import { SimpleHolidays } from '../components/SimplePagesMore';
import { UnchartedHubScreen } from '../components/UnchartedHubScreen';
import { holidaysAsked } from './(tabs)/(holidays)/holidays';

// The page itself: components/UnchartedHubScreen.tsx
export default withSimple('holidays', () => <UnchartedHubScreen initialSection="holidays" />, SimpleHolidays, holidaysAsked, true);
