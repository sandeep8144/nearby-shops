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

/**
 * Downloads a bill / report. The server gives a 10-minute link; on phones the browser saves the
 * file (PDF or Excel-ready CSV), on the website it downloads straight away.
 */
export async function openDownload(getLink: () => Promise<{ url: string }>): Promise<boolean> {
  try {
    const { url } = await getLink();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      // The file is sent as an attachment, so this downloads without leaving the page.
      window.location.href = url;
      return true;
    }
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
