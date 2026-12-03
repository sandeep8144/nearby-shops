import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/Toast';
import { AuthProvider, useAuth } from '@/lib/auth';
import { AppProvider, useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

// Web only: browsers draw their own (yellow/blue) focus outline on inputs. Our fields already
// show a coloured focus border, so remove the browser one.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('ns-input-focus')) {
  const style = document.createElement('style');
  style.id = 'ns-input-focus';
  style.textContent = 'input:focus, textarea:focus, input:focus-visible, textarea:focus-visible { outline: none !important; }';
  document.head.appendChild(style);
}

const DAY = 24 * 60 * 60 * 1000;

// The last-loaded shop, products, orders and nearby results are kept on the device, so every
// screen shows data instantly on launch (even offline) while fresh data loads in the background.
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'nearby-shops/query-cache', throttleTime: 1000 });

function Gate() {
  const { ready } = useApp();
  const { initializing } = useAuth();
  if (!ready || initializing) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" options={{ animation: 'fade' }} />
      <Stack.Screen name="owner" options={{ animation: 'fade' }} />
      <Stack.Screen name="customer" options={{ animation: 'fade' }} />
      <Stack.Screen name="product-form" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="checkout/[shopId]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="admin" options={{ animation: 'fade' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 2, staleTime: 30_000, gcTime: DAY } } }),
  );
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: DAY, buster: 'v3' }}>
          <AuthProvider>
            <AppProvider>
              <ToastProvider>
                <StatusBar style="dark" />
                <Gate />
              </ToastProvider>
            </AppProvider>
          </AuthProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
