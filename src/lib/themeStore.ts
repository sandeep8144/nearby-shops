import * as SecureStore from 'expo-secure-store';

// Read synchronously at startup so the very first frame already uses the person's colours.
const KEY = 'ns.theme';

export const themeStore = {
  read(): string | null {
    try {
      return SecureStore.getItem(KEY);
    } catch {
      return null;
    }
  },
  write(value: string) {
    try {
      SecureStore.setItem(KEY, value);
    } catch {
      // not fatal: the theme simply resets on next launch
    }
  },
};
