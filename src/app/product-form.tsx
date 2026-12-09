import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/Backdrop';
import { Banner, Btn, FilterChip, IconBtn, Tap, TextField, Toggle, type } from '@/components/kit';
import { CatalogSheet } from '@/components/owner/CatalogSheet';
import { OfferEditor, offerValid } from '@/components/owner/OfferEditor';
import { WebPhotoSheet } from '@/components/owner/WebPhotoSheet';
import { VoiceButton } from '@/components/VoiceButton';
import { DURATIONS, durationText } from '@/lib/timing';
import { hintList } from '@/lib/hints';
import { haptic, type IconName } from '@/components/ui';
import { LANGUAGES, langInfo, type LangCode } from '@/i18n/languages';
import { useCatalog, useDeleteProduct, useMyShop, useProducts, useSaveProduct } from '@/lib/api/hooks';
import { uploadImage } from '@/lib/api/owner';
import type { CatalogRow } from '@/lib/api/types';
import { daysUntil, money, packLabel, todayISO, toISODate } from '@/lib/format';
import { findDictKey } from '@/lib/search';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import type { LocalizedName, Unit } from '@/lib/types';
import type { Offer } from '@/lib/offers';

const UNITS: Unit[] = ['kg', 'g', 'l', 'ml', 'pc', 'dozen', 'pack'];
const PRESETS: Record<Unit, number[]> = {
  kg: [1, 2, 5, 10, 25, 50],
  g: [50, 100, 200, 250, 300, 400, 500, 600, 700, 800, 900],
  l: [1, 2, 5, 10, 15],
  ml: [100, 200, 250, 500, 750, 900],
  pc: [1, 2, 4, 6, 10, 12, 20, 30],
  dozen: [1, 2, 3, 5],
  pack: [1, 2, 5, 10],
};

/** `path` is the stored image path for server/catalogue photos; local photos get one on upload. */
type Photo = { uri: string; local: boolean; path?: string | null } | null;

