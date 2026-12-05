import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';

import { Pulse, Wiggle } from '@/components/Backdrop';

import { Tap } from '@/components/kit';
import { API_URL } from '@/lib/api/client';
import type { MatchedProduct, NearbyShop } from '@/lib/api/types';
import type { CategoryId } from '@/lib/types';
import { localName, money } from '@/lib/format';
import { formatDistance } from '@/lib/geo';
import { offerActive, offerBadge, priceWithOffer } from '@/lib/offers';
import type { LangCode } from '@/i18n/languages';
import type { Translate } from '@/lib/store';

/**
 * The rich yellow home screen pieces: a big "Nearby deals" sale banner with product-photo tiles,
 * and "Shop by category" picture tiles. Text uses a white face with a dark drop shadow so it reads
 * like a printed sale poster on the yellow background.
 */

export type Deal = { item: MatchedProduct; shop: NearbyShop };

export function dealsFrom(shops: NearbyShop[], max = 5): Deal[] {
  const out: Deal[] = [];
  for (const shop of shops) for (const item of shop.offer_items ?? []) if (offerActive(item.offer)) out.push({ item, shop });
  return out.slice(0, max);
}

/** Big headline in white with a deep shadow, like the lettering on a sale poster. */
export function PosterTitle({
  text,
  size = 30,
  icon,
  shadow = '#3D2600',
  iconColor = '#FFE14D',
}: {
  text: string;
  size?: number;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  shadow?: string;
  iconColor?: string;
}) {
  return (
    <View style={s.posterRow}>
      {icon && (
        <Wiggle>
          <Ionicons name={icon} size={size * 0.9} color={iconColor} style={[s.posterIcon, { textShadowColor: shadow }]} />
        </Wiggle>
      )}
      <Text style={[s.poster, { fontSize: size, lineHeight: size * 1.15, textShadowColor: shadow }]} numberOfLines={2} adjustsFontSizeToFit>
        {text}
      </Text>
      {icon && (
        <Wiggle every={3100}>
          <Ionicons name={icon} size={size * 0.9} color={iconColor} style={[s.posterIcon, { textShadowColor: shadow, transform: [{ scaleX: -1 }] }]} />
        </Wiggle>
      )}
    </View>
  );
}

export function DealsBanner({
  deals,
  km,
  lang,
  t,
  onOpen,
}: {
  deals: Deal[];
  km: number;
  lang: LangCode;
  t: Translate;
  onOpen: (shopId: string) => void;
}) {
  if (deals.length === 0) return null;
  const [first, ...rest] = deals;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <PosterTitle text={t('dealsTitle')} size={34} icon="flash" />
        <Text style={s.posterSub}>{t('dealsSub', { km })}</Text>
      </View>
      <Animated.View entering={FadeInDown.duration(450)} style={s.grid}>
        <FeaturedDeal deal={first} lang={lang} t={t} onPress={() => onOpen(first.shop.id)} />
        {rest.length > 0 && (
          <View style={s.right}>
            {rest.map((d) => (
              <DealTile key={d.item.id} deal={d} lang={lang} t={t} onPress={() => onOpen(d.shop.id)} />
            ))}
          </View>
        )}
      </Animated.View>
    </View>
  );
}

function FeaturedDeal({ deal, lang, t, onPress }: { deal: Deal; lang: LangCode; t: Translate; onPress: () => void }) {
  const { item, shop } = deal;
  const name = localName(item.names, lang, item.catalog_key ?? undefined, item.primary_lang);
  const after = priceWithOffer(item.price, 1, item.offer);
  const cut = after.saved > 0;
  return (
    <Tap onPress={onPress} style={s.featured}>
      <View style={s.featKick}>
        <Ionicons name="flash" size={12} color="#fff" />
        <Text style={s.featKicker}>{formatDistance(shop.distance_m)}</Text>
      </View>
      {cut ? (
        <View style={{ alignItems: 'center', gap: 0 }}>
          <View style={s.oldPrice}>
            <Text style={s.oldPriceText}>{money(item.price)}</Text>
          </View>
          <Pulse scale={1.08}>
            <View style={s.newPrice}>
              <Text style={s.newPriceText}>{money(after.total)}</Text>
            </View>
          </Pulse>
        </View>
      ) : (
        <View style={s.newPrice}>
          <Text style={[s.newPriceText, { fontSize: 15 }]} numberOfLines={2}>
            {offerBadge(item.offer!, t)}
          </Text>
        </View>
      )}
      <Text style={s.featName} numberOfLines={2}>
        {name}
      </Text>
      <Text style={s.featShop} numberOfLines={1}>
        {shop.name} · {formatDistance(shop.distance_m)}
      </Text>
      <Photo uri={item.image_url} style={s.featPhoto} />
    </Tap>
  );
}

