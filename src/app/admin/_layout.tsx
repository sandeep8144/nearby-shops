import { Stack } from 'expo-router';
import React, { useState } from 'react';

import { AuthLayout } from '@/components/AuthLayout';
import { Banner, Btn, TextField } from '@/components/kit';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';

/**
 * Platform admin area. Not linked anywhere in the app — open /admin (web) or
 * nearbyshops://admin (phone). Only accounts created with `npm run admin:create` get in.
 */
export default function AdminLayout() {
  const { admin } = useAuth();
  if (!admin) return <AdminLogin />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F1F5F9' } }} />;
}

function AdminLogin() {
  const { t } = useApp();
  const { adminSignIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const err = await adminSignIn(email, password);
    setBusy(false);
    if (err) setError(t(err));
  };

  return (
    <AuthLayout
      theme="admin"
      title="Admin console"
      subtitle="Restricted area. Every sign-in is recorded with this device and IP address."
      footer={<Btn title="Sign in" icon="shield-checkmark-outline" onPress={submit} loading={busy} style={{ backgroundColor: '#1E293B', borderColor: '#1E293B' }} />}
    >
      <TextField label="Admin email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <TextField label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure autoComplete="password" onSubmitEditing={submit} />
      {error && <Banner tone="error" text={error} />}
    </AuthLayout>
  );
}