export default function ProductForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t, lang } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const shop = useMyShop().data;
  const products = useProducts(shop?.id).data;
  const catalog = useCatalog().data;
  const save = useSaveProduct();
  const del = useDeleteProduct();
  const existing = useMemo(() => products?.find((p) => p.id === id), [products, id]);

  const [photo, setPhoto] = useState<Photo>(existing?.image_url ? { uri: existing.image_url, local: false, path: existing.image_path } : null);
  const [writeLang, setWriteLang] = useState<LangCode>(existing?.primary_lang ?? lang);
  const [names, setNames] = useState<LocalizedName>(existing?.names ?? {});
  const [catalogKey, setCatalogKey] = useState<string | null>(existing?.catalog_key ?? null);
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [unit, setUnit] = useState<Unit>(existing?.unit ?? 'kg');
  const [unitQty, setUnitQty] = useState(existing ? String(existing.unit_qty) : '1');
  const [hasExpiry, setHasExpiry] = useState(existing ? !!existing.expiry : false);
  const [expiry, setExpiry] = useState(existing?.expiry ?? todayISO(7));
  const [inStock, setInStock] = useState(existing?.in_stock ?? true);
  const [offer, setOffer] = useState<Offer | null>(existing?.offer ?? null);
  /** Minutes the shop needs to make it ready (tailoring, made-to-order); null = ready now. */
  const [readyIn, setReadyIn] = useState<number | null>(existing?.ready_in_min ?? null);
  const [showTr, setShowTr] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [webSheet, setWebSheet] = useState(false);
  const [webCredit, setWebCredit] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [error, setError] = useState<string | null>(null);

  const typed = names[writeLang] ?? '';
  const filledLangs = Object.values(names).filter((v) => v?.trim()).length;
  const catalogItem = catalog?.find((c) => c.key === catalogKey);
  const photoCredit = photo && catalogItem?.image_url === photo.uri ? catalogItem.image_credit : photo && !photo.local ? webCredit : null;

  if (!shop) return null;

  // ------------------------------------------------------------- photo
  const pick = async (from: 'camera' | 'gallery') => {
    setError(null);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 0.9 };
    if (from === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError(t('cameraDenied'));
      const r = await ImagePicker.launchCameraAsync(opts);
      if (!r.canceled) setPhoto({ uri: r.assets[0].uri, local: true });
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return setError(t('galleryDenied'));
      const r = await ImagePicker.launchImageLibraryAsync(opts);
      if (!r.canceled) setPhoto({ uri: r.assets[0].uri, local: true });
    }
  };

  const pickCatalog = (c: CatalogRow) => {
    haptic('success');
    setSheet(false);
    setNames({ ...c.names, ...(typed && !c.names[writeLang] ? { [writeLang]: typed } : {}) });
    setCatalogKey(c.key);
    if (c.image_url) setPhoto({ uri: c.image_url, local: false, path: c.image_path });
    setUnit(c.unit);
    setUnitQty(String(c.unit_qty));
    if (!price) setPrice(String(c.default_price));
    if (c.shelf_days != null) {
      setHasExpiry(true);
      setExpiry(todayISO(c.shelf_days));
    }
  };

  // ------------------------------------------------------------- save / delete
  const submit = async () => {
    const priceN = parseFloat(price);
    const qtyN = parseFloat(unitQty);
    if (!typed.trim() && filledLangs === 0) return setError(t('required'));
    if (!(priceN > 0) || !(qtyN > 0)) return setError(t('required'));
    if (!offerValid(offer, unit)) return setError(t('required'));
    setError(null);

    const cleaned: LocalizedName = {};
    for (const [k, v] of Object.entries(names)) if (v?.trim()) cleaned[k as LangCode] = v.trim();
    const primary: LangCode = cleaned[writeLang] ? writeLang : (Object.keys(cleaned)[0] as LangCode);

    try {
      let image_path = photo?.path ?? null;
      if (photo?.local) {
        setPhase('uploading');
        image_path = (await uploadImage(photo.uri, 'product')).path;
        setPhoto({ ...photo, path: image_path, local: false });
      }
      setPhase('saving');
      await save.mutateAsync({
        id: existing?.id,
        shop_id: shop.id,
        names: cleaned,
        primary_lang: primary,
        catalog_key: catalogKey ?? findDictKey(cleaned[primary] ?? '') ?? null,
        price: priceN,
        unit_qty: qtyN,
        unit,
        expiry: hasExpiry ? expiry : null,
        in_stock: inStock,
        offer,
        ready_in_min: readyIn,
        image_path, // the server deletes the previous uploaded photo when this changes
      });
      haptic('success');
      router.back();
    } catch (e) {
      haptic('warning');
      setError(e instanceof Error && /network|fetch/i.test(e.message) ? t('networkError') : t('somethingWrong'));
    } finally {
      setPhase('idle');
    }
  };

  const remove = () => {
    if (!existing) return;
    const go = async () => {
      try {
        await del.mutateAsync(existing);
        router.back();
      } catch {
        setError(t('somethingWrong'));
      }
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(t('deleteConfirm'))) go();
    } else {
      Alert.alert(t('deleteConfirm'), pNameFor(names, lang), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('delete'), style: 'destructive', onPress: go },
      ]);
    }
  };

  const shiftExpiry = (days: number) => {
    const [y, m, d] = expiry.split('-').map(Number);
    setExpiry(toISODate(new Date(y, m - 1, d + days)));
  };
  const expDays = daysUntil(expiry) ?? 0;
  const expLabel = new Date(`${expiry}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const priceN = parseFloat(price) || 0;
  const qtyN = parseFloat(unitQty) || 0;
  const busy = phase !== 'idle';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#EEF8EB' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Backdrop variant="paper" count={18} glows={false} />
      <View style={[s.header, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8 }]}>
        <Backdrop variant="green" count={5} />
        <IconBtn icon="close" tint="#fff" bg="rgba(255,255,255,0.18)" bordered={false} onPress={() => router.back()} />
        <Text style={s.headTitle}>{existing ? t('editProduct') : t('addProduct')}</Text>
        {existing ? <IconBtn icon="trash-outline" tint="#fff" bg="rgba(220,38,38,0.85)" bordered={false} onPress={remove} /> : <View style={{ width: 40 }} />}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Photo */}
        <Animated.View entering={FadeInDown.duration(300)} style={s.card}>
          {photo ? (
            <View>
              <View style={s.photo}>
                <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                <View style={s.photoActions}>
                  <PhotoAction icon="camera-outline" label={t('takePhoto')} onPress={() => pick('camera')} />
                  <PhotoAction icon="images-outline" label={t('gallery')} onPress={() => pick('gallery')} />
                  <PhotoAction icon="globe-outline" label={t('webPhotos')} onPress={() => setWebSheet(true)} />
                  <PhotoAction icon="trash-outline" label={t('removePhoto')} onPress={() => setPhoto(null)} />
                </View>
              </View>
              {photoCredit ? (
                <Text style={s.credit} numberOfLines={1}>
                  {t('photoCredit')}: {photoCredit}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={s.photoEmpty}>
              <MaterialCommunityIcons name="image-plus" size={34} color={colors.faint} />
              <Text style={[type.small, { textAlign: 'center' }]}>{t('photo')}</Text>
              <View style={s.sourceRow}>
                <Source icon="camera-outline" label={t('takePhoto')} onPress={() => pick('camera')} />
                <Source icon="images-outline" label={t('gallery')} onPress={() => pick('gallery')} />
                <Source icon="globe-outline" label={t('webPhotos')} onPress={() => setWebSheet(true)} />
                <Source icon="library-outline" label={t('catalogue')} onPress={() => setSheet(true)} primary />
              </View>
            </View>
          )}
        </Animated.View>

        {/* Name */}
        <Animated.View entering={FadeInDown.delay(40).duration(300)} style={[s.card, s.pad]}>
          <View style={s.cardHead}>
            <Text style={type.heading}>{t('productName')}</Text>
            <Tap onPress={() => setSheet(true)} style={s.catalogLink}>
              <Ionicons name="library-outline" size={15} color={colors.brand} />
              <Text style={s.catalogLinkText}>{t('catalogue')}</Text>
            </Tap>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {LANGUAGES.map((l) => (
              <FilterChip key={l.code} label={l.native} active={writeLang === l.code} onPress={() => setWriteLang(l.code)} />
            ))}
          </ScrollView>
          <TextField
            label={t('nameIn', { lang: langInfo(writeLang).native })}
            value={typed}
            onChangeText={(v) => {
              setNames((n) => ({ ...n, [writeLang]: v }));
              setCatalogKey(null);
            }}
            placeholder={hintList(writeLang, 2)}
            right={
              <VoiceButton
                size={32}
                lang={writeLang}
                onText={(v) => {
                  setNames((n) => ({ ...n, [writeLang]: v }));
                  setCatalogKey(null);
                }}
              />
            }
          />
          {filledLangs > 1 && (
            <View style={s.inline}>
              <Ionicons name="language" size={15} color={colors.open} />
              <Text style={[type.small, { color: '#15803D', fontWeight: '600' }]}>{t('namesAdded', { n: filledLangs })}</Text>
            </View>
          )}
          {!catalogKey && (
            <View style={s.inline}>
              <Ionicons name="sparkles" size={14} color={colors.brand} />
              <Text style={[type.small, { flex: 1 }]}>{t('autoTranslateNote')}</Text>
            </View>
          )}
          <Tap onPress={() => setShowTr(!showTr)} style={s.expander} haptics={false}>
            <Text style={s.expanderText}>{t('translations')}</Text>
            <Ionicons name={showTr ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
          </Tap>
          {showTr && (
            <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
              {LANGUAGES.filter((l) => l.code !== writeLang).map((l) => (
                <TextField
                  key={l.code}
                  label={l.native}
                  value={names[l.code] ?? ''}
                  onChangeText={(v) => setNames((n) => ({ ...n, [l.code]: v }))}
                  right={<VoiceButton size={30} lang={l.code} onText={(v) => setNames((n) => ({ ...n, [l.code]: v }))} />}
                />
              ))}
            </Animated.View>
          )}
        </Animated.View>

        {/* Price */}
        <Animated.View entering={FadeInDown.delay(80).duration(300)} style={[s.card, s.pad]}>
          <Text style={type.heading}>{t('price')}</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TextField
              containerStyle={{ flex: 1.2 }}
              label={t('price')}
              prefix="₹"
              value={price}
              onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="0"
            />
            <TextField
              containerStyle={{ flex: 1 }}
              label={`${t('per')} (${t('quantity')})`}
              value={unitQty}
              onChangeText={(v) => setUnitQty(v.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
            />
          </View>
          <Text style={type.label}>{t('unit')}</Text>
          <View style={s.wrap}>
            {UNITS.map((u) => (
              <FilterChip
                key={u}
                label={packLabel(1, u, t).replace(/^1 /, '')}
                active={unit === u}
                onPress={() => {
                  setUnit(u);
                  setUnitQty(String(PRESETS[u][0]));
                }}
              />
            ))}
          </View>
          <View style={s.wrap}>
            {PRESETS[unit].map((n) => (
              <Tap key={n} onPress={() => setUnitQty(String(n))} style={[s.preset, unitQty === String(n) && s.presetOn]}>
                <Text style={[s.presetText, unitQty === String(n) && { color: colors.brandDark }]}>{packLabel(n, unit, t)}</Text>
              </Tap>
            ))}
          </View>
          <View style={s.preview}>
            <Text style={type.small}>{t('customersSee')}</Text>
            <Text style={s.previewPrice}>
              {priceN > 0 ? money(priceN) : '₹ —'} <Text style={s.previewPer}>/ {packLabel(qtyN, unit, t)}</Text>
            </Text>
          </View>
        </Animated.View>

        {/* Expiry */}
        <Animated.View entering={FadeInDown.delay(120).duration(300)} style={[s.card, s.pad]}>
          <View style={s.cardHead}>
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>{t('expiryDate')}</Text>
              {!hasExpiry && <Text style={type.small}>{t('noExpiry')}</Text>}
            </View>
            <Toggle value={hasExpiry} onChange={setHasExpiry} onColor={colors.brand} />
          </View>
          {hasExpiry && (
            <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
              <View style={s.dateRow}>
                <IconBtn icon="chevron-back" onPress={() => shiftExpiry(-1)} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={s.date}>{expLabel}</Text>
                  <Text style={[type.small, expDays <= 3 && { color: expDays < 0 ? colors.closed : colors.warn, fontWeight: '600' }]}>
                    {expDays < 0 ? t('expired') : expDays === 0 ? t('expiresToday') : t('expiresIn', { n: expDays })}
                  </Text>
                </View>
                <IconBtn icon="chevron-forward" onPress={() => shiftExpiry(1)} />
              </View>
              <View style={s.wrap}>
                {[1, 3, 7, 30, 90, 365].map((d) => (
                  <Tap key={d} onPress={() => setExpiry(todayISO(d))} style={s.preset}>
                    <Text style={s.presetText}>+{d >= 365 ? '1y' : d >= 30 ? `${Math.round(d / 30)}m` : `${d}d`}</Text>
                  </Tap>
                ))}
              </View>
            </Animated.View>
          )}
        </Animated.View>

        {/* Ready in: how long the shop needs (e.g. saree fall in 2 days) */}
        <Animated.View entering={FadeInDown.delay(130).duration(300)} style={[s.card, s.pad, { gap: 10 }]}>
          <Text style={type.heading}>{t('readyInTitle')}</Text>
          <Text style={type.small}>{t('readyInSub')}</Text>
          <View style={s.wrap}>
            {[null, ...DURATIONS].map((m) => (
              <Tap key={m ?? 0} onPress={() => setReadyIn(m)} style={[s.preset, readyIn === m && s.presetOn]}>
                <Text style={[s.presetText, readyIn === m && { color: colors.brandDark }]}>{m ? durationText(m, t) : t('readyNow')}</Text>
              </Tap>
            ))}
          </View>
        </Animated.View>

        {/* Offer */}
        <Animated.View entering={FadeInDown.delay(140).duration(300)} style={[s.card, s.pad, { gap: 12 }]}>
          <Text style={type.heading}>{t('offer')}</Text>
          <OfferEditor value={offer} onChange={setOffer} price={parseFloat(price) || 0} unit={unit} unitQty={parseFloat(unitQty) || 1} />
        </Animated.View>

        {/* Stock */}
        <Animated.View entering={FadeInDown.delay(160).duration(300)} style={[s.card, s.pad, s.cardHead]}>
          <View style={{ flex: 1 }}>
            <Text style={type.heading}>{inStock ? t('inStock') : t('outOfStock')}</Text>
          </View>
          <Toggle value={inStock} onChange={setInStock} />
        </Animated.View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        {error && <Banner tone="error" text={error} />}
        <Btn
          title={phase === 'uploading' ? t('uploadingPhoto') : phase === 'saving' ? t('saving') : t('save')}
          icon="checkmark"
          onPress={submit}
          loading={false}
          disabled={busy}
        />
      </View>

      <WebPhotoSheet
        visible={webSheet}
        initialQuery={names.en?.trim() || typed}
        onClose={() => setWebSheet(false)}
        onPicked={(p) => {
          setWebSheet(false);
          setWebCredit(p.credit);
          setPhoto({ uri: p.url, local: false, path: p.path });
        }}
      />
      <CatalogSheet visible={sheet} onClose={() => setSheet(false)} onPick={pickCatalog} initialQuery={typed} shopCategory={shop.category} />
    </KeyboardAvoidingView>
  );
}

function pNameFor(names: LocalizedName, lang: LangCode) {
  return names[lang] ?? Object.values(names).find(Boolean) ?? '';
}

function Source({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Tap onPress={onPress} style={[s.source, primary && { backgroundColor: colors.brand, borderColor: colors.brand }]}>
      <Ionicons name={icon} size={20} color={primary ? '#fff' : colors.brand} />
      <Text style={[s.sourceText, primary && { color: '#fff' }]}>{label}</Text>
    </Tap>
  );
}

function PhotoAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={s.photoAction}>
      <Ionicons name={icon} size={16} color="#fff" />
      <Text style={s.photoActionText}>{label}</Text>
    </Tap>
  );
}

const s = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 16, overflow: 'hidden', borderBottomLeftRadius: 24, borderBottomRightRadius: 24, backgroundColor: '#0B7A3B' },
  headTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  card: { backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden', shadowColor: '#0B5D2E', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  pad: { padding: 16, gap: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  photo: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.chip },
  photoActions: { position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', gap: 8 },
  photoAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15,23,42,0.62)',
  },
  photoActionText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  credit: { fontSize: 11, color: colors.muted, paddingHorizontal: 12, paddingVertical: 8 },
  photoEmpty: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 16 },
  sourceRow: { flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' },
  source: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.25,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  sourceText: { fontSize: 13, fontWeight: '700', color: colors.brandDark },
  catalogLink: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: colors.brandSoft },
  catalogLinkText: { color: colors.brand, fontWeight: '700', fontSize: 13 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  expander: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  expanderText: { fontSize: 14, fontWeight: '600', color: colors.inkSoft },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { paddingHorizontal: 14, height: 34, justifyContent: 'center', borderRadius: 10, backgroundColor: colors.chip },
  presetOn: { backgroundColor: colors.brandSoft },
  presetText: { fontSize: 14, fontWeight: '600', color: colors.inkSoft },
  preview: { backgroundColor: colors.bg, borderRadius: 12, padding: 12, gap: 2 },
  previewPrice: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  previewPer: { fontSize: 14, fontWeight: '600', color: colors.muted },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { fontSize: 17, fontWeight: '700', color: colors.ink },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFFFFF' },
}));
