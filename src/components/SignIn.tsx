import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import type { StringKey } from '@/i18n/strings';
import { useAuth, type AuthError } from '@/lib/auth';
import { biometricReady, clearBioLogin, confirmBiometric, savedBioLogin, type BioLogin } from '@/lib/biometric';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { AuthLayout, AuthLink } from './AuthLayout';
import { Banner, Tap, TextField } from './kit';
import { offerFingerprint, PinPad } from './PinPad';
import { markUnlocked } from '@/lib/appLock';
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
  const [step, setStep] = useState<'id' | 'pin'>('id');
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(0);
  const [bio, setBio] = useState<BioLogin | null>(null);
  const isShop = role === 'owner';
  const kind = parseLogin(login);
  const accent = isShop ? colors.brand : colors.primary;

  // A login this phone remembers for fingerprint sign-in (app only, sensor ready).
  useEffect(() => {
    let live = true;
    (async () => {
      const saved = (await biometricReady()) ? await savedBioLogin(role) : null;
      if (live) setBio(saved);
    })();
    return () => {
      live = false;
    };
  }, [role]);

  const run = (proof: { mobile?: string; email?: string; password?: string; pin?: string }) => (isShop ? signIn(proof) : customerSignIn(proof));
  const done = (proof: { mobile?: string; email?: string }, usedPin?: string) => {
    haptic('success');
    markUnlocked(role);
    if (usedPin) {
      const label = proof.mobile ?? proof.email ?? '';
      void offerFingerprint(role, { ...proof, pin: usedPin, label }, t);
    }
    router.replace(isShop ? '/owner' : '/customer');
  };
  const pinError = (e: AuthError) => {
    haptic('warning');
    setShake((n) => n + 1);
    setPin('');
    if (e.code === 'wrong_pin') return setError(t('wrongPinTries', { n: String(e.data.tries_left ?? '') }));
    if (e.code === 'pin_locked') return setError(t('pinLocked', { n: String(e.data.minutes ?? 15) }));
    setError(t(e.key));
  };

  const submitPin = async (value: string) => {
    if (!kind) return setStep('id');
    setBusy(true);
    setError(null);
    const proof = { [kind.type]: kind.value };
    const e = await run({ ...proof, pin: value });
    setBusy(false);
    if (e) return pinError(e);
    done(proof, value);
  };

  const fingerprint = async () => {
    if (!bio) return;
    if (!(await confirmBiometric(t('fingerprintPrompt'), t('cancel')))) return;
    const proof = bio.mobile ? { mobile: bio.mobile } : { email: bio.email };
    setBusy(true);
    setError(null);
    const e = await run({ ...proof, pin: bio.pin });
    setBusy(false);
    if (!e) return done(proof);
    if (e.code === 'wrong_pin' || e.code === 'pin_required') {
      // The PIN was changed elsewhere: forget the saved one and ask for the PIN.
      await clearBioLogin(role);
      setBio(null);
      setLogin(bio.label);
      setStep('pin');
      return setError(t('pinChangedEnterNew'));
    }
    pinError(e);
  };

  const submit = async () => {
    if (step === 'pin') return setStep('id');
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
    const e = await run(proof);
    setBusy(false);
    if (e?.code === 'pin_required') {
      setPin('');
      return setStep('pin');
    }
    if (e?.code === 'pin_locked') return pinError(e);
    if (e) {
      haptic('warning');
      const key: StringKey = e.key === 'loginFailedEmail' ? (usePassword ? (isShop ? 'loginFailedEmail' : 'loginFailedMobile') : 'loginNotFound') : e.key;
      return setError(t(key));
    }
    done({ [kind.type]: kind.value });
  };

  if (step === 'pin' && kind) {
    const sameAsBio = bio && bio.label === kind.value;
    return (
      <AuthLayout
        theme={role}
        title={t('enterYourPin')}
        subtitle={t('enterYourPinSub', { who: kind.value })}
        footer={
          <AuthLink
            text={`← ${t('useAnotherAccount')}`}
            onPress={() => {
              setStep('id');
              setError(null);
              setPin('');
            }}
          />
        }
      >
        <Animated.View entering={FadeInDown.duration(280)} style={{ gap: 14, alignItems: 'center' }}>
          <View style={{ minHeight: 24, justifyContent: 'center' }}>
            {busy ? <ActivityIndicator color={accent} /> : error ? <Text style={s.pinErr}>{error}</Text> : null}
          </View>
          <PinPad value={pin} onChange={setPin} onComplete={submitPin} accent={accent} shake={shake} disabled={busy} onBio={sameAsBio ? fingerprint : undefined} />
          <Text style={s.forgot}>{t('forgotLoginPin')}</Text>
        </Animated.View>
      </AuthLayout>
    );
  }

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

      {bio && !usePassword && (
        <Animated.View entering={FadeInDown.duration(300)}>
          <Tap onPress={busy ? undefined : fingerprint} style={[s.bio, { borderColor: accent }]}>
            <Ionicons name="finger-print" size={34} color={accent} />
            <View style={{ flex: 1 }}>
              <Text style={s.bioTitle}>{t('signInWithFingerprint')}</Text>
              <Text style={s.bioSub} numberOfLines={1}>
                {bio.label}
              </Text>
            </View>
            {busy ? <ActivityIndicator color={accent} /> : <Ionicons name="chevron-forward" size={20} color={colors.muted} />}
          </Tap>
          <Text style={[s.overline, { textAlign: 'center', marginTop: 14, marginBottom: 0 }]}>{t('orTypeBelow')}</Text>
        </Animated.View>
      )}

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
    bio: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, backgroundColor: colors.card },
    bioTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
    bioSub: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
    pinErr: { fontSize: 13.5, fontWeight: '700', color: colors.closed, textAlign: 'center' },
    forgot: { fontSize: 12, color: colors.muted, fontWeight: '600', textAlign: 'center', lineHeight: 17, paddingHorizontal: 10 },
    cta: { height: 52, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    ctaText: { color: '#fff', fontSize: 15.5, fontWeight: '800' },
  }),
);
