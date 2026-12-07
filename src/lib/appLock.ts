import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

export type LockRole = 'owner' | 'customer' | 'admin';

/**
 * App lock: a login saved on the phone still needs the PIN each time the app is opened,
 * and again after it has been in the background for a while. Signing in / registering with a
 * PIN in this run of the app counts as unlocked.
 */
const AWAY_MS = 2 * 60 * 1000;
const unlocked: Record<LockRole, boolean> = { owner: false, customer: false, admin: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function markUnlocked(role: LockRole) {
  unlocked[role] = true;
  emit();
}

let leftAt = 0;
AppState.addEventListener('change', (st) => {
  if (st === 'background') leftAt = Date.now();
  else if (st === 'active' && leftAt && Date.now() - leftAt > AWAY_MS) {
    leftAt = 0;
    unlocked.owner = false;
    unlocked.customer = false;
    unlocked.admin = false;
    emit();
  }
});

export function useUnlocked(role: LockRole) {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => unlocked[role],
  );
}
