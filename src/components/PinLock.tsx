import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { markUnlocked, useUnlocked } from '@/lib/appLock';
import { useAuth, type PinRole } from '@/lib/auth';
import { biometricReady, confirmBiometric, savedBioLogin } from '@/lib/biometric';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { Tap } from './kit';
import { pinMessage } from './LoginSecurityCard';
import { PinPad } from './PinPad';
import { haptic } from './ui';

/** Full-screen PIN lock shown when the app opens with a saved login (see appLock.ts). */
export function PinLock({ role }: { role: PinRole }) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const who = role === 'owner' ? auth.user : auth.customer;
  const open = useUnlocked(role);
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);
  const accent = role === 'owner' ? colors.brand : colors.primary;
  const locked = !!who && who.has_pin === true && !open;
  const label = role === 'owner' ? (auth.user?.email ?? '') : (auth.customer?.mobile ?? '');

  const tryBio = async () => {
    if (await confirmBiometric(t('fingerprintPrompt'), t('cancel'))) {
      haptic('success');
      markUnlocked(role);
    }
  };
  useEffect(() => {
    if (!locked) return;
    let live = true;
    void (async () => {
      const ok = (await biometricReady()) && (await savedBioLogin(role))?.label === label;
      if (!live) return;
      setBio(ok);
      if (ok) void tryBio();
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, role, label]);

  if (!locked) return null;

  const complete = async (pin: string) => {
    setBusy(true);
    const e = await auth.checkPin(role, pin);
    setBusy(false);
    if (e) {
      haptic('warning');
      setErr(pinMessage(e, t));
      setShake((n) => n + 1);
      setTimeout(() => setValue(''), 250);
      return;
    }
    haptic('success');
    setValue('');
    setErr(null);
    markUnlocked(role);
  };
  const logout = () => void (role === 'owner' ? auth.signOut() : auth.customerSignOut());

  return (
    <Modal visible animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <View style={[s.page, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20 }]}>
        <View style={[s.lock, { backgroundColor: accent }]}>
          <Ionicons name="lock-closed" size={28} color="#fff" />
        </View>
        <Text style={s.title}>{t('enterYourPin')}</Text>
        <Text style={s.sub}>{t('enterYourPinSub', { who: label })}</Text>
        <View style={{ minHeight: 40, justifyContent: 'center' }}>{err && <Text style={s.err}>{err}</Text>}</View>
        <PinPad value={value} onChange={setValue} onComplete={complete} accent={accent} shake={shake} disabled={busy} onBio={bio ? tryBio : undefined} />
        <View style={{ flex: 1 }} />
        <Text style={s.hint}>{t('forgotLoginPin')}</Text>
        <Tap onPress={logout} haptics={false} style={{ padding: 8 }}>
          <Text style={s.link}>{t('logout')}</Text>
        </Tap>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#fff', alignItems: 'center', paddingHorizontal: 24, gap: 8 },
  lock: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 22, fontWeight: '900', color: '#111827', textAlign: 'center' },
  sub: { fontSize: 14, fontWeight: '600', color: '#6B7280', textAlign: 'center' },
  err: { fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'center', maxWidth: 300 },
  hint: { fontSize: 12, fontWeight: '600', color: '#9CA3AF', textAlign: 'center', maxWidth: 300 },
  link: { fontSize: 14, fontWeight: '800', color: '#6B7280', textDecorationLine: 'underline' },
});
