import { forwardRef, useImperativeHandle } from 'react';
import type { HotelMapProps, NativeHotelMapHandle } from './types';

/** Web: no native map; the screen uses the dot map instead. */
export const nativeMapAvailable = false;

export const NativeHotelMap = forwardRef<NativeHotelMapHandle, HotelMapProps>(
  function NativeHotelMapWeb(_props, ref) {
    useImperativeHandle(ref, () => ({
      flyToBounds() {},
      flyToHotel() {},
    }));
    return null;
  }
);
