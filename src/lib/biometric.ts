import { requireOptionalNativeModule } from 'expo';
import * as SecureStore from 'expo-secure-store';

/**
 * Fingerprint / face sign-in. After a PIN sign-in the person can let this phone remember their
 * login + PIN in the keystore; next time a fingerprint unlocks them instead of typing the PIN.
 *
 * expo-local-authentication is a native module that only exists in app builds made after it
 * was added, so it is loaded lazily: on older installs fingerprint simply isn't offered.
 */
type LA = typeof import('expo-local-authentication');
let mod: LA | null | undefined;
function la(): LA | null {
  if (mod === undefined) {
    mod = null;
    try {
      // Look first, without throwing: on an APK built before fingerprint support the native
      // part is missing, and loading the JS package there would crash the app.
      if (requireOptionalNativeModule('ExpoLocalAuthentication')) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        mod = require('expo-local-authentication') as LA;
      }
    } catch {
      mod = null;
    }
  }
  return mod;
}

/**
 * Fingerprint is switched off for now: every fingerprint button, switch, lock and prompt checks
 * biometricReady(), so they all stay hidden. Set to true to bring it back (needs an APK with
 * expo-local-authentication).
 */
export const FINGERPRINT_ENABLED = false;

export type BioRole = 'owner' | 'customer' | 'admin';
/** Owners and customers keep their PIN; admins keep their password (admin app only). */
export type BioLogin = { mobile?: string; email?: string; pin: string; password?: string; label: string };
const key = (role: BioRole) => `ns.bio.${role}`;

/** The phone has a fingerprint (or face) sensor with at least one finger saved. */
export async function biometricReady(): Promise<boolean> {
  if (!FINGERPRINT_ENABLED) return false;
  const m = la();
  if (!m) return false;
  try {
    return (await m.hasHardwareAsync()) && (await m.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function savedBioLogin(role: BioRole): Promise<BioLogin | null> {
  try {
    const raw = await SecureStore.getItemAsync(key(role));
    return raw ? (JSON.parse(raw) as BioLogin) : null;
  } catch {
    return null;
  }
}

export const saveBioLogin = (role: BioRole, login: BioLogin) => SecureStore.setItemAsync(key(role), JSON.stringify(login));
export const clearBioLogin = (role: BioRole) => SecureStore.deleteItemAsync(key(role)).catch(() => {});

/** Shows the system fingerprint prompt. */
export async function confirmBiometric(prompt: string, cancel: string): Promise<boolean> {
  if (!FINGERPRINT_ENABLED) return false;
  const m = la();
  if (!m) return false;
  try {
    const r = await m.authenticateAsync({ promptMessage: prompt, cancelLabel: cancel, disableDeviceFallback: true });
    return r.success;
  } catch {
    return false;
  }
}
