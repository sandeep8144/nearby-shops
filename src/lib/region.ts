import { getCalendars, getLocales } from 'expo-localization';
import * as Location from 'expo-location';

import { isLangCode, langInfo, type LangCode } from '@/i18n/languages';

export type Region = {
  inIndia: boolean;
  /** Best language for this place, e.g. Odisha → 'or'. */
  suggested: LangCode;
  /** State / province name when known from location, e.g. "Odisha". */
  place?: string;
};

/** Main language of each Indian state / union territory we support. Others default to Hindi. */
const STATE_LANG: [RegExp, LangCode][] = [
  [/odisha|orissa/i, 'or'],
  [/west bengal|tripura/i, 'bn'],
  [/tamil nadu|puducherry|pondicherry/i, 'ta'],
  [/andhra pradesh|telangana/i, 'te'],
  [/karnataka/i, 'kn'],
  [/kerala|lakshadweep/i, 'ml'],
  [/maharashtra|goa/i, 'mr'],
  [/gujarat|dadra|daman|diu/i, 'gu'],
  [/punjab|chandigarh/i, 'pa'],
];

function deviceLang(): string | undefined {
  try {
    return getLocales()[0]?.languageCode ?? undefined;
  } catch {
    return undefined;
  }
}

/** Instant guess with no permission: phone region / time zone. */
export function quickRegion(): Region {
  let region: string | null | undefined;
  let tz: string | null | undefined;
  try {
    region = getLocales()[0]?.regionCode;
    tz = getCalendars()[0]?.timeZone;
  } catch {
    // ignore
  }
  const inIndia = region === 'IN' || tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta';
  const dev = deviceLang();
  if (inIndia) {
    // Respect an Indian language the phone is already set to; otherwise Hindi.
    const suggested = dev && isLangCode(dev) && langInfo(dev).indian && dev !== 'en' ? dev : 'hi';
    return { inIndia, suggested };
  }
  return { inIndia, suggested: dev && isLangCode(dev) ? dev : 'en' };
}

/**
 * Precise answer from the device location: the Indian state decides the language.
 * Asks for location permission (the app needs it anyway to find nearby shops).
 */
export async function detectRegion(): Promise<Region> {
  const quick = quickRegion();
  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted' && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return quick;
    const pos =
      (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    const [addr] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    if (!addr) return quick;
    const inIndia = addr.isoCountryCode === 'IN';
    if (!inIndia) return { inIndia: false, suggested: quick.inIndia ? 'en' : quick.suggested, place: addr.country ?? undefined };
    const state = addr.region ?? '';
    const match = STATE_LANG.find(([re]) => re.test(state));
    return { inIndia: true, suggested: match ? match[1] : 'hi', place: state || undefined };
  } catch {
    return quick; // e.g. reverse geocoding unavailable on web
  }
}
