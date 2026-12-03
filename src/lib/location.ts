import * as Location from 'expo-location';

import type { LatLng } from './types';

/** Asks permission and returns the precise current position plus a readable address. */
export async function detectLocation(): Promise<{ loc: LatLng; address: string } | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const loc = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  return { loc, address: await addressFor(loc) };
}

export async function addressFor(p: LatLng): Promise<string> {
  try {
    const [a] = await Location.reverseGeocodeAsync(p);
    if (!a) return '';
    const parts = [a.name, a.street, a.district, a.city, a.postalCode].filter((v): v is string => !!v);
    return parts.filter((v, i) => parts.indexOf(v) === i).join(', ');
  } catch {
    return '';
  }
}
