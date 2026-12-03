import { Linking, Platform } from 'react-native';

import type { LatLng } from './types';

export function openDirections(to: LatLng, label: string) {
  const { latitude: lat, longitude: lng } = to;
  const name = encodeURIComponent(label);
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}&q=${name}&dirflg=w`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
  Linking.openURL(url).catch(() => {});
}

export function callNumber(mobile: string) {
  Linking.openURL(`tel:${mobile}`).catch(() => {});
}
