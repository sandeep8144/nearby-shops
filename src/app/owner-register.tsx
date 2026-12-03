import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AuthLayout } from '@/components/AuthLayout';
import { Banner, Btn, CategoryBadge, Empty, Tap, TextField, type } from '@/components/kit';
import { ShopMap } from '@/components/ShopMap';
import { haptic } from '@/components/ui';
import type { StringKey } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { CATEGORIES } from '@/lib/catalog';
import { FALLBACK_LOCATION } from '@/lib/geo';
import { addressFor, detectLocation } from '@/lib/location';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import type { CategoryId, LatLng } from '@/lib/types';

const STEPS = 3;

function StepBar({ step }: { step: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: STEPS }).map((_, i) => (
        <Seg key={i} on={i <= step} />
      ))}
    </View>
  );
}

function Seg({ on }: { on: boolean }) {
  const v = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    v.value = withTiming(on ? 1 : 0, { duration: 250 });
  }, [on, v]);
  const fill = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
      <Animated.View style={[{ height: 4, backgroundColor: '#fff' }, fill]} />
    </View>
  );
}

export default function OwnerRegister() {
  const { t } = useApp();
  const { signUp } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState<CategoryId>('grocery');
  const [address, setAddress] = useState('');
  const [loc, setLoc] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [locDenied, setLocDenied] = useState(false);

  const detect = async () => {
    setLocating(true);
    setLocDenied(false);
    try {
      const r = await detectLocation();
      if (!r) {
        setLocDenied(true);
        setLoc((l) => l ?? FALLBACK_LOCATION);
      } else {
        setLoc(r.loc);
        if (r.address) setAddress(r.address);
        haptic('success');
      }
    } catch {
      setLocDenied(true);
      setLoc((l) => l ?? FALLBACK_LOCATION);
    } finally {
      setLocating(false);
    }
  };

  const validate = (): string | null => {
    if (step === 0) {
      if (!name.trim()) return t('required');
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return t('invalidEmail');
      if (password.length < 6) return t('weakPassword');
      if (mobile.length !== 10) return t('invalidMobile');
    }
    if (step === 1 && shopName.trim().length < 2) return t('required');
    if (step === 2 && (!loc || !address.trim())) return t('required');
    return null;
  };

  const next = async () => {
    const err = validate();
    if (err) {
      haptic('warning');
      setError(err);
      return;
    }
    setError(null);
    if (step < STEPS - 1) {
      setStep(step + 1);
      if (step + 1 === 2 && !loc && !locating) detect();
      return;
    }
    setBusy(true);
    const res = await signUp(email, password, {
      name: shopName.trim(),
      category,
      owner_name: name.trim(),
      mobile,
      address: address.trim(),
      latitude: loc!.latitude,
      longitude: loc!.longitude,
    });
    setBusy(false);
    if (res.error) {
      haptic('warning');
      setError(t(res.error as StringKey) ?? res.error);
      if (res.error === 'emailTaken' || res.error === 'weakPassword') setStep(0);
      return;
    }
    haptic('success');
    if (res.needsConfirmation) setSentTo(email.trim());
    else router.replace('/owner');
  };

  if (sentTo) {
    return (
      <AuthLayout theme="owner" title={t('confirmEmailTitle')} footer={<Btn title={t('backToSignIn')} onPress={() => router.replace('/owner-login')} />}>
        <Empty icon="mail-unread-outline" title={sentTo} body={t('confirmEmailBody', { email: sentTo })} />
      </AuthLayout>
    );
  }

  const titles = [t('stepAccount'), t('stepShop'), t('stepLocation')];

  return (
    <AuthLayout
      theme="owner"
      title={titles[step]}
      subtitle={`${t('registerTitle')} · ${t('stepOf', { n: step + 1, m: STEPS })}`}
      top={<StepBar step={step} />}
      onBack={step > 0 ? () => setStep(step - 1) : undefined}
      footer={
        <>
          {error && <Banner tone="error" text={error} />}
          <Btn
            title={step === STEPS - 1 ? t('register') : t('next')}
            icon={step === STEPS - 1 ? 'checkmark' : 'arrow-forward'}
            onPress={next}
            loading={busy}
          />
          {step === 0 && (
            <Tap onPress={() => router.replace('/owner-login')} style={{ alignItems: 'center', paddingVertical: 6 }}>
              <Text style={{ color: colors.brand, fontWeight: '700' }}>{t('haveAccount')}</Text>
            </Tap>
          )}
        </>
      }
    >
      {step === 0 && (
        <Animated.View key="s0" entering={FadeInRight.duration(250)} style={{ gap: 16 }}>
          <TextField label={t('ownerName')} icon="person-outline" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
          <TextField label={t('email')} icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
          <TextField label={t('password')} icon="lock-closed-outline" value={password} onChangeText={setPassword} secure hint={t('passwordHint')} autoComplete="new-password" />
          <TextField
            label={t('mobile')}
            prefix="+91"
            value={mobile}
            onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
            keyboardType="phone-pad"
            placeholder="98765 43210"
            autoComplete="tel"
          />
        </Animated.View>
      )}

      {step === 1 && (
        <Animated.View key="s1" entering={FadeInRight.duration(250)} style={{ gap: 18 }}>
          <TextField label={t('shopName')} icon="storefront-outline" value={shopName} onChangeText={setShopName} placeholder="Maa Tarini Kirana" autoCapitalize="words" />
          <View style={{ gap: 10 }}>
            <Text style={type.label}>{t('category')}</Text>
            <View style={s.grid}>
              {CATEGORIES.map((c) => {
                const active = c.id === category;
                return (
                  <Tap key={c.id} onPress={() => setCategory(c.id)} style={[s.cat, active && s.catActive]}>
                    <CategoryBadge category={c.id} size={40} color={active ? '#fff' : colors.brand} bg={active ? colors.brand : colors.brandSoft} />
                    <Text style={[s.catText, active && { color: colors.brandDark }]} numberOfLines={1}>
                      {t(`cat_${c.id}`)}
                    </Text>
                    {active && <Ionicons name="checkmark-circle" size={18} color={colors.brand} style={s.catCheck} />}
                  </Tap>
                );
              })}
            </View>
          </View>
        </Animated.View>
      )}

      {step === 2 && (
        <Animated.View key="s2" entering={FadeInRight.duration(250)} style={{ gap: 14 }}>
          <View style={s.map}>
            {loc ? (
              <ShopMap
                center={loc}
                pin={loc}
                zoomDelta={0.005}
                onPinChange={async (p) => {
                  setLoc(p);
                  const a = await addressFor(p);
                  if (a) setAddress(a);
                }}
              />
            ) : (
              <View style={s.mapLoading}>
                <ActivityIndicator color={colors.brand} />
                <Text style={type.small}>{t('locating')}</Text>
              </View>
            )}
            {loc && !locating && (
              <Animated.View entering={FadeIn} style={s.mapTag}>
                <Ionicons name="checkmark-circle" size={15} color={colors.open} />
                <Text style={s.mapTagText}>{t('locationDetected')}</Text>
              </Animated.View>
            )}
          </View>
          <Text style={[type.small, { textAlign: 'center' }]}>{t('dragToAdjust')}</Text>
          {locDenied && <Banner tone="warn" text={t('locationDenied')} />}
          <Btn title={locating ? t('locating') : t('detectLocation')} icon="locate-outline" variant="secondary" onPress={detect} loading={locating} size="md" />
          <TextField label={t('address')} icon="location-outline" value={address} onChangeText={setAddress} multiline />
        </Animated.View>
      )}
    </AuthLayout>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cat: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1.25,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  catActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  catText: { fontSize: 13, fontWeight: '600', color: colors.inkSoft },
  catCheck: { position: 'absolute', top: 6, right: 6 },
  map: { height: 260, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.line },
  mapLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  mapTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  mapTagText: { fontSize: 12, fontWeight: '700', color: colors.ink },
});
