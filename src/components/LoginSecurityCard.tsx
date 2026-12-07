import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { markUnlocked } from '@/lib/appLock';
import { useAuth, type AuthError, type PinRole } from '@/lib/auth';
import { biometricReady, clearBioLogin, confirmBiometric, saveBioLogin, savedBioLogin } from '@/lib/biometric';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { Tap } from './kit';
import { PinPad, PinSetupModal } from './PinPad';
import { haptic } from './ui';

/**
 * Profile card: change the 4-digit login PIN, and turn fingerprint sign-in on or off.
 * Both need the current PIN first.
 */
export function LoginSecurityCard({ role }: { role: PinRole }) {
  const { t } = useApp();
  const { user, customer, checkPin, setPin, removePin } = useAuth();
  const accent = role === 'owner' ? colors.brand : colors.primary;
  const label = role === 'owner' ? (user?.email ?? '') : (customer?.mobile ?? '');
  const login = role === 'owner' ? { email: label } : { mobile: label };
  const hasPin = (role === 'owner' ? user?.has_pin : customer?.has_pin) === true;

  const [bioReady, setBioReady] = useState(false);
  const [bioOn, setBioOn] = useState(false);
  const [ask, setAsk] = useState<null | 'change' | 'bio' | 'off'>(null);
  const [making, setMaking] = useState(false); // turning the PIN on
  const [current, setCurrent] = useState<string | null>(null); // verified current PIN while changing
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const ready = await biometricReady();
      setBioReady(ready);
      const saved = ready ? await savedBioLogin(role) : null;
      setBioOn(!!saved && saved.label === label);
    })().catch(() => setBioReady(false));
  }, [role, label]);

  const verified = async (pin: string) => {
    if (ask === 'off') {
      const e = await removePin(role, pin);
      if (e) return pinMessage(e, t);
      setAsk(null);
      await clearBioLogin(role);
      setBioOn(false);
      setDone(t('pinTurnedOff'));
      return null;
    }
    if (ask === 'change') {
      setAsk(null);
      setCurrent(pin);
      return null;
    }
    // fingerprint on
    setAsk(null);
    if (!(await confirmBiometric(t('fingerprintPrompt'), t('cancel')))) return null;
    await saveBioLogin(role, { ...login, pin, label });
    setBioOn(true);
    haptic('success');
    setDone(t('fingerprintOn'));
    return null;
  };

  const toggleBio = async (on: boolean) => {
    setDone(null);
    if (on) return setAsk('bio');
    await clearBioLogin(role);
    setBioOn(false);
  };

  return (
    <Animated.View entering={FadeInDown.delay(160).duration(300)} style={s.card}>
      <View style={s.head}>
        <View style={[s.icon, { backgroundColor: accent }]}>
          <Ionicons name="shield-checkmark" size={18} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{t('loginSecurity')}</Text>
          <Text style={s.sub}>{t('loginSecuritySub')}</Text>
        </View>
      </View>
      <View style={s.row}>
        <Ionicons name="keypad-outline" size={20} color={colors.muted} />
        <View style={{ flex: 1 }}>
          <Text style={s.rowText}>{t('loginPin')}</Text>
          <Text style={s.sub}>{hasPin ? t('loginPinOnSub') : t('loginPinOffSub')}</Text>
        </View>
        <Switch
          value={hasPin}
          onValueChange={(v) => {
            setDone(null);
            if (v) setMaking(true);
            else setAsk('off');
          }}
          trackColor={{ true: accent, false: colors.line }}
          thumbColor="#fff"
          accessibilityLabel={t('loginPin')}
        />
      </View>
      {hasPin && (
        <Tap onPress={() => (setDone(null), setAsk('change'))} style={[s.row, s.rowLine]} haptics={false}>
          <Ionicons name="create-outline" size={20} color={colors.muted} />
          <Text style={s.rowText}>{t('changeLoginPin')}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </Tap>
      )}
      {hasPin && bioReady && (
        <View style={[s.row, s.rowLine]}>
          <Ionicons name="finger-print" size={20} color={colors.muted} />
          <View style={{ flex: 1 }}>
            <Text style={s.rowText}>{t('fingerprintLogin')}</Text>
            <Text style={s.sub}>{t('fingerprintLoginSub')}</Text>
          </View>
          <Switch value={bioOn} onValueChange={toggleBio} trackColor={{ true: accent, false: colors.line }} thumbColor="#fff" />
        </View>
      )}
      {done && (
        <Animated.View entering={FadeIn} style={s.done}>
          <Ionicons name="checkmark-circle" size={18} color={colors.open} />
          <Text style={s.doneText}>{done}</Text>
        </Animated.View>
      )}

      <PinAskModal
        visible={ask !== null}
        accent={accent}
        title={ask === 'off' ? t('enterPinToTurnOff') : t('enterCurrentPin')}
        onClose={() => setAsk(null)}
        onSubmit={async (pin) => {
          if (ask === 'off') return verified(pin);
          const e = await checkPin(role, pin);
          if (e) return pinMessage(e, t);
          return verified(pin);
        }}
      />
      <PinSetupModal
        visible={making}
        accent={accent}
        title={t('createLoginPin')}
        onClose={() => setMaking(false)}
        onDone={async (pin) => {
          const e = await setPin(role, pin);
          if (e) return pinMessage(e, t);
          setMaking(false);
          markUnlocked(role);
          setDone(t('pinTurnedOn'));
          return null;
        }}
      />
      <PinSetupModal
        visible={current !== null}
        accent={accent}
        title={t('newLoginPin')}
        onClose={() => setCurrent(null)}
        onDone={async (pin) => {
          const e = await setPin(role, pin, current ?? undefined);
          if (e) return pinMessage(e, t);
          setCurrent(null);
          // Keep fingerprint sign-in working with the new PIN.
          if (bioOn) await saveBioLogin(role, { ...login, pin, label });
          setDone(t('pinChanged'));
          return null;
        }}
      />
    </Animated.View>
  );
}

