import React, { useState } from 'react';
import { View } from 'react-native';
import { t } from '../../lib/i18n';
import { BigAnswer, useStepColors } from '../Steps';
import { InlineSteps } from './StepParts';

export type TripTool = {
  icon: React.ComponentProps<typeof BigAnswer>['icon'];
  label: string;
  sub?: string;
  /** it removes something */
  bad?: boolean;
  onPress?: () => void;
  /** or what it opens: the next question's answers */
  items?: TripTool[];
  /** under those answers */
  foot?: React.ReactNode;
};

/** A trip's tools, one question at a time: what do you need, then the short list for it (Oliver, 1 Jan 2027). */
export function TripTools({ width, tools }: { width: number; tools: TripTool[] }) {
  const c = useStepColors();
  const [path, setPath] = useState<string[]>([]);
  // by name, so the list is always today's: a hotel added or taken out changes what is in it
  let open: TripTool | null = null;
  let list = tools;
  for (const label of path) {
    const next = list.find((x) => x.label === label);
    if (!next?.items) break;
    open = next;
    list = next.items;
  }
  const back = React.useCallback(() => setPath((p) => p.slice(0, -1)), []);
  const inner = width - 32;
  const w = inner >= 560 ? Math.floor((inner - 8) / 2) : inner;
  return (
    <View style={{ borderRadius: 26, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 15 }}>
      <InlineSteps title={open ? open.label : t('What do you need?')} step={path.join('/')} onBack={open ? back : null}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {list.map((x) => (
            <View key={x.label} style={{ width: w }}>
              <BigAnswer icon={x.icon} label={x.label} sub={x.sub} bad={x.bad} onPress={() => (x.items ? setPath((p) => [...p, x.label]) : x.onPress?.())} />
            </View>
          ))}
        </View>
        {open?.foot}
      </InlineSteps>
    </View>
  );
}
