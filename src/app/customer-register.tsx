import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthLayout, AuthLink } from '@/components/AuthLayout';
import { Banner, Btn, TextField } from '@/components/kit';
import { haptic, type IconName } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

/** Customer registration: once done, this phone stays signed in until logout. */
export default function CustomerRegister() {
  const { t } = useApp();
  const { customerRegister } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) return setError(t('required'));
    if (mobile.length !== 10) return setError(t('invalidMobile'));
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('invalidEmail'));
    if (password.length < 6) return setError(t('weakPassword'));
    setBusy(true);
    setError(null);
    const err = await customerRegister({ name, mobile, email, password });
    setBusy(false);
    if (err) {
      haptic('warning');
      return setError(t(err));
    }
    haptic('success');
    router.replace('/customer');
  };

  return (
    <AuthLayout
      theme="customer"
      title={t('registerCustomerTitle')}
      subtitle={t('registerCustomerSub')}
      footer={
        <>
          <Btn title={t('createAccount')} icon="person-add-outline" onPress={submit} loading={busy} style={{ backgroundColor: colors.primary, borderColor: colors.primary }} />
          <AuthLink text={t('haveCustomerAccount')} color={colors.primary} onPress={() => router.replace('/login')} />
        </>
      }
    >
      <View style={s.perks}>
        <Perk icon="location-outline" text={t('nearbyWithin')} />
        <Perk icon="pricetags-outline" text={t('price')} />
        <Perk icon="walk-outline" text={t('pickupOnly')} />
      </View>
      <TextField label={t('yourName')} icon="person-outline" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" placeholder="Priya" />
      <TextField
        label={t('mobile')}
        prefix="+91"
        value={mobile}
        onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="98765 43210"
      />
      <TextField label={t('emailOptional')} icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <TextField label={t('password')} icon="lock-closed-outline" value={password} onChangeText={setPassword} secure hint={t('passwordHint')} autoComplete="new-password" />
      <Text style={s.privacy}>{t('customerLoginSub')}</Text>
      {error && <Banner tone="error" text={error} />}
    </AuthLayout>
  );
}

function Perk({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={s.perk}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={s.perkText} numberOfLines={2}>
        {text}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  perks: { flexDirection: 'row', gap: 8 },
  perk: { flex: 1, alignItems: 'center', gap: 6, padding: 10, borderRadius: 14, backgroundColor: colors.primarySoft },
  perkText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark, textAlign: 'center' },
  privacy: { fontSize: 12, color: colors.muted, lineHeight: 17 },
});
