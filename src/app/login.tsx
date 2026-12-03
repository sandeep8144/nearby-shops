import { useRouter } from 'expo-router';
import React, { useState } from 'react';

import { AuthLayout, AuthLink } from '@/components/AuthLayout';
import { Banner, Btn, TextField } from '@/components/kit';
import { haptic } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

/** Customer sign-in with mobile number + password. */
export default function CustomerLogin() {
  const { t } = useApp();
  const { customerSignIn } = useAuth();
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (mobile.length !== 10) return setError(t('invalidMobile'));
    if (!password) return setError(t('required'));
    setBusy(true);
    setError(null);
    const err = await customerSignIn(mobile, password);
    setBusy(false);
    if (err) {
      haptic('warning');
      return setError(t(err === 'loginFailedEmail' ? 'loginFailedMobile' : err));
    }
    haptic('success');
    router.replace('/customer');
  };

  return (
    <AuthLayout
      theme="customer"
      title={t('customerSignInTitle')}
      subtitle={t('customerSignInSub')}
      footer={
        <>
          <Btn title={t('signIn')} icon="log-in-outline" onPress={submit} loading={busy} style={{ backgroundColor: colors.primary, borderColor: colors.primary }} />
          <AuthLink text={t('noCustomerAccount')} color={colors.primary} onPress={() => router.replace('/customer-register')} />
        </>
      }
    >
      <TextField
        label={t('mobile')}
        prefix="+91"
        value={mobile}
        onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="98765 43210"
      />
      <TextField label={t('password')} icon="lock-closed-outline" value={password} onChangeText={setPassword} secure autoComplete="password" onSubmitEditing={submit} />
      {error && <Banner tone="error" text={error} />}
    </AuthLayout>
  );
}
