/** Websites can't use the phone's fingerprint sensor: fingerprint sign-in is app-only. */
export const FINGERPRINT_ENABLED = false;
export type BioRole = 'owner' | 'customer' | 'admin';
/** Owners and customers keep their PIN; admins keep their password (admin app only). */
export type BioLogin = { mobile?: string; email?: string; pin: string; password?: string; label: string };
export const biometricReady = async () => false;
export const savedBioLogin = async (_role: BioRole): Promise<BioLogin | null> => null;
export const saveBioLogin = async (_role: BioRole, _login: BioLogin) => {};
export const clearBioLogin = async (_role: BioRole) => {};
export const confirmBiometric = async (_prompt: string, _cancel: string) => false;
