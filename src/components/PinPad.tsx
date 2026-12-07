import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { biometricReady, saveBioLogin, savedBioLogin, type BioLogin, type BioRole } from '@/lib/biometric';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { Tap } from './kit';
import { haptic } from './ui';

export const PIN_LENGTH = 4;

/**
 * Four dots and a big number pad (no phone keyboard). Calls `onComplete` once 4 digits are in.
 * `shake` changes → the dots shake (wrong PIN). `onBio` adds a fingerprint key.
 */
export function PinPad({
  value,
  onChange,
  onComplete,
  accent = colors.brand,
  shake = 0,
  onBio,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  accent?: string;
  shake?: number;
  onBio?: () => void;
  disabled?: boolean;
}) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (!shake) return;
    x.value = withSequence(
      withTiming(-12, { duration: 50 }),
      withTiming(12, { duration: 50 }),
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 50 }),
      withTiming(0, { duration: 50 }),
    );
  }, [shake, x]);
  const dotsStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const press = (d: string) => {
    if (disabled || value.length >= PIN_LENGTH) return;
    const v = value + d;
    onChange(v);
    if (v.length === PIN_LENGTH) onComplete?.(v);
  };
  const back = () => !disabled && onChange(value.slice(0, -1));

  // Typing on a computer keyboard works too (web).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const key = (label: React.ReactNode, onPress: (() => void) | undefined, id: string, plain = false) => (
    <Tap key={id} onPress={onPress} style={[s.key, plain && s.keyPlain]} accessibilityLabel={id} disabled={!onPress || disabled}>
      {label}
    </Tap>
  );

  return (
    <View style={{ gap: 22, alignItems: 'center' }}>
      <Animated.View style={[s.dots, dotsStyle]}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[s.dot, { borderColor: accent }, i < value.length && { backgroundColor: accent }]} />
        ))}
      </Animated.View>
      <View style={s.grid}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => key(<Text style={s.keyText}>{d}</Text>, () => press(d), d))}
        {onBio ? key(<Ionicons name="finger-print" size={30} color={accent} />, onBio, 'fingerprint', true) : <View style={s.keyPlain} />}
        {key(<Text style={s.keyText}>0</Text>, () => press('0'), '0')}
        {key(<Ionicons name="backspace-outline" size={26} color={colors.inkSoft} />, back, 'delete', true)}
      </View>
    </View>
  );
}

/**
 * Full-screen sheet to make a new 4-digit PIN: type it, then type it again.
 * `required` hides the close button (accounts that must make one before going on).
 */
export function PinSetupModal({
  visible,
  title,
  subtitle,
  accent = colors.brand,
  required,
  onClose,
  onDone,
  onSkip,
}: {
  visible: boolean;
  title?: string;
  subtitle?: string;
  accent?: string;
  required?: boolean;
  onClose?: () => void;
  /** Returns an error message to show, or null when the PIN was saved. */
  onDone: (pin: string) => Promise<string | null>;
  /** Shows a "Skip, no PIN" link (the PIN is optional). */
  onSkip?: () => void;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [first, setFirst] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!visible) return null;

  const reset = () => {
    setFirst(null);
    setValue('');
  };
  const complete = async (v: string) => {
    if (first === null) {
      if (/^(\d)\1{3}$/.test(v) || v === '1234' || v === '0000') {
        setErr(t('pinTooEasy'));
        setShake((n) => n + 1);
        haptic('warning');
        setTimeout(() => setValue(''), 250);
        return;
      }
      setErr(null);
      setTimeout(() => {
        setFirst(v);
        setValue('');
      }, 150);
      return;
    }
    if (v !== first) {
      haptic('warning');
      setErr(t('pinMismatch'));
      setShake((n) => n + 1);
      setTimeout(reset, 300);
      return;
    }
    setBusy(true);
    const e = await onDone(v);
    setBusy(false);
    if (e) {
      setErr(e);
      setShake((n) => n + 1);
      reset();
      return;
    }
    haptic('success');
    setErr(null);
    reset();
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={required ? () => {} : onClose} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15,23,42,0.55)' }]} />
      <Animated.View entering={SlideInDown.duration(260)} style={[s.sheet, { paddingBottom: insets.bottom + 18 }]}>
        {!required && (
          <Tap onPress={onClose} style={s.close} accessibilityLabel="close">
            <Ionicons name="close" size={22} color={colors.muted} />
          </Tap>
        )}
        <View style={[s.lock, { backgroundColor: accent }]}>
          <Ionicons name="keypad" size={26} color="#fff" />
        </View>
        <Text style={s.title}>{first === null ? (title ?? t('createLoginPin')) : t('confirmLoginPin')}</Text>
        <Text style={s.sub}>{first === null ? (subtitle ?? t('createLoginPinSub')) : t('confirmLoginPinSub')}</Text>
        <View style={{ minHeight: 22, justifyContent: 'center' }}>{err && <Text style={s.err}>{err}</Text>}</View>
        <PinPad value={value} onChange={setValue} onComplete={complete} accent={accent} shake={shake} disabled={busy} />
        {first !== null && (
          <Tap onPress={reset} haptics={false} style={{ alignSelf: 'center', padding: 6 }}>
            <Text style={s.link}>{t('startAgain')}</Text>
          </Tap>
        )}
        {first === null && onSkip && (
          <Tap onPress={onSkip} haptics={false} style={{ alignSelf: 'center', padding: 6 }}>
            <Text style={s.link}>{t('skipNoPin')}</Text>
          </Tap>
        )}
      </Animated.View>
    </Modal>
  );
}

/**
 * After a PIN sign-in on a phone with a fingerprint sensor, offers to remember it so next time
 * a fingerprint is enough. Asks only once per login (unless it changed).
 */
export async function offerFingerprint(role: BioRole, login: BioLogin, t: (k: 'useFingerprintAsk' | 'useFingerprintAskSub' | 'notNow' | 'yesUseIt') => string) {
  if (!(await biometricReady())) return;
  const saved = await savedBioLogin(role);
  if (saved && saved.label === login.label) {
    if (saved.pin !== login.pin) await saveBioLogin(role, login); // PIN changed: keep it working
    return;
  }
  Alert.alert(t('useFingerprintAsk'), t('useFingerprintAskSub'), [
    { text: t('notNow'), style: 'cancel' },
    { text: t('yesUseIt'), onPress: () => void saveBioLogin(role, login) },
  ]);
}

const s = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 18 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  grid: { width: 282, flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' },
  key: {
    width: 76,
    height: 62,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPlain: { width: 76, height: 62, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 26, fontWeight: '700', color: '#111827' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 8,
    alignItems: 'center',
  },
  close: { position: 'absolute', right: 16, top: 16, padding: 6 },
  lock: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '900', color: '#111827', textAlign: 'center' },
  sub: { fontSize: 13, fontWeight: '600', color: '#6B7280', textAlign: 'center', lineHeight: 18, maxWidth: 300 },
  err: { fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'center' },
  link: { fontSize: 13, fontWeight: '700', color: '#6B7280', textDecorationLine: 'underline' },
});
