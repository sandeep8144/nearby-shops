import * as SecureStore from 'expo-secure-store';

export type Role = 'owner' | 'customer' | 'admin';

// Login tokens live in the device keychain / keystore, so people stay signed in across
// restarts without other apps being able to read them. Owner and customer are separate.
const KEYS: Record<Role, { token: string; profile: string }> = {
  owner: { token: 'ns.token', profile: 'ns.owner' },
  customer: { token: 'ns.ctoken', profile: 'ns.customer' },
  admin: { token: 'ns.atoken', profile: 'ns.admin' },
};

const cache: Partial<Record<Role, string | null>> = {};

export const tokenStore = {
  async getToken(role: Role) {
    if (cache[role] === undefined) cache[role] = await SecureStore.getItemAsync(KEYS[role].token);
    return cache[role] ?? null;
  },
  async getProfile<T>(role: Role): Promise<T | null> {
    const raw = await SecureStore.getItemAsync(KEYS[role].profile);
    return raw ? (JSON.parse(raw) as T) : null;
  },
  async save(role: Role, token: string, profile: unknown) {
    cache[role] = token;
    await SecureStore.setItemAsync(KEYS[role].token, token);
    await SecureStore.setItemAsync(KEYS[role].profile, JSON.stringify(profile));
  },
  async saveProfile(role: Role, profile: unknown) {
    await SecureStore.setItemAsync(KEYS[role].profile, JSON.stringify(profile));
  },
  async clear(role: Role) {
    cache[role] = null;
    await SecureStore.deleteItemAsync(KEYS[role].token);
    await SecureStore.deleteItemAsync(KEYS[role].profile);
  },
};
