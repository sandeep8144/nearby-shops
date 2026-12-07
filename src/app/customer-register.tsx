import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthLayout, AuthLink } from '@/components/AuthLayout';
import { Banner, Btn, Tap, TextField } from '@/components/kit';
import { pickImage, PhotoSourceSheet } from '@/components/PhotoSourceSheet';
import { offerFingerprint, PinSetupModal } from '@/components/PinPad';
import { markUnlocked } from '@/lib/appLock';
import { haptic, type IconName } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';

/** Customer registration: once done, this phone stays signed in until logout. */
export default function CustomerRegister() {
  const { t } = useApp();
  const { customerRegister, setCustomerPhoto } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);

  const choose = async (from: 'camera' | 'gallery') => {
    setSheet(false);
    const r = await pickImage(from);
    if (!r) return;
    if ('error' in r) return setError(t(r.error));
    setError(null);
    setPhoto(r.uri);
  };

  const submit = async () => {
    if (!name.trim()) return setError(t('required'));
    if (mobile.length !== 10) return setError(t('invalidMobile'));
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('invalidEmail'));
    if (!photo) return setError(t('customerPhotoNeededSub'));
    setError(null);
    setPinOpen(true); // last step: make the 4-digit login PIN
  };

  const register = async (pin?: string): Promise<string | null> => {
    setPinOpen(false);
    markUnlocked('customer'); // just made the PIN: don't ask for it again right away
    if (!photo) return null;
    setBusy(true);
    const err = await customerRegister({ name, mobile, email, pin });
    // The account exists now; if the photo upload fails, the home screen asks again.
    if (!err) await setCustomerPhoto(photo);
    setBusy(false);
    if (err) {
      haptic('warning');
      setError(t(err));
      return null;
    }
    haptic('success');
    if (pin) void offerFingerprint('customer', { mobile, pin, label: mobile }, t);
    router.replace('/customer');
    return null;
  };

  return (
    <AuthLayout
      theme="customer"
      title={t('registerCustomerTitle')}
      subtitle={t('registerCustomerSub')}
      footer={
        <>
          <Btn title={t('createAccount')} icon="person-add-outline" onPress={submit} loading={busy} />
          <AuthLink text={t('haveCustomerAccount')} onPress={() => router.replace('/login')} />
        </>
      }
    >
      <PinSetupModal visible={pinOpen} accent={colors.primary} onClose={() => setPinOpen(false)} onDone={register} onSkip={() => void register()} />
      <Tap onPress={() => setSheet(true)} style={s.photoRow}>
        <View style={s.circle}>
          {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="camera" size={28} color="#B45309" />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.photoTitle}>{photo ? t('changePhoto') : t('customerPhotoNeeded')}</Text>
          <Text style={s.photoSub}>{t('customerPhotoNeededSub')}</Text>
        </View>
      </Tap>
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
      <Text style={s.privacy}>{t('customerLoginSub')}</Text>
      {error && <Banner tone="error" text={error} />}
      <PhotoSourceSheet visible={sheet} title={t('yourPhoto')} onClose={() => setSheet(false)} onPick={choose} />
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

const s = themed(() => StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#F59E0B', backgroundColor: '#FFF7E6' },
  circle: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: '#FDE7B0', alignItems: 'center', justifyContent: 'center' },
  photoTitle: { fontSize: 16, fontWeight: '900', color: '#7C2D12' },
  photoSub: { fontSize: 12, fontWeight: '600', color: '#9A3412', lineHeight: 17 },
  perks: { flexDirection: 'row', gap: 8 },
  perk: { flex: 1, alignItems: 'center', gap: 6, padding: 10, borderRadius: 14, backgroundColor: colors.primarySoft },
  perkText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark, textAlign: 'center' },
  privacy: { fontSize: 12, color: colors.muted, lineHeight: 17 },
}));
