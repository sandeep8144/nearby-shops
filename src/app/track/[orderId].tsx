import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiveDot } from '@/components/Backdrop';
import { Btn, IconBtn } from '@/components/kit';
import type { MapMark } from '@/components/map/leafletHtml';
import { ShopMap } from '@/components/ShopMap';
import { useTrack } from '@/lib/api/hooks';
import { distanceMeters, formatDistance } from '@/lib/geo';
import { callNumber, openDirections } from '@/lib/links';
import { useApp } from '@/lib/store';

/**
 * Live map for one order, refreshed every 4 s:
 *  - pickup: the shop sees the customer walking in (when the customer shares)
 *  - delivery: the customer sees the shop's phone on the way; the shop sees the address
 */
export default function TrackOrder() {
  const { orderId, as } = useLocalSearchParams<{ orderId: string; as?: string }>();
  const role = as === 'owner' ? 'owner' : 'customer';
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = useTrack(role, orderId);
  const d = q.data;

  // Seconds since the last live update, ticking every second.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const mover = d ? (d.fulfilment === 'delivery' ? d.rider : d.customer) : null;
  const goal = d ? (d.fulfilment === 'delivery' ? d.destination : d.shop) : null;

  const marks = useMemo<MapMark[]>(() => {
    if (!d) return [];
    const list: MapMark[] = [{ id: 'shop', kind: 'shop', latitude: d.shop.latitude, longitude: d.shop.longitude, label: d.shop.name }];
    if (d.destination) list.push({ id: 'home', kind: 'home', latitude: d.destination.latitude, longitude: d.destination.longitude, label: t('deliverTo') });
    if (mover) list.push({ id: 'mover', kind: d.fulfilment === 'delivery' ? 'rider' : 'person', latitude: mover.latitude, longitude: mover.longitude, label: '' });
    return list;
    // the mover id stays the same, so the map zooms once and then just moves the dot
  }, [d, mover, t]);

  if (!d) {
    return (
      <View style={[s.page, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color="#0B7A3B" />
      </View>
    );
  }

  const away = mover && goal ? formatDistance(distanceMeters(mover, goal)) : null;
  const ago = mover ? Math.max(0, Math.round((now - new Date(mover.updated_at).getTime()) / 1000)) : null;
  const finished = !['pending', 'accepted', 'ready'].includes(d.status);
  const headline = d.fulfilment === 'delivery' ? (role === 'owner' ? t('youAreDelivering') : t('riderComing')) : role === 'owner' ? t('customerOnWay') : t('youAreSharing');

  return (
    <View style={s.page}>
      <StatusBar style="dark" />
      <ShopMap center={{ latitude: d.shop.latitude, longitude: d.shop.longitude }} marks={marks} zoomDelta={0.012} />

      <View style={[s.top, { paddingTop: insets.top + 10 }]}>
        <IconBtn icon="arrow-back" onPress={() => router.back()} />
        <View style={s.titlePill}>
          <LiveDot color={mover && !finished ? '#16A34A' : '#9CA3AF'} size={9} />
          <Text style={s.titleText}>{t('trackTitle')}</Text>
        </View>
      </View>

      <Animated.View entering={FadeInUp.duration(350)} style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={s.emoji}>{d.fulfilment === 'delivery' ? '🛵' : '🚶'}</Text>
        <Text style={s.headline}>{headline}</Text>
        {mover && !finished ? (
          <View style={s.stats}>
            <View style={s.stat}>
              <Text style={s.statValue}>{away}</Text>
              <Text style={s.statLabel}>{t('distanceLeft')}</Text>
            </View>
            <View style={s.stat}>
              <Text style={s.statValue}>{ago}s</Text>
              <Text style={s.statLabel}>{t('lastUpdate')}</Text>
            </View>
          </View>
        ) : (
          <Text style={s.waiting}>{finished ? '✓' : t('noLiveYet')}</Text>
        )}
        {d.destination && (
          <View style={s.addr}>
            <Ionicons name="home" size={18} color="#E08A00" />
            <Text style={s.addrText} numberOfLines={2}>
              {d.destination.address}
            </Text>
          </View>
        )}
        <Text style={s.note}>{t('liveOnlyOpen')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {role === 'owner' && d.destination ? (
            <Btn title={t('navigate')} icon="navigate" style={{ flex: 1 }} onPress={() => openDirections(d.destination!, d.destination!.address)} />
          ) : role === 'customer' ? (
            <>
              <Btn title={t('call')} icon="call" variant="outline" style={{ flex: 1 }} onPress={() => callNumber(d.shop.mobile)} />
              {d.fulfilment === 'pickup' && <Btn title={t('directions')} icon="navigate" style={{ flex: 1.3 }} onPress={() => openDirections(d.shop, d.shop.name)} />}
            </>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#EEF2F0' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  titlePill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', paddingHorizontal: 14, height: 40, borderRadius: 20, boxShadow: '0 3px 10px rgba(0,0,0,0.15)' },
  titleText: { fontSize: 15, fontWeight: '900', color: '#0F3D22' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 10, boxShadow: '0 -6px 24px rgba(0,0,0,0.15)' },
  emoji: { fontSize: 34, position: 'absolute', right: 20, top: 16 },
  headline: { fontSize: 20, fontWeight: '900', color: '#0F3D22', paddingRight: 50 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: '#F0FDF4', borderRadius: 16, padding: 12, gap: 2 },
  statValue: { fontSize: 24, fontWeight: '900', color: '#0B7A3B' },
  statLabel: { fontSize: 12, fontWeight: '700', color: '#4B6B57' },
  waiting: { fontSize: 15, fontWeight: '700', color: '#6B7280' },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF6E0', borderRadius: 14, padding: 10 },
  addrText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#7A4B00' },
  note: { fontSize: 12, fontWeight: '600', color: '#9CA3AF' },
});