function DealTile({ deal, lang, t, onPress }: { deal: Deal; lang: LangCode; t: Translate; onPress: () => void }) {
  const { item, shop } = deal;
  const name = localName(item.names, lang, item.catalog_key ?? undefined, item.primary_lang);
  return (
    <Tap onPress={onPress} style={s.tile}>
      <View style={s.tag}>
        <Text style={s.tagText} numberOfLines={2}>
          {offerBadge(item.offer!, t)}
        </Text>
      </View>
      <Text style={s.tileName} numberOfLines={1}>
        {name}
      </Text>
      <Text style={s.tileMeta} numberOfLines={1}>
        {formatDistance(shop.distance_m)} · {shop.name}
      </Text>
      <Photo uri={item.image_url} style={s.tilePhoto} />
    </Tap>
  );
}

function Photo({ uri, style }: { uri?: string | null; style: object }) {
  if (!uri) return <View style={[style, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="pricetags" size={34} color="#E0A21A" /></View>;
  return <Image source={{ uri }} style={style} contentFit="cover" transition={200} cachePolicy="memory-disk" />;
}

/** Photo per category, served from the API's built-in catalogue images. */
const CATEGORY_PHOTO: Partial<Record<CategoryId, string>> = {
  grocery: 'rice.jpg',
  vegetables: 'tomato.jpg',
  fruits: 'mango.jpg',
  fish: 'rohu.jpg',
  meat: 'chicken.jpg',
  dairy: 'milk.jpg',
  tea: 'tea.jpg',
  bakery: 'bread.jpg',
  sweets: 'rasagola.jpg',
  pharmacy: 'paracetamol.jpg',
  general: 'soap.jpg',
};

export function CategoryTiles({
  categories,
  active,
  onPick,
  t,
}: {
  categories: { id: CategoryId; label: string }[];
  active: CategoryId | 'all';
  onPick: (c: CategoryId) => void;
  t: Translate;
}) {
  return (
    <View style={{ gap: 12 }}>
      <PosterTitle text={t('shopByCategory')} size={24} icon="sparkles" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.catGrid} style={{ marginHorizontal: -18 }}>
        {categories.map(({ id: c, label }) => (
          <Tap key={c} onPress={() => onPick(c)} style={[s.catTile, active === c && s.catActive]}>
            <Image source={{ uri: `${API_URL}/catalog/${CATEGORY_PHOTO[c] ?? 'rice.jpg'}` }} style={s.catPhoto} contentFit="cover" cachePolicy="memory-disk" />
            <LinearGradient colors={['#1E8E3E', '#137333']} style={s.catBar}>
              <Text style={s.catText} numberOfLines={1} adjustsFontSizeToFit>
                {label}
              </Text>
            </LinearGradient>
          </Tap>
        ))}
      </ScrollView>
    </View>
  );
}

const CREAM = '#FFF4CF';
const GREEN = '#1E8E3E';
const INK = '#1A1A1A';

const s = StyleSheet.create({
  posterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6 },
  posterIcon: { textShadowColor: '#9A5B00', textShadowOffset: { width: 1, height: 2 }, textShadowRadius: 0 },
  poster: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: -0.5,
    textAlign: 'center',
    textShadowColor: '#3D2600',
    textShadowOffset: { width: 2, height: 3 },
    textShadowRadius: 0.5,
  },
  posterSub: { fontSize: 14, fontWeight: '800', color: '#3D2600', letterSpacing: 0.2 },
  grid: { flexDirection: 'row', gap: 10 },
  right: { flex: 2, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  featured: {
    flex: 1,
    minHeight: 250,
    backgroundColor: CREAM,
    borderRadius: 18,
    paddingTop: 14,
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  featKick: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#2B2B2B', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  featKicker: { fontSize: 11, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  oldPrice: { backgroundColor: '#3A3A3A', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginBottom: -2 },
  oldPriceText: { color: '#fff', fontSize: 14, fontWeight: '800', textDecorationLine: 'line-through' },
  newPrice: { backgroundColor: GREEN, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginHorizontal: 6 },
  newPriceText: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  featName: { fontSize: 17, fontWeight: '900', color: INK, textAlign: 'center', paddingHorizontal: 8 },
  featShop: { fontSize: 11, fontWeight: '700', color: 'rgba(26,26,26,0.65)', paddingHorizontal: 8 },
  featPhoto: { width: '100%', flex: 1, minHeight: 90, marginTop: 'auto' },
  tile: { width: '47.5%', flexGrow: 1, height: 170, backgroundColor: CREAM, borderRadius: 18, overflow: 'hidden', alignItems: 'center' },
  tag: { backgroundColor: GREEN, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '96%', borderWidth: 2, borderTopWidth: 0, borderColor: '#2B2B2B' },
  tagText: { color: '#fff', fontSize: 11, fontWeight: '900', textAlign: 'center', letterSpacing: 0.2 },
  tileMeta: { fontSize: 10, fontWeight: '700', color: 'rgba(26,26,26,0.6)', paddingHorizontal: 6 },
  tileName: { fontSize: 16, fontWeight: '900', color: '#2A2A2A', textAlign: 'center', marginTop: 6, paddingHorizontal: 6 },
  tilePhoto: { width: '100%', flex: 1, marginTop: 6 },
  catGrid: { gap: 10, paddingHorizontal: 18 },
  catTile: { width: 118, height: 138, borderRadius: 16, overflow: 'hidden', backgroundColor: CREAM, borderWidth: 2, borderColor: 'transparent' },
  catActive: { borderColor: INK },
  catPhoto: { flex: 1 },
  catBar: { paddingVertical: 6, paddingHorizontal: 6, alignItems: 'center' },
  catText: { color: '#fff', fontSize: 13, fontWeight: '900' },
});

const SLIDES: [string, string][] = [
  ['#7C3AED', '#4C1D95'],
  ['#E11D48', '#9F1239'],
  ['#0E9F6E', '#046C4E'],
  ['#2563EB', '#1E3A8A'],
  ['#EA580C', '#9A3412'],
];

/** Auto-sliding offer banners at the top of the home screen; swipe or wait for the next one. */
export function PromoCarousel({ deals, lang, t, onOpen }: { deals: Deal[]; lang: LangCode; t: Translate; onOpen: (shopId: string) => void }) {
  const [w, setW] = useState(0);
  const [idx, setIdx] = useState(0);
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const n = deals.length;
  useEffect(() => {
    if (n < 2 || !w) return;
    const id = setInterval(() => {
      setIdx((i) => {
        const next = (i + 1) % n;
        ref.current?.scrollTo({ x: next * w, animated: true });
        return next;
      });
    }, 3500);
    return () => clearInterval(id);
  }, [n, w]);
  if (n === 0) return null;
  return (
    <Animated.View entering={FadeInRight.duration(500)} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 8 }}>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => w && setIdx(Math.round(e.nativeEvent.contentOffset.x / w))}
        scrollEventThrottle={16}
      >
        {deals.map((d, i) => {
          const name = localName(d.item.names, lang, d.item.catalog_key ?? undefined, d.item.primary_lang);
          return (
            <Tap key={d.item.id} onPress={() => onOpen(d.shop.id)} style={{ width: w || 1 }}>
              <LinearGradient colors={SLIDES[i % SLIDES.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={c.slide}>
                <View style={c.slideRing} />
                <View style={[c.slideRing, { right: 40, top: 70, width: 120, height: 120 }]} />
                <View style={{ flex: 1, gap: 6, zIndex: 1 }}>
                  <View style={c.slideChip}>
                    <Ionicons name="flash" size={11} color="#1A1A1A" />
                    <Text style={c.slideChipText}>{formatDistance(d.shop.distance_m)}</Text>
                  </View>
                  <Text style={c.slideBadge} numberOfLines={2}>
                    {offerBadge(d.item.offer!, t)}
                  </Text>
                  <Text style={c.slideName} numberOfLines={1}>
                    {name} · {d.shop.name}
                  </Text>
                  <View style={c.slideBtn}>
                    <Text style={c.slideBtnText}>{t('shopNow')}</Text>
                    <Ionicons name="arrow-forward" size={14} color="#1A1A1A" />
                  </View>
                </View>
                <View style={c.slidePhotoWrap}>
                  <Photo uri={d.item.image_url} style={c.slidePhoto} />
                </View>
              </LinearGradient>
            </Tap>
          );
        })}
      </ScrollView>
      {n > 1 && (
        <View style={c.dots}>
          {deals.map((d, i) => (
            <View key={d.item.id} style={[c.dotI, i === idx && c.dotOn]} />
          ))}
        </View>
      )}
    </Animated.View>
  );
}

const c = StyleSheet.create({
  slide: { height: 150, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10, overflow: 'hidden' },
  slideRing: { position: 'absolute', right: -40, top: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.1)' },
  slideChip: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', backgroundColor: '#FFE14D', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  slideChipText: { fontSize: 11, fontWeight: '900', color: '#1A1A1A' },
  slideBadge: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4, lineHeight: 25, textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 1, height: 2 }, textShadowRadius: 0 },
  slideName: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  slideBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, marginTop: 2 },
  slideBtnText: { fontSize: 12, fontWeight: '900', color: '#1A1A1A' },
  slidePhotoWrap: { width: 112, height: 112, borderRadius: 56, overflow: 'hidden', borderWidth: 4, borderColor: 'rgba(255,255,255,0.85)', zIndex: 1 },
  slidePhoto: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dotI: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(61,38,0,0.3)' },
  dotOn: { width: 20, backgroundColor: '#3D2600' },
});
