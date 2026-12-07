import type { StyleProp, ViewStyle } from 'react-native';

import type { CategoryId, LatLng } from '@/lib/types';
import type { MapMark } from './map/leafletHtml';

export type MapShop = { id: string; name: string; category: CategoryId; latitude: number; longitude: number; is_open: boolean };

export type ShopMapProps = {
  center: LatLng;
  shops?: MapShop[];
  selectedId?: string | null;
  radius?: number;
  showRadius?: boolean;
  onShopPress?: (shop: MapShop) => void;
  /** Owner mode: a single draggable pin. */
  pin?: LatLng;
  onPinChange?: (p: LatLng) => void;
  style?: StyleProp<ViewStyle>;
  zoomDelta?: number;
  /** Live tracking markers; the map zooms to fit them. */
  marks?: MapMark[];
};
