import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, CATEGORY_ICON, Tap, type } from '@/components/kit';
import { LanguageGrid, LanguageSheet } from '@/components/LanguageSheet';
import type { IconName } from '@/components/ui';
import { langInfo } from '@/i18n/languages';
import { useAuth } from '@/lib/auth';
import { CATEGORIES } from '@/lib/catalog';
import { detectRegion, quickRegion, type Region } from '@/lib/region';
import { useApp } from '@/lib/store';
import { colors, gradients } from '@/lib/theme';

/** Endless strip of shop categories gliding across the hero. */
function CategoryMarquee() {
  const { t } = useApp();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!w) return;
    x.value = 0;
    x.value = withRepeat(withTiming(-w, { duration: w * 28, easing: Easing.linear }), -1, false);
  }, [w, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const row = (k: string) => (
    <View style={s.marqueeRow} onLayout={k === 'a' ? (e) => setW(e.nativeEvent.layout.width) : undefined}>
      {CATEGORIES.map((c) => (
        <View key={`${k}-${c.id}`} style={s.pill}>
          <MaterialCommunityIcons name={CATEGORY_ICON[c.id]} size={16} color="#fff" />
          <Text style={s.pillText}>{t(`cat_${c.id}`)}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={s.marquee}>
      <Animated.View style={[{ flexDirection: 'row' }, st]}>
        {row('a')}
        {row('b')}
      </Animated.View>
    </View>
  );
}

export default function Welcome() {
  const { t, lang, setLang, hasChosenLang, lastMode } = useApp();
  const { session, customer } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [pickLang, setPickLang] = useState(!hasChosenLang);
  const [sheet, setSheet] = useState(false);
  const [region, setRegion] = useState<Region>(quickRegion);
  const [detecting, setDetecting] = useState(pickLang);
  const touched = useRef(false); // the person picked a language themselves
  const signedIn = !!session || !!customer;

  // First launch only: suggest the language of the person's state (India) or show all languages.
  useEffect(() => {
    if (!pickLang || signedIn) return;
    let alive = true;
    if (!hasChosenLang) setLang(quickRegion().suggested);
    detectRegion().then((r) => {
      if (!alive) return;
      setRegion(r);
      setDetecting(false);
      if (!touched.current) setLang(r.suggested);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickLang]);

  // Registered people never see this screen again: straight into their portal until they log out.
  if (customer && (lastMode === 'customer' || !session)) return <Redirect href="/customer" />;
  if (session) return <Redirect href="/owner" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { paddingTop: insets.top + 14 }]}>
        <MaterialCommunityIcons name="storefront-outline" size={280} color="rgba(255,255,255,0.05)" style={s.watermark} />
        <View style={s.topRow}>
          <Image source={require('../../assets/logo.png')} style={s.logo} contentFit="cover" />
          <Text style={s.brand}>{t('appName')}</Text>
          <View style={{ flex: 1 }} />
          {!pickLang && (
            <Tap onPress={() => setSheet(true)} style={s.langBtn}>
              <Ionicons name="globe-outline" size={16} color="#fff" />
              <Text style={s.langText}>{langInfo(lang).native}</Text>
            </Tap>
          )}
        </View>
        <Animated.Text entering={FadeInUp.duration(550)} style={s.headline}>
          {t('welcomeHeadline')}
        </Animated.Text>
        <Animated.Text entering={FadeInUp.delay(120).duration(550)} style={s.sub}>
          {t('tagline')}
        </Animated.Text>
        <Animated.View entering={FadeIn.delay(300).duration(600)}>
          <CategoryMarquee />
        </Animated.View>
      </LinearGradient>

      <ScrollView style={s.sheet} contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 28 }} showsVerticalScrollIndicator={false}>
        {pickLang ? (
          <Animated.View key="lang" entering={FadeInDown.duration(350)} style={{ gap: 16 }}>
            <Text style={type.title}>{t('chooseLanguage')}</Text>
            {detecting && (
              <View style={s.detecting}>
                <ActivityIndicator size="small" color={colors.brand} />
                <Text style={type.small}>{t('detectingLanguage')}</Text>
              </View>
            )}
            <LanguageGrid
              key={`${region.inIndia}-${region.suggested}`}
              value={lang}
              onChange={(l) => {
                touched.current = true;
                setLang(l);
              }}
              accent={colors.brand}
              inIndia={region.inIndia}
              suggested={region.suggested}
              place={region.place}
            />
            <Btn
              title={t('continue')}
              icon="arrow-forward"
              onPress={() => {
                setLang(lang);
                setPickLang(false);
              }}
            />
          </Animated.View>
        ) : (
          <Animated.View key="roles" style={{ gap: 14 }}>
            <Animated.Text entering={FadeInDown.duration(300)} style={[type.overline, { marginBottom: 2 }]}>
              {t('welcomeQuestion')}
            </Animated.Text>
            <RoleCard
              delay={60}
              icon="bag-handle"
              title={t('iAmCustomer')}
              subtitle={t('iAmCustomerSub')}
              colors={['#F97316', '#E11D48']}
              onPress={() => router.push('/customer-register')}
            />
            <RoleCard
              delay={140}
              icon="storefront"
              title={t('iAmOwner')}
              subtitle={t('iAmOwnerSub')}
              colors={['#0D8A6A', '#065A45']}
              onPress={() => router.push('/owner-register')}
            />
            <Animated.View entering={FadeInDown.delay(220).duration(350)} style={s.signins}>
              <Text style={[type.small, { textAlign: 'center' }]}>{t('haveAccount')}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Btn title={t('customerSignInBtn')} icon="person-outline" variant="outline" size="md" style={{ flex: 1 }} onPress={() => router.push('/login')} />
                <Btn title={t('shopSignInBtn')} icon="storefront-outline" variant="outline" size="md" style={{ flex: 1 }} onPress={() => router.push('/owner-login')} />
              </View>
            </Animated.View>
          </Animated.View>
        )}
      </ScrollView>
      <LanguageSheet visible={sheet} onClose={() => setSheet(false)} accent={colors.brand} />
    </View>
  );
}

function RoleCard({
  icon,
  title,
  subtitle,
  colors: c,
  onPress,
  delay,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  colors: readonly [string, string];
  onPress: () => void;
  delay: number;
}) {
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(400)}>
      <Tap onPress={onPress}>
        <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.role}>
          <Ionicons name={icon} size={110} color="rgba(255,255,255,0.1)" style={s.roleWatermark} />
          <View style={s.roleIcon}>
            <Ionicons name={icon} size={26} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.roleTitle}>{title}</Text>
            <Text style={s.roleSub}>{subtitle}</Text>
          </View>
          <View style={s.roleArrow}>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </View>
        </LinearGradient>
      </Tap>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  hero: { paddingHorizontal: 22, paddingBottom: 44, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -60, top: 40 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 40, height: 40, borderRadius: 11, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)' },
  brand: { color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  langBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  langText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  headline: { color: '#fff', fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 40, marginTop: 36 },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 15, marginTop: 10 },
  marquee: { marginTop: 22, marginHorizontal: -22, overflow: 'hidden' },
  marqueeRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  pillText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  sheet: { flex: 1, marginTop: -22, backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  detecting: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 18, overflow: 'hidden', minHeight: 110 },
  roleWatermark: { position: 'absolute', right: -14, bottom: -24 },
  roleIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  roleTitle: { color: '#fff', fontSize: 19, fontWeight: '800', letterSpacing: -0.2 },
  roleSub: { color: 'rgba(255,255,255,0.88)', fontSize: 13, lineHeight: 18 },
  roleArrow: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  signins: { gap: 10, marginTop: 8 },
});
