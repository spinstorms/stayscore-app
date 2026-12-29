import { Ionicons } from '../lib/SystemIcon';
import { floatLight } from '../lib/theme';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../lib/TText';

import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';

/**
 * The map controls down the left of every board (map style, locate, +, -, close), one size and one rule everywhere
 * (Oliver's Duo 12 Dec: the X and the + and - ran down into the fade, half hidden, on the flight board and the Around
 * board). The rail never goes below `bottom` (the top of the fade, the chips or the panel):
 *   1. all the buttons in a column when they fit;
 *   2. else the + and - go first (pinch still zooms);
 *   3. else the rest in a row, which is always short enough.
 * Buttons are never squeezed or clipped.
 */
export const RAIL_BTN = 44;
export const RAIL_W = 52;
const PAD = 6;
const GAP = 2;

export type RailButton = { k: string; icon: string; label: string; onPress: () => void; /** said for a moment after a tap: what is on now (Oliver 20 Dec: "not obvious what they do") */ done?: string; size?: number; /** dropped first when there's no room (zoom) */ optional?: boolean };

/** how tall the rail will be, and what it shows, for a column starting at `top` that must end above `bottom` */
export function railLayout(buttons: RailButton[], top: number, bottom: number): { shown: RailButton[]; row: boolean; height: number } {
  const colH = (n: number) => PAD * 2 + n * RAIL_BTN + Math.max(0, n - 1) * GAP;
  const room = bottom - top;
  if (colH(buttons.length) <= room) return { shown: buttons, row: false, height: colH(buttons.length) };
  const must = buttons.filter((b) => !b.optional);
  if (colH(must.length) <= room) {
    // optional buttons one at a time, in order, while they fit: the tent board's keep-screen-on toggle comes before
    // zoom, and it vanished with zoom on the open Duo (QA 13 Dec 2026), when all of them went at once
    const keep = new Set(must);
    for (const b of buttons) {
      if (!b.optional) continue;
      if (colH(keep.size + 1) > room) break;
      keep.add(b);
    }
    // zoom in and out come as a pair or not at all (a lone + looked broken)
    const zin = buttons.find((b) => b.k === 'in');
    const zout = buttons.find((b) => b.k === 'out');
    if (zin && zout && keep.has(zin) !== keep.has(zout)) {
      keep.delete(zin);
      keep.delete(zout);
    }
    const shown = buttons.filter((b) => keep.has(b));
    return { shown, row: false, height: colH(shown.length) };
  }
  return { shown: must, row: true, height: RAIL_BTN + PAD * 2 };
}

/** how wide the rail is (52 as a column, wider as a row), for laying things out beside it */
export function railWidth(buttons: RailButton[], top: number, bottom: number): number {
  const { shown, row } = railLayout(buttons, top, bottom);
  return row ? PAD * 2 + shown.length * RAIL_BTN + (shown.length - 1) * GAP : RAIL_W;
}

export function MapRail({ buttons, top, left, right, bottom }: { buttons: RailButton[]; top: number; left?: number; /** from the right edge instead */ right?: number; bottom: number }) {
  const { shown, row } = railLayout(buttons, top, bottom);
  // hold a button to see what it does (Oliver 19 Dec on the folded Duo: "what do all the buttons do?")
  const [tip, setTip] = useState<string | null>(null);
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(null), 2200);
    return () => clearTimeout(id);
  }, [tip]);
  return (
    <>
    {tip ? (
      <View pointerEvents="none" style={{ position: 'absolute', top: row ? top + RAIL_BTN + PAD * 2 + 8 : top, ...(right != null ? { right: row ? right : right + RAIL_W + 8 } : { left: row ? left ?? 0 : (left ?? 0) + RAIL_W + 8 }), maxWidth: 260, backgroundColor: 'rgba(11,10,9,0.9)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, zIndex: 50 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>{tip}</Text>
      </View>
    ) : null}
    <View
      style={{
        position: 'absolute',
        top,
        ...(right != null ? { right } : { left: left ?? 0 }),
        backgroundColor: floatLight(0.94),
        borderRadius: 26,
        alignItems: 'center',
        gap: GAP,
        ...(row ? { flexDirection: 'row', paddingHorizontal: PAD, height: RAIL_BTN + PAD * 2 } : { paddingVertical: PAD, width: RAIL_W }),
      }}
    >
      {shown.map((b) => (
        <Pressable
          key={b.k}
          onPress={() => {
            lightImpact();
            b.onPress();
            if (b.done) setTip(t(b.done));
          }}
          onLongPress={() => {
            lightImpact();
            setTip(t(b.label));
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t(b.label)}
          style={{ width: RAIL_BTN, height: RAIL_BTN, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={b.icon as never} size={b.size ?? 22} color="#1B1A17" />
        </Pressable>
      ))}
    </View>
    </>
  );
}
