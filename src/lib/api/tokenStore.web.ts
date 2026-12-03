// Web fallback: browsers have no secure keychain, so use localStorage.
export type Role = 'owner' | 'customer' | 'admin';

const KEYS: Record<Role, { token: string; profile: string }> = {
  owner: { token: 'ns.token', profile: 'ns.owner' },
  customer: { token: 'ns.ctoken', profile: 'ns.customer' },
  admin: { token: 'ns.atoken', profile: 'ns.admin' },
};
const ls = () => globalThis.localStorage;

export const tokenStore = {
  async getToken(role: Role) {
    return ls()?.getItem(KEYS[role].token) ?? null;
  },
  async getProfile<T>(role: Role): Promise<T | null> {
    const raw = ls()?.getItem(KEYS[role].profile);
    return raw ? (JSON.parse(raw) as T) : null;
  },
  async save(role: Role, token: string, profile: unknown) {
    ls()?.setItem(KEYS[role].token, token);
    ls()?.setItem(KEYS[role].profile, JSON.stringify(profile));
  },
  async saveProfile(role: Role, profile: unknown) {
    ls()?.setItem(KEYS[role].profile, JSON.stringify(profile));
  },
  async clear(role: Role) {
    ls()?.removeItem(KEYS[role].token);
    ls()?.removeItem(KEYS[role].profile);
  },
};
