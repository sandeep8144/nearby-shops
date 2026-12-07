import React from 'react';

import { markUnlocked } from '@/lib/appLock';
import { useAuth, type PinRole } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { offerFingerprint, PinSetupModal } from './PinPad';

/**
 * Accounts made before login PINs existed must make one before going on: the PIN is what keeps
 * someone who only knows the mobile number / email out of the account.
 */
export function PinGate({ role }: { role: PinRole }) {
  const { t } = useApp();
  const { user, customer, setPin } = useAuth();
  const who = role === 'owner' ? user : customer;
  if (!who || who.has_pin !== false) return null;
  const label = role === 'owner' ? (user?.email ?? '') : (customer?.mobile ?? '');

  return (
    <PinSetupModal
      visible
      required
      accent={role === 'owner' ? colors.brand : colors.primary}
      title={t('createLoginPin')}
      subtitle={t('createLoginPinNow')}
      onDone={async (pin) => {
        const e = await setPin(role, pin);
        if (e) return t(e.key);
        markUnlocked(role);
        void offerFingerprint(role, { ...(role === 'owner' ? { email: label } : { mobile: label }), pin, label }, t);
        return null;
      }}
    />
  );
}
