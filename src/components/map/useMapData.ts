import { useMemo } from 'react';

import { NEARBY_RADIUS_M } from '@/lib/geo';
import { colors } from '@/lib/theme';
import type { ShopMapProps } from '../ShopMap.types';
import { type MapData, zoomFromDelta } from './leafletHtml';

/** Turns ShopMap props into the data sent to the map page, and handles messages coming back. */
export function useMapData(props: ShopMapProps) {
  const { center, shops = [], selectedId = null, radius = NEARBY_RADIUS_M, showRadius = false, pin = null, zoomDelta = 0.022, marks } = props;
  const data: MapData = useMemo(
    () => ({
      center,
      zoom: zoomFromDelta(zoomDelta),
      shops: shops.map(({ id, name, category, latitude, longitude, is_open }) => ({ id, name, category, latitude, longitude, is_open })),
      selectedId,
      radius,
      showRadius,
      pin,
      marks: marks ?? [],
      colors: { open: colors.open, closed: colors.closed, brand: colors.brand },
    }),
    [center, zoomDelta, shops, selectedId, radius, showRadius, pin, marks],
  );

  const onMessage = (raw: string) => {
    let msg: { type: string; id?: string; latitude?: number; longitude?: number };
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'shop' && msg.id) {
      const shop = shops.find((s) => s.id === msg.id);
      if (shop) props.onShopPress?.(shop);
    } else if (msg.type === 'pin' && msg.latitude != null && msg.longitude != null) {
      props.onPinChange?.({ latitude: msg.latitude, longitude: msg.longitude });
    }
  };

  return { data, onMessage };
}
