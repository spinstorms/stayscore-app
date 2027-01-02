import { AppleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useState } from 'react';
import { onMapInsetChange, onMapLeadingInsetChange } from '../../lib/widgetSync';

type Props = React.ComponentProps<typeof AppleMaps.View>;

/**
 * Apple's map with picture pins (logo plates, flags). If its very first draw already has one, Apple's map shows no labels
 * at all from then on. That is what happened the second time a map was opened, when the pictures were ready at once: the
 * Passport flags and the comparison map's hotels were gone (24 Dec 2026). So the pictures go on a moment after the map;
 * text labels are fine from the start. Use this instead of AppleMaps.View wherever the annotations have icons.
 */
export default function ApplePinMap({ annotations, ...rest }: Props) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOn(true), 350);
    return () => clearTimeout(id);
  }, []);
  // the map reads how much a side panel covers only when it redraws: a changed value makes it
  const [draws, setDraws] = useState(0);
  useEffect(() => onMapLeadingInsetChange(() => setDraws((n) => n + 1)), []);
  useEffect(() => onMapInsetChange(() => setDraws((n) => n + 1)), []);
  const properties = useMemo(() => ({ ...rest.properties, stayoddsLeadingInset: draws }) as never, [rest.properties, draws]);
  const shown = useMemo(() => (on ? annotations : annotations?.filter((a) => !a.icon)), [on, annotations]);
  return <AppleMaps.View {...rest} properties={properties} annotations={shown} />;
}
