import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useRef } from 'react';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { NEARBY_RADIUS_M } from '@/lib/geo';
import { colors, themed } from '@/lib/theme';
import { CATEGORY_ICON } from './kit';
import type { ShopMapProps } from './ShopMap.types';
import { ShopRadar } from './ShopRadar';

export type { MapShop, ShopMapProps } from './ShopMap.types';

/**
 * Google Maps needs an API key in standalone Android builds (Expo Go has its own).
 * Without one the native map would crash, so fall back to the radar view.
 */
const NATIVE_MAP_AVAILABLE =
  Platform.OS !== 'android' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient || !!Constants.expoConfig?.extra?.googleMapsKey;

export function ShopMap(props: ShopMapProps) {
  return NATIVE_MAP_AVAILABLE ? <NativeShopMap {...props} /> : <ShopRadar {...props} />;
}

function NativeShopMap({
  center,
  shops = [],
  selectedId,
  radius = NEARBY_RADIUS_M,
  showRadius,
  onShopPress,
  pin,
  onPinChange,
  style,
  zoomDelta = 0.022,
}: ShopMapProps) {
  const ref = useRef<MapView>(null);
  const { latitude, longitude } = center;
  useEffect(() => {
    ref.current?.animateToRegion({ latitude, longitude, latitudeDelta: zoomDelta, longitudeDelta: zoomDelta }, 500);
  }, [latitude, longitude, zoomDelta]);

  return (
    <MapView
      ref={ref}
      style={[StyleSheet.absoluteFill, style]}
      initialRegion={{ ...center, latitudeDelta: zoomDelta, longitudeDelta: zoomDelta }}
      showsUserLocation
      showsMyLocationButton={false}
      toolbarEnabled={false}
    >
      {showRadius && (
        <Circle center={center} radius={radius} strokeColor="rgba(11,122,94,0.6)" strokeWidth={1.5} fillColor="rgba(11,122,94,0.06)" />
      )}
      {shops.map((s) => {
        const tint = s.is_open ? colors.open : colors.closed;
        const selected = s.id === selectedId;
        return (
          <Marker
            key={`${s.id}-${s.is_open}-${selected}`}
            coordinate={{ latitude: s.latitude, longitude: s.longitude }}
            onPress={() => onShopPress?.(s)}
            tracksViewChanges={false}
            title={s.name}
            zIndex={selected ? 10 : 1}
          >
            <View style={[m.pin, { borderColor: tint }, selected && m.pinSelected, selected && { backgroundColor: tint }]}>
              <MaterialCommunityIcons name={CATEGORY_ICON[s.category]} size={selected ? 20 : 16} color={selected ? '#fff' : tint} />
            </View>
          </Marker>
        );
      })}
      {pin && <Marker coordinate={pin} draggable onDragEnd={(e) => onPinChange?.(e.nativeEvent.coordinate)} pinColor={colors.brand} />}
    </MapView>
  );
}

const m = themed(() => StyleSheet.create({
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinSelected: { width: 42, height: 42, borderRadius: 21, borderColor: '#fff' },
}));
