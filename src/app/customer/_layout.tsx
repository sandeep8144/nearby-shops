import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React, { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PinGate } from '@/components/PinGate';
import { PinLock } from '@/components/PinLock';
import { SafeBoundary } from '@/components/SafeBoundary';
import type { IconName } from '@/components/ui';
import { useMyOrders } from '@/lib/api/hooks';
import { useAuth } from '@/lib/auth';
import { useLiveUpdates } from '@/lib/api/live';
import { useLiveShare } from '@/lib/useLiveShare';
import { useOrderAlerts } from '@/lib/useOrderAlerts';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

function icon(name: IconName, active: IconName) {
  // eslint-disable-next-line react/display-name
  return ({ focused, color }: { focused: boolean; color: unknown }) => <Ionicons name={focused ? active : name} size={23} color={color as string} />;
}

export default function CustomerLayout() {
  const { customer } = useAuth();
  const { t, setLastMode } = useApp();
  const insets = useSafeAreaInsets();
  const orders = useMyOrders();
  useOrderAlerts('customer', orders.data);
  useLiveShare('customer', orders.data);
  useLiveUpdates('customer');

  useEffect(() => {
    if (customer) setLastMode('customer');
  }, [customer, setLastMode]);

  if (!customer) return <Redirect href="/login" />;
  const active = (orders.data ?? []).filter((o) => ['pending', 'accepted', 'ready'].includes(o.status)).length;

  return (
    <>
    <PinGate role="customer" />
    <SafeBoundary>
      <PinLock role="customer" />
    </SafeBoundary>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.line,
          height: 60 + Math.max(insets.bottom, 8),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('explore'), tabBarIcon: icon('compass-outline', 'compass') }} />
      <Tabs.Screen name="map" options={{ title: t('map'), tabBarIcon: icon('map-outline', 'map') }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('orders'),
          tabBarIcon: icon('bag-handle-outline', 'bag-handle'),
          tabBarBadge: active || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.brand, fontSize: 11 },
        }}
      />
      <Tabs.Screen name="profile" options={{ title: t('profile'), tabBarIcon: icon('person-outline', 'person') }} />
    </Tabs>
    </>
  );
}
