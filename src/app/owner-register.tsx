import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AuthLayout } from '@/components/AuthLayout';
import { Banner, Btn, CategoryBadge, Empty, Tap, TextField, type } from '@/components/kit';
import { pickImage, PhotoSourceSheet } from '@/components/PhotoSourceSheet';
import { offerFingerprint, PinSetupModal } from '@/components/PinPad';
import { markUnlocked } from '@/lib/appLock';
import { ShopMap } from '@/components/ShopMap';
import { Image } from 'expo-image';
import { api } from '@/lib/api/client';
import { uploadImage } from '@/lib/api/owner';
import { haptic } from '@/components/ui';
import type { StringKey } from '@/i18n/strings';
import { useAuth } from '@/lib/auth';
import { CATEGORIES } from '@/lib/catalog';
import { categoryLabel, OTHER, useExtraCategories } from '@/lib/categories';
import { FALLBACK_LOCATION } from '@/lib/geo';
import { addressFor, detectLocation } from '@/lib/location';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import type { CategoryId, LatLng } from '@/lib/types';

const STEPS = 4;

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
  const { t, lang } = useApp();
  const { signUp } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState<CategoryId>('grocery');
  const [categoryRequest, setCategoryRequest] = useState('');
  const extraCats = useExtraCategories();
  const [address, setAddress] = useState('');
  const [loc, setLoc] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [locDenied, setLocDenied] = useState(false);
  /** Shop photo chosen on the last step (required); uploaded right after the account is made. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [ownerPhoto, setOwnerPhoto] = useState<string | null>(null);
  const [photoSheet, setPhotoSheet] = useState<'shop' | 'owner' | null>(null);

  const choosePhoto = async (which: 'shop' | 'owner', from: 'camera' | 'gallery') => {
    const r = await pickImage(from, which === 'shop' ? [4, 3] : [1, 1]);
    if (!r) return;
    if ('error' in r) return setError(t(r.error));
    setError(null);
    (which === 'shop' ? setPhoto : setOwnerPhoto)(r.uri);
  };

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
      if (mobile.length !== 10) return t('invalidMobile');
    }
    if (step === 1 && shopName.trim().length < 2) return t('required');
    if (step === 1 && category === OTHER && categoryRequest.trim().length < 2) return t('typeYourShopKind');
    if (step === 2 && (!loc || !address.trim())) return t('required');
    if (step === 3 && (!photo || !ownerPhoto)) return t('photosRequired');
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
    setPinOpen(true); // last step: make the 4-digit login PIN
  };

  const register = async (pin?: string): Promise<string | null> => {
    setPinOpen(false);
    markUnlocked('owner'); // just made the PIN: don't ask for it again right away
    setBusy(true);
    const res = await signUp(email, undefined, {
      name: shopName.trim(),
      category,
      ...(category === OTHER ? { category_request: categoryRequest.trim() } : {}),
      owner_name: name.trim(),
      mobile,
      address: address.trim(),
      latitude: loc!.latitude,
      longitude: loc!.longitude,
    }, pin);
    if (res.error) {
      setBusy(false);
      haptic('warning');
      setError(t(res.error as StringKey) ?? res.error);
      if (res.error === 'emailTaken' || res.error === 'weakPassword') setStep(0);
      return null;
    }
    // Save the shop photo now that the account exists. If it fails, the dashboard asks again.
    if (!res.needsConfirmation && photo && ownerPhoto) {
      try {
        const [shopUp, ownerUp] = await Promise.all([uploadImage(photo, 'shop'), uploadImage(ownerPhoto, 'owner')]);
        await api('/me/shop', { method: 'PATCH', body: { photo_path: shopUp.path, owner_photo_path: ownerUp.path } });
      } catch {
        // the dashboard shows the "add your shop photo" card
      }
    }
    setBusy(false);
    haptic('success');
    if (res.needsConfirmation) setSentTo(email.trim());
    else {
      if (pin) void offerFingerprint('owner', { email: email.trim().toLowerCase(), pin, label: email.trim().toLowerCase() }, t);
      router.replace('/owner');
    }
    return null;
  };

  if (sentTo) {
    return (
      <AuthLayout theme="owner" title={t('confirmEmailTitle')} footer={<Btn title={t('backToSignIn')} onPress={() => router.replace('/owner-login')} />}>
        <Empty icon="mail-unread-outline" title={sentTo} body={t('confirmEmailBody', { email: sentTo })} />
      </AuthLayout>
    );
  }

  const titles = [t('stepAccount'), t('stepShop'), t('stepLocation'), t('photosStep')];

  return (
    <AuthLayout
      theme="owner"
      title={titles[step]}
      subtitle={`${t('registerTitle')} · ${t('stepOf', { n: step + 1, m: STEPS })}`}
      top={<StepBar step={step} />}
      onBack={step > 0 ? () => setStep(step - 1) : undefined}
      footer={
        <>
          <PinSetupModal visible={pinOpen} onClose={() => setPinOpen(false)} onDone={register} onSkip={() => void register()} />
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
              {[...CATEGORIES.map((c) => c.id), ...extraCats.map((c) => c.key), OTHER].map((id) => {
                const active = id === category;
                return (
                  <Tap key={id} onPress={() => setCategory(id)} style={[s.cat, active && s.catActive]}>
                    <CategoryBadge category={id} size={40} color={active ? '#fff' : colors.brand} bg={active ? colors.brand : colors.brandSoft} />
                    <Text style={[s.catText, active && { color: colors.brandDark }]} numberOfLines={1}>
                      {categoryLabel(id, t, lang)}
                    </Text>
                    {active && <Ionicons name="checkmark-circle" size={18} color={colors.brand} style={s.catCheck} />}
                  </Tap>
                );
              })}
            </View>
            {category === OTHER && (
              <TextField
                label={t('whatKindOfShop')}
                icon="create-outline"
                value={categoryRequest}
                onChangeText={setCategoryRequest}
                placeholder={t('whatKindOfShopEg')}
                autoCapitalize="sentences"
                maxLength={60}
                hint={t('otherCategoryHint')}
              />
            )}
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

      {step === 3 && (
        <Animated.View key="s3" entering={FadeInRight.duration(250)} style={{ gap: 16 }}>
          {/* Shop photo */}
          <Text style={type.label}>{t('shopPhoto')} *</Text>
          <Tap onPress={() => setPhotoSheet('shop')} style={s.photoBox}>
            {photo ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <View style={{ alignItems: 'center', gap: 6, padding: 16 }}>
                <Ionicons name="storefront" size={40} color="#B45309" />
                <Text style={s.photoTitle}>{t('addShopPhoto')}</Text>
                <Text style={s.photoSub}>{t('takePhoto')} / {t('gallery')}</Text>
              </View>
            )}
            {photo && (
              <View style={s.photoChange}>
                <Ionicons name="camera" size={14} color="#fff" />
                <Text style={s.photoChangeText}>{t('changePhoto')}</Text>
              </View>
            )}
          </Tap>
          {/* Owner photo */}
          <Text style={type.label}>{t('ownerPhoto')} *</Text>
          <Tap onPress={() => setPhotoSheet('owner')} style={s.ownerRow}>
            <View style={s.ownerCircle}>
              {ownerPhoto ? <Image source={{ uri: ownerPhoto }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="person" size={38} color="#0B7A3B" />}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.photoTitle}>{name.trim() || t('ownerPhoto')}</Text>
              <Text style={s.photoSub}>{ownerPhoto ? t('changePhoto') : `${t('takePhoto')} / ${t('gallery')}`}</Text>
            </View>
            <Ionicons name="camera" size={24} color="#0B7A3B" />
          </Tap>
          <Text style={[type.small, { textAlign: 'center' }]}>{t('shopPhotoRequired')}</Text>
        </Animated.View>
      )}
      <PhotoSourceSheet
        visible={photoSheet !== null}
        title={photoSheet === 'owner' ? t('ownerPhoto') : t('shopPhoto')}
        onClose={() => setPhotoSheet(null)}
        onPick={(from) => photoSheet && choosePhoto(photoSheet, from)}
      />
    </AuthLayout>
  );
}

const s = themed(() => StyleSheet.create({
    photoBox: { aspectRatio: 4 / 3, borderRadius: 22, overflow: 'hidden', backgroundColor: '#FFF4CF', borderWidth: 2, borderStyle: 'dashed', borderColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' },
    photoTitle: { fontSize: 18, fontWeight: '900', color: '#92400E' },
    photoSub: { fontSize: 13, fontWeight: '700', color: '#B45309', textAlign: 'center' },
    photoChange: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(11,122,59,0.95)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
    photoChangeText: { color: '#fff', fontSize: 12, fontWeight: '900' },
    ownerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 22, backgroundColor: '#E8F7EE', borderWidth: 2, borderStyle: 'dashed', borderColor: '#0B7A3B' },
    ownerCircle: { width: 76, height: 76, borderRadius: 38, overflow: 'hidden', backgroundColor: '#DFF6CF', alignItems: 'center', justifyContent: 'center' },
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
}));
