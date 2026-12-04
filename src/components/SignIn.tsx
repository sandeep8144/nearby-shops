import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import type { StringKey } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { AuthLayout, AuthLink } from './AuthLayout';
import { Banner, Tap, TextField } from './kit';
import { haptic, type IconName } from './ui';

export type SignInRole = 'customer' | 'owner';

/**
 * One sign-in screen for customers and shop owners. No password: the mobile number and email
 * OR the email is enough. Older accounts can still use their password.
 */
export function SignIn({ initialRole }: { initialRole: SignInRole }) {
  const { t } = useApp();
  const { signIn, customerSignIn } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<SignInRole>(initialRole);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [usePassword, setUsePassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isShop = role === 'owner';
  const kind = parseLogin(login);

  const submit = async () => {
    if (!kind) return setError(t('invalidMobileOrEmail'));
    // Older accounts with a password: shops use their email, customers their mobile number.
    if (usePassword) {
      if (isShop && kind.type !== 'email') return setError(t('invalidEmail'));
      if (!isShop && kind.type !== 'mobile') return setError(t('invalidMobile'));
      if (!password) return setError(t('required'));
    }
    setBusy(true);
    setError(null);
    const proof = { [kind.type]: kind.value, ...(usePassword ? { password } : {}) };
    const err = isShop ? await signIn(proof) : await customerSignIn(proof);
    setBusy(false);
    if (err) {
      haptic('warning');
      const key: StringKey = err === 'loginFailedEmail' ? (usePassword ? (isShop ? 'loginFailedEmail' : 'loginFailedMobile') : 'loginNotFound') : err;
      return setError(t(key));
    }
    haptic('success');
    router.replace(isShop ? '/owner' : '/customer');
  };

  return (
    <AuthLayout
      theme={role}
      title={t('customerSignInTitle')}
      subtitle={isShop ? t('signInSub') : t('roleCustomerHint')}
      footer={
        <>
          <Tap onPress={busy ? undefined : submit}>
            <LinearGradient colors={isShop ? [colors.brand, colors.brandDark] : [colors.primary, colors.primaryDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.cta}>
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="log-in-outline" size={19} color="#fff" />
                  <Text style={s.ctaText}>{t('signIn')}</Text>
                </>
              )}
            </LinearGradient>
          </Tap>
          <AuthLink
            text={`${t('newHere')} ${isShop ? t('registerShopShort') : t('createCustomerAccount')} →`}
            onPress={() => router.replace(isShop ? '/owner-register' : '/customer-register')}
          />
        </>
      }
    >
      <Text style={s.overline}>{t('signInAs')}</Text>
      <RoleSwitch
        role={role}
        onChange={(r) => {
          setRole(r);
          setError(null);
        }}
      />

      <Animated.View key={`${role}-${usePassword}`} entering={FadeInDown.duration(300)} layout={LinearTransition} style={{ gap: 14 }}>
        {/* One box: the icon switches between phone and mail as the person types */}
        <TextField
          label={usePassword ? (isShop ? t('email') : t('mobile')) : t('mobileOrEmail')}
          icon={kind?.type === 'email' || (login.includes('@') && !kind) ? 'mail-outline' : /^\d/.test(login) ? 'call-outline' : 'person-circle-outline'}
          value={login}
          onChangeText={setLogin}
          keyboardType={usePassword && !isShop ? 'phone-pad' : 'email-address'}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={usePassword && !isShop ? 'tel' : 'username'}
          placeholder={usePassword ? (isShop ? 'you@example.com' : '98765 43210') : t('mobileOrEmailPh')}
          onSubmitEditing={usePassword ? undefined : submit}
          right={kind ? <Ionicons name="checkmark-circle" size={20} color={colors.open} /> : undefined}
        />
        {usePassword && (
          <TextField label={t('password')} icon="lock-closed-outline" value={password} onChangeText={setPassword} secure autoComplete="password" onSubmitEditing={submit} />
        )}
        {!usePassword && (
          <View style={s.hint}>
            <Ionicons name="shield-checkmark" size={16} color={colors.brand} />
            <Text style={s.hintText}>{t('loginOneHint')}</Text>
          </View>
        )}
      </Animated.View>

      {error && (
        <Animated.View entering={FadeIn}>
          <Banner tone="error" text={error} />
        </Animated.View>
      )}

      <Tap onPress={() => (setUsePassword(!usePassword), setError(null))} haptics={false} style={{ alignSelf: 'center', paddingVertical: 4 }}>
        <Text style={s.alt}>{usePassword ? t('signInNoPassword') : t('usePassword')}</Text>
      </Tap>
    </AuthLayout>
  );
}

/** Works out whether the box holds a mobile number (+91 / spaces allowed) or an email. */
export function parseLogin(raw: string): { type: 'mobile' | 'email'; value: string } | null {
  const v = raw.trim();
  if (v.includes('@')) return /^\S+@\S+\.\S+$/.test(v) ? { type: 'email', value: v.toLowerCase() } : null;
  const digits = v.replace(/[\s\-()]/g, '').replace(/^(\+91|0091|0)(?=\d{10}$)/, '');
  return /^\d{10}$/.test(digits) ? { type: 'mobile', value: digits } : null;
}

/** Two-way switch with a pill that slides to the chosen side. */
function RoleSwitch({ role, onChange }: { role: SignInRole; onChange: (r: SignInRole) => void }) {
  const { t } = useApp();
  const [w, setW] = useState(0);
  const x = useSharedValue(role === 'owner' ? 1 : 0);
  useEffect(() => {
    x.value = withSpring(role === 'owner' ? 1 : 0, { damping: 18, stiffness: 220 });
  }, [role, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * (w / 2) }] }));
  const item = (r: SignInRole, icon: IconName, label: string, hint: string) => {
    const on = role === r;
    return (
      <Tap key={r} onPress={() => onChange(r)} style={s.seg}>
        <Ionicons name={icon} size={18} color={on ? colors.brand : colors.muted} />
        <View style={{ flexShrink: 1 }}>
          <Text style={[s.segLabel, on && { color: colors.ink }]} numberOfLines={1}>
            {label}
          </Text>
          <Text style={s.segHint} numberOfLines={2}>
            {hint}
          </Text>
        </View>
      </Tap>
    );
  };
  return (
    <View style={s.switch} onLayout={(e) => setW(e.nativeEvent.layout.width - 8)}>
      {w > 0 && <Animated.View style={[s.pill, { width: w / 2 }, pill]} />}
      {item('customer', 'bag-handle-outline', t('roleCustomer'), t('roleCustomerHint'))}
      {item('owner', 'storefront-outline', t('roleShop'), t('roleShopHint'))}
    </View>
  );
}

const s = themed(() =>
  StyleSheet.create({
    overline: { fontSize: 11.5, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: -4 },
    switch: { flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.line },
    pill: {
      position: 'absolute',
      top: 4,
      bottom: 4,
      left: 4,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: 1.5,
      borderColor: colors.brandLine,
      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
    },
    seg: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 10 },
    segLabel: { fontSize: 13.5, fontWeight: '800', color: colors.muted },
    segHint: { fontSize: 11, color: colors.muted, lineHeight: 14 },
    hint: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.brandSoft, borderRadius: 12, padding: 10 },
    hintText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.brandDark, fontWeight: '600' },
    alt: { fontSize: 12.5, color: colors.muted, fontWeight: '600', textDecorationLine: 'underline' },
    cta: { height: 52, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    ctaText: { color: '#fff', fontSize: 15.5, fontWeight: '800' },
  }),
);