export function pinMessage(e: AuthError, t: ReturnType<typeof useApp>['t']) {
  if (e.code === 'wrong_pin') return t('wrongPinTries', { n: String(e.data.tries_left ?? '') });
  if (e.code === 'pin_locked') return t('pinLocked', { n: String(e.data.minutes ?? 15) });
  return t(e.key);
}

/** Bottom sheet with a number pad asking for one PIN. */
export function PinAskModal({
  visible,
  title,
  accent,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  accent: string;
  onClose: () => void;
  onSubmit: (pin: string) => Promise<string | null>;
}) {
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!visible) return null;
  const close = () => {
    setValue('');
    setErr(null);
    onClose();
  };
  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15,23,42,0.55)' }]} />
      <Animated.View entering={SlideInDown.duration(260)} style={[s.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <Tap onPress={close} style={s.close} accessibilityLabel="close">
          <Ionicons name="close" size={22} color={colors.muted} />
        </Tap>
        <View style={[s.lock, { backgroundColor: accent }]}>
          <Ionicons name="lock-closed" size={24} color="#fff" />
        </View>
        <Text style={s.sheetTitle}>{title}</Text>
        <View style={{ minHeight: 24, justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={accent} /> : err ? <Text style={s.err}>{err}</Text> : null}
        </View>
        <PinPad
          value={value}
          onChange={setValue}
          accent={accent}
          shake={shake}
          disabled={busy}
          onComplete={async (v) => {
            setBusy(true);
            const e = await onSubmit(v);
            setBusy(false);
            setValue('');
            if (e) {
              haptic('warning');
              setErr(e);
              setShake((n) => n + 1);
            } else setErr(null);
          }}
        />
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 14, gap: 4, borderWidth: 1, borderColor: '#E5E7EB' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 6 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
  sub: { fontSize: 12, color: '#64748B', fontWeight: '600', lineHeight: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  rowText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  doneText: { fontSize: 13, fontWeight: '700', color: '#15803D' },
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
  lock: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 19, fontWeight: '900', color: '#111827', textAlign: 'center' },
  err: { fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'center' },
});
