import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Alert, Modal, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, Tap, TextField } from '@/components/kit';
import { markUnlocked, useUnlocked } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { biometricReady, clearBioLogin, confirmBiometric, saveBioLogin, savedBioLogin, type BioLogin } from '@/lib/biometric';
import { colors } from '@/lib/theme';
import { ADMIN } from './AdminUI';

/**
 * Fingerprint for the admin app: sign in with a fingerprint (the password is kept in the phone's
 * secure keystore), and a fingerprint lock each time the app opens.
 */

/** Saved fingerprint login for this phone, if the sensor is ready. */
export function useAdminBio() {
  const [saved, setSaved] = useState<BioLogin | null | undefined>(undefined);
  const load = async () => ((await biometricReady()) ? await savedBioLogin('admin') : null);
  const reload = async () => setSaved(await load().catch(() => null));
  useEffect(() => {
    let live = true;
    void (async () => {
      const v = await load().catch(() => null);
      if (live) setSaved(v);
    })();
    return () => {
      live = false;
    };
  }, []);
  return { saved, reload };
}

/** After a password sign-in: offer to use the fingerprint next time. */
export async function offerAdminFingerprint(email: string, password: string) {
  if (!(await biometricReady())) return;
  const label = email.trim().toLowerCase();
  const saved = await savedBioLogin('admin');
  if (saved?.label === label) {
    if (saved.password !== password) await saveBioLogin('admin', { email: label, pin: '', password, label });
    markUnlocked('admin');
    return;
  }
  Alert.alert('Use fingerprint?', 'Sign in to the admin app with your fingerprint next time.', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Yes, use it', onPress: () => void saveBioLogin('admin', { email: label, pin: '', password, label }) },
  ]);
}

/** Button on the admin login screen. Returns an error message, or null on success. */
export function AdminFingerprintButton({ onError }: { onError: (msg: string) => void }) {
  const { adminSignIn } = useAuth();
  const { saved, reload } = useAdminBio();
  const [busy, setBusy] = useState(false);
  if (!saved?.password || !saved.email) return null;
  const go = async () => {
    if (!(await confirmBiometric('Confirm it is you', 'Cancel'))) return;
    setBusy(true);
    markUnlocked('admin');
    const err = await adminSignIn(saved.email!, saved.password!);
    setBusy(false);
    if (err) {
      // Password changed on another device: forget it and ask for the new one.
      await clearBioLogin('admin');
      await reload();
      onError('Fingerprint sign-in no longer works (password changed?). Sign in with your password.');
    }
  };
  return (
    <Tap onPress={busy ? undefined : go} style={s.bioBtn}>
      <Ionicons name="finger-print" size={22} color={ADMIN.accent} />
      <Text style={s.bioText}>Sign in with fingerprint · {saved.label}</Text>
    </Tap>
  );
}

/** Full-screen fingerprint lock when the admin app opens with a saved session. */
export function AdminLock() {
  const { admin, adminSignOut } = useAuth();
  const insets = useSafeAreaInsets();
  const open = useUnlocked('admin');
  const { saved } = useAdminBio();
  const locked = !!admin && !open && !!saved && saved.label === admin.email.toLowerCase();

  const tryBio = async () => {
    if (await confirmBiometric('Unlock admin', 'Cancel')) markUnlocked('admin');
  };
  useEffect(() => {
    if (locked) void tryBio();
  }, [locked]);
  if (!locked) return null;

  return (
    <Modal visible animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <LinearGradient colors={ADMIN.hero} style={[s.lockPage, { paddingTop: insets.top + 80, paddingBottom: insets.bottom + 30 }]}>
        <View style={s.lockIcon}>
          <Ionicons name="finger-print" size={44} color="#fff" />
        </View>
        <Text style={s.lockTitle}>Admin locked</Text>
        <Text style={s.lockSub}>{admin?.email}</Text>
        <View style={{ height: 20 }} />
        <Btn title="Unlock with fingerprint" icon="finger-print" onPress={tryBio} />
        <View style={{ flex: 1 }} />
        <Tap onPress={() => void adminSignOut()} haptics={false} style={{ padding: 10 }}>
          <Text style={s.lockLink}>Use password instead</Text>
        </Tap>
      </LinearGradient>
    </Modal>
  );
}

/** On/off switch for the More tab. Turning it on asks for the password once. */
export function AdminFingerprintCard() {
  const { admin, adminSignIn } = useAuth();
  const { saved, reload } = useAdminBio();
  const [ready, setReady] = useState(false);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void biometricReady().then(setReady, () => setReady(false));
  }, []);
  if (!ready || !admin) return null;
  const email = admin.email.toLowerCase();
  const on = !!saved && saved.label === email;

  const turnOn = async () => {
    setErr(null);
    setBusy(true);
    const e = await adminSignIn(email, password); // checks the password
    setBusy(false);
    if (e) return setErr('Wrong password');
    if (!(await confirmBiometric('Confirm it is you', 'Cancel'))) return;
    await saveBioLogin('admin', { email, pin: '', password, label: email });
    markUnlocked('admin');
    setAsking(false);
    setPassword('');
    await reload();
  };

  return (
    <View style={s.card}>
      <View style={s.cardIcon}>
        <Ionicons name="finger-print" size={20} color={ADMIN.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.cardTitle}>Fingerprint login</Text>
        <Text style={s.cardSub}>Sign in and unlock the admin app with your fingerprint</Text>
      </View>
      <Switch
        value={on}
        onValueChange={async (v) => {
          if (v) return setAsking(true);
          await clearBioLogin('admin');
          await reload();
        }}
        trackColor={{ true: ADMIN.accent, false: colors.line }}
        thumbColor="#fff"
      />
      <Modal transparent visible={asking} animationType="fade" onRequestClose={() => setAsking(false)}>
        <View style={s.backdrop}>
          <View style={s.ask}>
            <Text style={s.cardTitle}>Enter your admin password</Text>
            <TextField accent={ADMIN.accent} label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure autoComplete="password" onSubmitEditing={turnOn} />
            {err && <Banner tone="error" text={err} />}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Btn title="Cancel" variant="secondary" onPress={() => (setAsking(false), setPassword(''), setErr(null))} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title="Turn on" icon="finger-print" loading={busy} onPress={turnOn} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  bioBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 14, borderRadius: 16, borderWidth: 1.5, borderColor: ADMIN.accent, backgroundColor: ADMIN.accentSoft },
  bioText: { fontSize: 14.5, fontWeight: '800', color: ADMIN.accent, flexShrink: 1 },
  lockPage: { flex: 1, alignItems: 'center', paddingHorizontal: 28, gap: 8 },
  lockIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  lockTitle: { fontSize: 26, fontWeight: '900', color: '#fff' },
  lockSub: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  lockLink: { fontSize: 14, fontWeight: '800', color: 'rgba(255,255,255,0.85)', textDecorationLine: 'underline' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 14, boxShadow: '0 6px 22px rgba(30,27,75,0.07)' },
  cardIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: ADMIN.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  cardSub: { fontSize: 12, fontWeight: '600', color: colors.muted },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 22 },
  ask: { backgroundColor: '#fff', borderRadius: 22, padding: 18, gap: 12 },
});
