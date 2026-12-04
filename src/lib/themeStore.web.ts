// Web: the browser's localStorage (synchronous, like the native keychain read).
const KEY = 'ns.theme';

export const themeStore = {
  read(): string | null {
    try {
      return globalThis.localStorage?.getItem(KEY) ?? null;
    } catch {
      return null;
    }
  },
  write(value: string) {
    try {
      globalThis.localStorage?.setItem(KEY, value);
    } catch {
      // private mode etc.
    }
  },
};
