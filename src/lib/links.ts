import { Linking, Platform } from 'react-native';

import type { LatLng } from './types';

/** Opens Google Maps with directions from where the person is to the shop. */
export function openDirections(to: LatLng, label: string) {
  const { latitude: lat, longitude: lng } = to;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&dir_action=navigate`;
  if (Platform.OS === 'ios') {
    // Google Maps app if installed, otherwise Google Maps in the browser.
    const app = `comgooglemaps://?daddr=${lat},${lng}&q=${encodeURIComponent(label)}&directionsmode=driving`;
    Linking.openURL(app).catch(() => Linking.openURL(web).catch(() => {}));
    return;
  }
  // Android opens this link straight in the Google Maps app; the web opens a new tab.
  Linking.openURL(web).catch(() => {});
}

export function callNumber(mobile: string) {
  Linking.openURL(`tel:${mobile}`).catch(() => {});
}
