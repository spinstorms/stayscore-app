/**
 * A share card drawn at the size it is shared (1080 or 1920 dots across) and shrunk to fit the preview, so the saved
 * picture is as sharp on a small phone as on an iPad (26 Dec 2026: a story from an iPhone came out about 600 across).
 */
import React, { useState } from 'react';
import { PixelRatio, type StyleProp, View, type ViewStyle } from 'react-native';
import ViewShot from 'react-native-view-shot';

export function FullSizeShot({ shotRef, dots, previewW, style, children }: { shotRef: React.RefObject<React.ComponentRef<typeof ViewShot> | null>; dots: 1080 | 1920; previewW: number; style?: StyleProp<ViewStyle>; children: (w: number) => React.ReactNode }) {
  const full = dots / PixelRatio.get();
  const shrink = previewW / full;
  const [h, setH] = useState(0);
  return (
    <View style={[style, { width: previewW, height: h * shrink }]}>
      <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, top: 0, width: full, transformOrigin: 'top left', transform: [{ scale: shrink }] }}>
        <ViewShot ref={shotRef} options={{ format: 'jpg', quality: 0.92, result: 'tmpfile' }}>
          {children(full)}
        </ViewShot>
      </View>
    </View>
  );
}
