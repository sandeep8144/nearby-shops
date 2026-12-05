import Ionicons from '@expo/vector-icons/Ionicons';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/lib/store';
import { Tap } from './kit';

/**
 * Over-the-air updates (screens and code, published with `npm run app:update`).
 * When one is ready the app shows "Update available — Later / Update". Update downloads it (if
 * it isn't already) and restarts the app on the new version. Later hides it; the update is
 * still applied automatically the next time the app is opened.
 */
export function OtaUpdatePrompt() {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const { isUpdateAvailable, isUpdatePending, isDownloading } = Updates.useUpdates();
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const enabled = Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;

  // Check on launch and whenever the app comes back to the foreground.
  useEffect(() => {
    if (!enabled) return;
    const check = () => Updates.checkForUpdateAsync().catch(() => {});
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [enabled]);

  const update = async () => {
    setBusy(true);
    try {
      if (!isUpdatePending) await Updates.fetchUpdateAsync();
      await Updates.reloadAsync(); // closes and reopens the app on the new version
    } catch {
      setBusy(false);
    }
  };

  if (!enabled || dismissed || !(isUpdateAvailable || isUpdatePending)) return null;
  const working = busy || isDownloading;

  return (
    <Animated.View entering={FadeInDown.duration(350)} exiting={FadeOutDown.duration(250)} style={[s.wrap, { bottom: insets.bottom + 78 }]}>
      <View style={s.row}>
        <View style={s.icon}>
          <Ionicons name="sparkles" size={22} color="#1A1A1A" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title}>{t('updateAvailable')}</Text>
          <Text style={s.sub}>{t('updateAvailableSub')}</Text>
        </View>
      </View>
      <View style={s.actions}>
        {!working && (
          <Tap onPress={() => setDismissed(true)} style={s.later}>
            <Text style={s.laterText}>{t('later')}</Text>
          </Tap>
        )}
        <Tap onPress={working ? undefined : update} style={s.go}>
          {working && <ActivityIndicator size="small" color="#1A1A1A" />}
          <Text style={s.goText}>{working ? t('updating') : t('updateNow')}</Text>
        </Tap>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    padding: 14,
    gap: 12,
    borderRadius: 20,
    backgroundColor: '#1A1A1A',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#F8C33A', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 16, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, lineHeight: 17 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  later: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  laterText: { color: 'rgba(255,255,255,0.85)', fontWeight: '800' },
  go: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, backgroundColor: '#F8C33A' },
  goText: { color: '#1A1A1A', fontWeight: '900' },
});
