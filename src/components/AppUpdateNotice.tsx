import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_URL } from '@/lib/api/client';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { IS_ADMIN_APP } from '@/lib/variant';
import { Tap } from './kit';

/**
 * Screen and code changes reach phones silently through EAS Update (downloaded in the background,
 * applied on the next launch). Only changes to the installed app itself need a new APK; then this
 * card offers the permanent download link (/download, /download/admin) once per launch.
 */
export function AppUpdateNotice() {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [link, setLink] = useState<string | null>(null);
  const { isUpdatePending } = Updates.useUpdates();
  const [dismissed, setDismissed] = useState(false);

  // Screen changes (EAS Update): look again whenever the app comes back to the front, download in
  // the background, then offer a one-tap restart instead of waiting for the app to be reopened twice.
  useEffect(() => {
    if (Platform.OS !== 'android' || __DEV__ || !Updates.isEnabled) return;
    const check = () =>
      Updates.checkForUpdateAsync()
        .then((r) => (r.isAvailable ? Updates.fetchUpdateAsync() : null))
        .catch(() => {});
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const installed = Number(Application.nativeBuildVersion ?? 0);
    if (!installed) return;
    let alive = true;
    fetch(`${API_URL}/api/app-version?variant=${IS_ADMIN_APP ? 'admin' : 'main'}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { versionCode: number; download: string } | null) => {
        if (alive && v && v.versionCode > installed) setLink(`${API_URL}${v.download}`);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (isUpdatePending && !dismissed) {
    return (
      <View style={[s.wrap, { bottom: insets.bottom + 78 }]} pointerEvents="box-none">
        <View style={s.card}>
          <View style={s.icon}>
            <Ionicons name="sparkles" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.title}>{t('updateReady')}</Text>
            <Text style={s.sub}>{t('updateReadySub')}</Text>
          </View>
        </View>
        <View style={s.actions}>
          <Tap onPress={() => setDismissed(true)} style={s.later}>
            <Text style={s.laterText}>{t('later')}</Text>
          </Tap>
          <Tap onPress={() => Updates.reloadAsync().catch(() => {})} style={s.download}>
            <Text style={s.downloadText}>{t('restartNow')}</Text>
          </Tap>
        </View>
      </View>
    );
  }
  if (!link) return null;
  return (
    <Animated.View entering={FadeInDown.duration(350)} exiting={FadeOutDown.duration(250)} style={[s.wrap, { bottom: insets.bottom + 78 }]} pointerEvents="box-none">
      <View style={s.card}>
        <View style={s.icon}>
          <Ionicons name="arrow-down-circle" size={24} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title}>{t('newVersion')}</Text>
          <Text style={s.sub}>{t('newVersionSub')}</Text>
        </View>
      </View>
      <View style={s.actions}>
        <Tap onPress={() => setLink(null)} style={s.later}>
          <Text style={s.laterText}>{t('later')}</Text>
        </Tap>
        <Tap onPress={() => Linking.openURL(link)} style={s.download}>
          <Text style={s.downloadText}>{t('download')}</Text>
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
    borderRadius: 18,
    backgroundColor: '#111827',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 15, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, lineHeight: 17 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  later: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  laterText: { color: 'rgba(255,255,255,0.8)', fontWeight: '700' },
  download: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.brand },
  downloadText: { color: '#fff', fontWeight: '800' },
});
