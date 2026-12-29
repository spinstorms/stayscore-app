import React, { useState } from 'react';
import { useAirlineStatuses, AIRLINE_PROGRAMMES } from '../lib/airlineStatus';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { PROGRAMMES, useLoyaltyStatuses } from '../lib/loyalty';
import { AirlineStatusSheet } from './AirlineStatusSheet';
import { LineRow } from './FullPage';
import { HotelStatusSheet } from './HotelStatusSheet';

export type LoyaltyKind = 'hotel' | 'air';
export const LOYALTY_ICON = { hotel: 'medal-outline', air: 'ribbon-outline' } as const;

/**
 * Hotel loyalty and Airline loyalty: the traveller's status and membership numbers, for their Wallet passes (kept on
 * this phone only). One name and one way in everywhere: a trip's Tools, Flights, Settings and its search (Oliver,
 * 29 Dec 2026: "I have no idea where the wallet options are to add loyalty to your airline and to hotels").
 */
export function useLoyaltySheets(): { openLoyalty: (k: LoyaltyKind) => void; loyaltySheets: React.ReactNode } {
  const [open, setOpen] = useState<LoyaltyKind | null>(null);
  return {
    openLoyalty: setOpen,
    loyaltySheets: (
      <>
        <HotelStatusSheet visible={open === 'hotel'} onClose={() => setOpen(null)} />
        <AirlineStatusSheet visible={open === 'air'} onClose={() => setOpen(null)} />
      </>
    ),
  };
}

/** What Settings' search finds each one by, besides its own name. */
export const loyaltyWords = (k: LoyaltyKind): string =>
  k === 'hotel'
    ? `${t('Hotel loyalty')} hotel loyalty status wallet membership member number points rewards tier elite card ${PROGRAMMES.map((p) => p.name).join(' ')}`
    : `${t('Airline loyalty')} airline loyalty status wallet frequent flyer membership member number points miles avios tier card ${AIRLINE_PROGRAMMES.map((p) => `${p.airlineName} ${p.programme} ${p.alliance ?? ''}`).join(' ')}`;

export function LoyaltyRow({ kind, onOpen }: { kind: LoyaltyKind; onOpen: (k: LoyaltyKind) => void }) {
  const hotel = Object.keys(useLoyaltyStatuses()).length;
  const air = Object.keys(useAirlineStatuses()).length;
  const n = kind === 'hotel' ? hotel : air;
  return (
    <LineRow
      icon={LOYALTY_ICON[kind]}
      title={kind === 'hotel' ? t('Hotel loyalty') : t('Airline loyalty')}
      sub={n ? t('{n} saved', { n }) : kind === 'hotel' ? t('Marriott Bonvoy, Hilton Honors and more') : t('British Airways, Emirates and more')}
      onPress={() => { lightImpact(); onOpen(kind); }}
    />
  );
}

/** Both rows with their sheets, for a page of their own (settings-more?p=loyalty). */
export function LoyaltyRows() {
  const { openLoyalty, loyaltySheets } = useLoyaltySheets();
  return (
    <>
      <LoyaltyRow kind="hotel" onOpen={openLoyalty} />
      <LoyaltyRow kind="air" onOpen={openLoyalty} />
      {loyaltySheets}
    </>
  );
}
