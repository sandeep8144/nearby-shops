import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type DeviceInfo = {
  device_id: string;
  device_name: string;
  platform: string;
  os_version: string;
  app_version: string;
};

const KEY = 'ns.device_id';
let cached: DeviceInfo | null = null;

async function installId(): Promise<string> {
  const get = Platform.OS === 'web' ? async () => globalThis.localStorage?.getItem(KEY) ?? null : () => SecureStore.getItemAsync(KEY);
  const existing = await get();
  if (existing) return existing;
  const id = `${Platform.OS}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, id);
  else await SecureStore.setItemAsync(KEY, id);
  return id;
}

/**
 * Phone details sent when someone signs in, so the server can recognise this device
 * (shown to the admin) and keep it signed in until they log out.
 */
export async function getDeviceInfo(): Promise<DeviceInfo> {
  if (cached) return cached;
  const name = [Device.brand, Device.modelName].filter(Boolean).join(' ') || (Platform.OS === 'web' ? 'Web browser' : 'Phone');
  cached = {
    device_id: await installId(),
    device_name: name.slice(0, 120),
    platform: Platform.OS,
    os_version: `${Device.osName ?? Platform.OS} ${Device.osVersion ?? ''}`.trim().slice(0, 40),
    app_version: Constants.expoConfig?.version ?? '1.0.0',
  };
  return cached;
}
