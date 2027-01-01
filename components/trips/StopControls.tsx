import { Ionicons } from '../../lib/SystemIcon';
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { PressableBounce } from '../Motion';
import { BigAnswer, StepButton, useStepColors } from '../Steps';
import { InlineSteps } from './StepParts';
import type { TripCardColors } from './tripCardColors';

/**
 * A stop's own controls, opened from its arrow on the Plan (its price and what you paid are on Costs), one question at a time
 * (Oliver, 1 Jan 2027): how many nights, earlier or later in the trip, stay here again, remove (with Undo), and the Wallet pass.
 */
export function StopControls({
  c,
  season,
  nights,
  onNights,
  onStayAgain,
  onUp,
  onDown,
  before,
  after,
  onRemove,
  wallet,
}: {
  c: TripCardColors;
  /** "✓ Best season" / "⚠ Off-peak" / "Best: Nov to Apr" */
  season: { text: string; tone: 'ok' | 'warn' | 'plain' };
  nights: number;
  onNights: (delta: number) => void;
  onStayAgain: () => void;
  onUp?: () => void;
  onDown?: () => void;
  /** the stays either side of it, by name */
  before?: string;
  after?: string;
  onRemove: () => void;
  wallet?: React.ReactNode;
}) {
  const sc = useStepColors();
  const [step, setStep] = useState<'stay' | 'nights' | 'move'>('stay');
  const back = useCallback(() => setStep('stay'), []);
  const howLong = nights === 1 ? t('1 night') : t('{n} nights', { n: nights });
  const round = (icon: 'remove' | 'add', label: string, by: -1 | 1, off: boolean) => (
    <PressableBounce scaleTo={0.92} disabled={off} onPress={() => { lightImpact(); onNights(by); }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: sc.tile, borderWidth: 1, borderColor: sc.line, opacity: off ? 0.4 : 1 }}>
      <Ionicons name={icon} size={28} color={sc.tap} />
    </PressableBounce>
  );
  if (step === 'nights')
    return (
      <InlineSteps title={t('How many nights?')} step="nights" onBack={back}>
        {/* the dates on the card above follow each tap */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, paddingVertical: 6 }}>
          {round('remove', t('One night fewer'), -1, nights <= 1)}
          <Text style={{ minWidth: 70, textAlign: 'center', color: sc.ink, fontSize: 46, lineHeight: 54, fontWeight: '900' }} accessibilityLabel={howLong} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2}>{nights}</Text>
          {round('add', t('One night more'), 1, nights >= 90)}
        </View>
        <StepButton label={t('Done')} onPress={back} />
      </InlineSteps>
    );
  if (step === 'move')
    return (
      <InlineSteps title={t('Where in the trip?')} step="move" onBack={back}>
        <BigAnswer icon="arrow-up" label={t('Earlier')} sub={before ? t('Before {name}', { name: before }) : null} disabled={!onUp} onPress={() => onUp?.()} />
        <BigAnswer icon="arrow-down" label={t('Later')} sub={after ? t('After {name}', { name: after }) : null} disabled={!onDown} onPress={() => onDown?.()} />
      </InlineSteps>
    );
  return (
    <InlineSteps title={t('Change this stay')} step="stay">
      <View style={{ alignSelf: 'flex-start', backgroundColor: season.tone === 'ok' ? c.okBg : season.tone === 'warn' ? c.warnBg : 'transparent', borderRadius: 999, paddingHorizontal: season.tone === 'plain' ? 0 : 8, paddingVertical: 2 }}>
        <Text style={{ color: season.tone === 'ok' ? c.okText : season.tone === 'warn' ? c.warnText : c.sub, fontSize: 15, fontWeight: '800' }}>{season.text}</Text>
      </View>
      <BigAnswer icon="moon-outline" label={t('How many nights')} value={String(nights)} onPress={() => setStep('nights')} />
      {onUp || onDown ? <BigAnswer icon="swap-vertical" label={t('Move it')} sub={t('Earlier or later in the trip')} onPress={() => setStep('move')} /> : null}
      <BigAnswer icon="repeat" label={t('Stay here again')} sub={t('At the end of the trip')} onPress={onStayAgain} />
      <BigAnswer icon="trash-outline" label={t('Remove')} bad onPress={onRemove} />
      {wallet}
    </InlineSteps>
  );
}
