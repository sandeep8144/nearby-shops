import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, Empty } from '@/components/kit';
import { PinGate } from '@/components/PinGate';
import { PinLock } from '@/components/PinLock';
import { SafeBoundary } from '@/components/SafeBoundary';
import type { IconName } from '@/components/ui';
import { useMyShop, useShopOrders } from '@/lib/api/hooks';
import { useAuth } from '@/lib/auth';
import { useLiveUpdates } from '@/lib/api/live';
import { useLiveShare } from '@/lib/useLiveShare';
import { useOrderAlerts } from '@/lib/useOrderAlerts';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

function icon(name: IconName, active: IconName) {
  // eslint-disable-next-line react/display-name
  return ({ focused, color }: { focused: boolean; color: unknown }) => (
    <Ionicons name={focused ? active : name} size={23} color={color as string} />
  );
}

export default function OwnerLayout() {
  const { session, signOut } = useAuth();
  const { t, setLastMode } = useApp();
  const insets = useSafeAreaInsets();
  const shop = useMyShop();
  const orders = useShopOrders();
  const pending = (orders.data ?? []).filter((o) => o.status === 'pending').length;
  useOrderAlerts('owner', orders.data);
  useLiveShare('owner', orders.data);
  useLiveUpdates('owner', shop.data?.id);

  useEffect(() => {
    if (session) setLastMode('owner');
  }, [session, setLastMode]);

  if (!session) return <Redirect href="/" />;

  if (shop.isPending) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (shop.isError || !shop.data) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 24, gap: 12 }}>
        <Empty
          icon={shop.isError ? 'cloud-offline-outline' : 'storefront-outline'}
          title={shop.isError ? t('somethingWrong') : t('shopNotFound')}
          body={shop.error?.message}
        />
        {shop.isError && <Btn title={t('retry')} icon="refresh" onPress={() => shop.refetch()} />}
        <Btn title={t('logout')} variant="outline" onPress={signOut} />
      </View>
    );
  }

  return (
    <>
    <PinGate role="owner" />
    <SafeBoundary>
      <PinLock role="owner" />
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
          ...(Platform.OS === 'web' ? {} : { elevation: 0 }),
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('dashboard'), tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="products" options={{ title: t('products'), tabBarIcon: icon('cube-outline', 'cube') }} />
      <Tabs.Screen name="stock" options={{ title: t('stockTab'), tabBarIcon: icon('stats-chart-outline', 'stats-chart') }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('orders'),
          tabBarIcon: icon('receipt-outline', 'receipt'),
          tabBarBadge: pending || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.closed, fontSize: 11 },
        }}
      />
      <Tabs.Screen name="profile" options={{ title: t('shopProfile'), tabBarIcon: icon('storefront-outline', 'storefront') }} />
    </Tabs>
    </>
  );
}
