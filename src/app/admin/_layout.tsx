import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdminFingerprintButton, AdminLock, offerAdminFingerprint } from '@/components/admin/AdminFingerprint';
import { ADMIN } from '@/components/admin/AdminUI';
import { SafeBoundary } from '@/components/SafeBoundary';
import { markUnlocked } from '@/lib/appLock';
import { Banner, Tap, TextField } from '@/components/kit';
import { adminApi } from '@/lib/api/hooks';
import { errorKey, useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { ADMIN_ALLOWED } from '@/lib/variant';

/**
 * Platform admin area. Not linked anywhere in the public app — open /admin on the website, or the
 * separate Nearby Shops Admin phone app (APP_VARIANT=admin). The first admin is created with `npm run admin:create`.
 */
export default function AdminLayout() {
  const { admin } = useAuth();
  // The public phone app has no admin screens (use the website or the Nearby Shops Admin app).
  if (!ADMIN_ALLOWED) return <Redirect href="/" />;
  if (!admin) return <AdminLogin />;
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: ADMIN.bg } }} />
      <SafeBoundary>
        <AdminLock />
      </SafeBoundary>
    </>
  );
}

type Mode = 'signin' | 'register' | 'forgot' | 'code' | 'sent';

function Orb({ size, top, left, color, delay }: { size: number; top: `${number}%` | number; left: `${number}%` | number; color: string; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [v, delay]);
  const st = useAnimatedStyle(() => ({ opacity: 0.4 + v.value * 0.4, transform: [{ translateX: v.value * 60 - 30 }, { translateY: v.value * 40 - 20 }, { scale: 1 + v.value * 0.2 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left, width: size, height: size, borderRadius: size / 2, backgroundColor: color }, st]} />;
}

/** Shield that slowly scans, like a security check. */
function Shield({ size }: { size: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [v]);
  const half = size / 2 - 10;
  const scan = useAnimatedStyle(() => ({ transform: [{ translateY: -half + v.value * half * 2 }], opacity: 0.8 }));
  return (
    <View style={[s.shield, { width: size, height: size, borderRadius: size / 3 }]}>
      <LinearGradient colors={['#818CF8', '#4F46E5']} style={StyleSheet.absoluteFill} />
      <Ionicons name="shield-checkmark" size={size / 2} color="#fff" />
      <Animated.View style={[s.scan, scan]} />
    </View>
  );
}

function AdminLogin() {
  const { t } = useApp();
  const { adminSignIn, adminSetPassword } = useAuth();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const compact = screen.height < 760; // most phones: keep the whole card on one screen
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [password2, setPassword2] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
  };

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('invalidEmail'));
    setBusy(true);
    try {
      if (mode === 'signin') {
        markUnlocked('admin'); // just typed the password: no lock right after
        const err = await adminSignIn(email, password);
        if (err) setError(t(err));
        else void offerAdminFingerprint(email, password).catch(() => {});
      } else if (mode === 'register') {
        if (!name.trim()) return setError('Enter your name');
        if (password.length < 8) return setError('Use at least 8 characters');
        if (password !== password2) return setError('The two passwords don’t match');
        await adminApi.register({ name: name.trim(), email: email.trim(), password });
        setPassword('');
        setPassword2('');
        setMode('sent');
      } else if (mode === 'forgot') {
        const r = await adminApi.forgot(email);
        setMode('code');
        setInfo(`If this email belongs to an admin, a 6-digit reset code was created (valid ${r.minutes} minutes). Ask the super admin — they see it on the Team page — or whoever runs the server.`);
      } else {
        if (!/^\d{6}$/.test(code.trim())) return setError('Enter the 6-digit code');
        if (password.length < 8) return setError('Use at least 8 characters');
        if (password !== password2) return setError('The two passwords don’t match');
        markUnlocked('admin');
        const err = await adminSetPassword(email, code, password);
        if (err) setError(t(err));
      }
    } catch (e) {
      setError(t(errorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<Mode, [string, string]> = {
    signin: ['Admin console', 'Restricted area. Every sign-in is recorded with this device and IP address.'],
    forgot: ['Forgot password', 'Enter your admin email. We will create a one-time reset code.'],
    register: ['Register', 'First time here? Create your account. The super admin will give you access as Admin or Teammate.'],
    code: ['Set a new password', 'Use the 6-digit reset code.'],
    sent: ['Request sent', ''],
  };
  const cta: Record<Mode, string> = { signin: 'Sign in', register: 'Register', forgot: 'Get reset code', code: 'Save password & sign in', sent: 'Back to sign in' };

  return (
    <View style={{ flex: 1, backgroundColor: ADMIN.hero[0] }}>
      <StatusBar style="light" />
      {/* Backdrop sized to the whole screen, so it stays full while the keyboard opens and closes */}
      <View pointerEvents="none" style={[s.backdrop, { height: screen.height }]}>
        <LinearGradient colors={ADMIN.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Orb size={340} top={-120} left={-120} color="rgba(129,140,248,0.35)" delay={0} />
        <Orb size={260} top="55%" left="60%" color="rgba(236,72,153,0.25)" delay={1200} />
        <Orb size={200} top="70%" left={-60} color="rgba(45,212,191,0.2)" delay={2400} />
      </View>
      {/* Android draws edge-to-edge (the keyboard covers the app), so pad on both platforms */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          style={{ backgroundColor: 'transparent' }}
          contentContainerStyle={[s.scroll, compact && { gap: 14 }, { paddingTop: insets.top + (compact ? 16 : 30), paddingBottom: insets.bottom + 20 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInUp.duration(500)} style={[s.brandRow, compact && s.brandRowCompact]}>
            <Shield size={compact ? 46 : 68} />
            <Text style={s.brand}>NEARBY SHOPS · ADMIN</Text>
          </Animated.View>

          <Animated.View key={mode} entering={FadeInDown.duration(400)} style={[s.card, compact && s.cardCompact]}>
            {mode === 'sent' ? (
              <View style={s.sent}>
                <Animated.View entering={ZoomIn.springify()} style={s.sentIcon}>
                  <Ionicons name="hourglass-outline" size={30} color="#fff" />
                </Animated.View>
                <Text style={[s.title, { textAlign: 'center' }]}>Request sent</Text>
                <Text style={[s.sub, { textAlign: 'center' }]}>
                  The super admin will give you access as Admin or Teammate. After that, sign in here with {email.trim() || 'your email'} and your password.
                </Text>
              </View>
            ) : (
            <>
            <View style={{ gap: 4 }}>
              <Text style={[s.title, compact && { fontSize: 20 }]}>{titles[mode][0]}</Text>
              <Text style={s.sub}>{titles[mode][1]}</Text>
            </View>
            {info && <Banner tone="info" text={info} icon="key-outline" />}
            {mode === 'register' && (
              <TextField accent={ADMIN.accent} label="Your name" icon="person-outline" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
            )}
            <TextField accent={ADMIN.accent} label="Admin email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder="you@example.com" />
            {mode === 'signin' && (
              <TextField accent={ADMIN.accent} label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure autoComplete="password" onSubmitEditing={submit} />
            )}
            {mode === 'register' && (
              <>
                <TextField accent={ADMIN.accent} label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure hint="At least 8 characters" autoComplete="new-password" />
                <TextField accent={ADMIN.accent} label="Repeat password" icon="lock-closed-outline" value={password2} onChangeText={setPassword2} secure autoComplete="new-password" onSubmitEditing={submit} />
              </>
            )}
            {mode === 'code' && (
              <>
                <TextField accent={ADMIN.accent} label="6-digit code" icon="keypad-outline" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" placeholder="123456" />
                <TextField accent={ADMIN.accent} label="New password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure hint="At least 8 characters" autoComplete="new-password" />
                <TextField accent={ADMIN.accent} label="Repeat new password" icon="lock-closed-outline" value={password2} onChangeText={setPassword2} secure autoComplete="new-password" onSubmitEditing={submit} />
              </>
            )}
            {error && (
              <Animated.View entering={FadeIn}>
                <Banner tone="error" text={error} />
              </Animated.View>
            )}
            </>
            )}
            <Tap onPress={busy ? undefined : mode === 'sent' ? () => go('signin') : submit}>
              <LinearGradient colors={['#6366F1', '#4338CA']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.cta}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name={mode === 'signin' ? 'shield-checkmark-outline' : mode === 'register' ? 'person-add-outline' : mode === 'forgot' ? 'key-outline' : mode === 'sent' ? 'arrow-back' : 'checkmark-circle-outline'} size={19} color="#fff" />
                    <Text style={s.ctaText}>{cta[mode]}</Text>
                  </>
                )}
              </LinearGradient>
            </Tap>
            {mode === 'signin' && (
              <SafeBoundary>
                <AdminFingerprintButton onError={setError} />
              </SafeBoundary>
            )}
            {mode === 'signin' && (
              <>
                <View style={s.links}>
                  <Link text="Forgot password?" onPress={() => go('forgot')} />
                  <Link text="Have a reset code?" onPress={() => go('code')} />
                </View>
                <View style={s.orRow}>
                  <View style={s.orLine} />
                  <Text style={s.orText}>First time here?</Text>
                  <View style={s.orLine} />
                </View>
                <Tap onPress={() => go('register')} style={s.registerBtn}>
                  <Ionicons name="person-add-outline" size={18} color={ADMIN.accentDark} />
                  <Text style={s.registerText}>Register</Text>
                </Tap>
              </>
            )}
            {mode !== 'signin' && mode !== 'sent' && (
              <View style={s.links}>
                <Link text="← Back to sign in" onPress={() => go('signin')} />
                {mode === 'forgot' && <Link text="I already have a code" onPress={() => go('code')} />}
              </View>
            )}
          </Animated.View>

          <Text style={s.foot}>
            <Ionicons name="lock-closed" size={11} color="rgba(199,210,254,0.6)" /> Encrypted connection · sessions are logged
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Link({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} haptics={false} style={{ paddingVertical: 4 }}>
      <Text style={s.link}>{text}</Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, gap: 22 },
  brandRow: { alignItems: 'center', gap: 12 },
  brandRowCompact: { flexDirection: 'row', gap: 10 },
  cardCompact: { padding: 18, gap: 12, borderRadius: 22 },
  shield: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 30px rgba(99,102,241,0.55)' },
  scan: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: '#E0E7FF' },
  brand: { color: '#C7D2FE', fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 26,
    padding: 22,
    gap: 14,
    boxShadow: '0 20px 60px rgba(0,0,0,0.35)',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#0F172A', letterSpacing: -0.4 },
  sub: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  cta: { height: 52, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: '#fff', fontSize: 15.5, fontWeight: '800' },
  sent: { alignItems: 'center', gap: 10, paddingVertical: 6 },
  sentIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: '#E2E8F0' },
  orText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  registerBtn: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: '#C7D2FE', backgroundColor: '#EEF0FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  registerText: { color: ADMIN.accentDark, fontSize: 15, fontWeight: '800' },
  links: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  link: { color: ADMIN.accentDark, fontSize: 13, fontWeight: '700' },
  foot: { color: 'rgba(199,210,254,0.6)', fontSize: 11.5, fontWeight: '600' },
});
