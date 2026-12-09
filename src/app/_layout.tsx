import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, ScrollView, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppUpdateNotice } from '@/components/AppUpdateNotice';
import { CategoriesLoader } from '@/lib/categories';
import { OtaUpdatePrompt } from '@/components/OtaUpdatePrompt';
import { Btn, type as typo } from '@/components/kit';
import { ToastProvider } from '@/components/Toast';
import { AuthProvider, useAuth } from '@/lib/auth';
import { installCrashReporter, reportError } from '@/lib/crash';
import { AppProvider, useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { ThemeProvider } from '@/lib/themeContext';

// First thing: catch crashes so they can be reported (Admin → More → Crashes).
installCrashReporter();

// Refetch data whenever the app returns to the foreground (React Query's "window focus" on phones).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
}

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

/** Shown instead of closing the app when a screen throws an error. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError('render', error.message, error.stack);
  }, [error]);
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14, backgroundColor: colors.bg }}>
      <Text style={typo.title}>Something went wrong</Text>
      <Text style={typo.body}>The problem has been reported. Please try again.</Text>
      <Text style={[typo.small, { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }]} selectable>
        {error.message}
      </Text>
      <Btn title="Try again" icon="refresh" onPress={retry} />
    </ScrollView>
  );
}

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
      <Stack.Screen name="pay/[orderId]" options={{ animation: 'slide_from_right', gestureEnabled: false }} />
      <Stack.Screen name="track/[orderId]" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="delivery-settings" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="shop-hours" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="stock-purchase" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="stock/[id]" options={{ animation: 'slide_from_right' }} />
      {/* dark behind the admin console, so nothing light shows around it (e.g. while the keyboard moves) */}
      <Stack.Screen name="admin" options={{ animation: 'fade', contentStyle: { backgroundColor: '#0B1022' } }} />
      <Stack.Screen name="appearance" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 2, staleTime: 5_000, gcTime: DAY, refetchOnWindowFocus: true, refetchOnReconnect: true } } }),
  );
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: DAY, buster: 'v3' }}>
          <AuthProvider>
            <AppProvider>
              <ToastProvider>
                <StatusBar style="dark" />
                <ThemeProvider>
                  <Gate />
                  <CategoriesLoader />
                  <AppUpdateNotice />
                  <OtaUpdatePrompt />
                </ThemeProvider>
              </ToastProvider>
            </AppProvider>
          </AuthProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
