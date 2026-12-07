import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Linking, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Tap } from '@/components/kit';
import { API_URL } from '@/lib/api/client';
import { useApp } from '@/lib/store';

/** Website only: a big "Download the Android app" card that downloads the latest APK. */
export function DownloadApkCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useApp();
  if (Platform.OS !== 'web') return null;
  return (
    <Tap style={style} onPress={() => Linking.openURL(`${API_URL}/download`).catch(() => {})}>
      <LinearGradient colors={['#0B7A3B', '#14A44D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.card}>
        <View style={s.icon}>
          <Ionicons name="logo-android" size={30} color="#0B7A3B" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title}>{t('downloadApp')}</Text>
          <Text style={s.sub}>{t('downloadAppSub')}</Text>
        </View>
        <View style={s.btn}>
          <Ionicons name="download" size={18} color="#0B7A3B" />
          <Text style={s.btnText}>APK</Text>
        </View>
      </LinearGradient>
    </Tap>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 },
  icon: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '900', color: '#fff' },
  sub: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.9)', lineHeight: 17 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFD43B', paddingHorizontal: 12, height: 38, borderRadius: 19 },
  btnText: { fontSize: 14, fontWeight: '900', color: '#0B7A3B' },
});
