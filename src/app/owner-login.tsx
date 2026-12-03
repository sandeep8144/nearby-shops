import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';

import { AuthLayout } from '@/components/AuthLayout';
import { Banner, Btn, Tap, TextField } from '@/components/kit';
import { haptic } from '@/components/ui';
import type { StringKey } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function OwnerLogin() {
  const { t } = useApp();
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('invalidEmail'));
    if (password.length < 6) return setError(t('weakPassword'));
    setBusy(true);
    setError(null);
    const err = await signIn(email, password);
    setBusy(false);
    if (err) {
      haptic('warning');
      setError(t(err as StringKey) ?? err);
      return;
    }
    haptic('success');
    router.replace('/owner');
  };

  return (
    <AuthLayout
      theme="owner"
      title={t('signInTitle')}
      subtitle={t('signInSub')}
      footer={
        <>
          <Btn title={t('signIn')} icon="log-in-outline" onPress={submit} loading={busy} />
          <Tap onPress={() => router.replace('/owner-register')} style={{ alignItems: 'center', paddingVertical: 6 }}>
            <Text style={{ color: colors.brand, fontWeight: '700' }}>{t('noAccount')}</Text>
          </Tap>
        </>
      }
    >
      <TextField label={t('email')} icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
      <TextField label={t('password')} icon="lock-closed-outline" value={password} onChangeText={setPassword} secure autoComplete="password" placeholder="••••••" onSubmitEditing={submit} />
      {error && <Banner tone="error" text={error} />}
    </AuthLayout>
  );
}
