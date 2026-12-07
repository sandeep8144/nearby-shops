/** Websites can't use the phone's fingerprint sensor: fingerprint sign-in is app-only. */
export type BioRole = 'owner' | 'customer';
export type BioLogin = { mobile?: string; email?: string; pin: string; label: string };
export const biometricReady = async () => false;
export const savedBioLogin = async (_role: BioRole): Promise<BioLogin | null> => null;
export const saveBioLogin = async (_role: BioRole, _login: BioLogin) => {};
export const clearBioLogin = async (_role: BioRole) => {};
export const confirmBiometric = async (_prompt: string, _cancel: string) => false;
