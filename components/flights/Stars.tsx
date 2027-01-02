import React from 'react';
import { View } from 'react-native';

/** Apple's own stars end with its map: these carry on behind the card at the foot of the globe. Always the same ones. */
const SKY = Array.from({ length: 90 }, (_, i) => ({ x: (i * 61.803) % 100, y: (i * 37.719 + 11) % 100, s: i % 7 === 0 ? 1.5 : 1, o: 0.35 + ((i * 13) % 50) / 100 }));
export default React.memo(function Stars({ height }: { height: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
      {SKY.map((d, i) => <View key={i} style={{ position: 'absolute', left: `${d.x}%`, top: `${d.y}%`, width: d.s, height: d.s, opacity: d.o, backgroundColor: '#FFFFFF' }} />)}
    </View>
  );
});
