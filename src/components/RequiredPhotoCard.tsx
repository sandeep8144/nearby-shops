import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Pulse } from '@/components/Backdrop';
import { Tap } from '@/components/kit';
import { pickImage } from '@/components/PhotoSourceSheet';
import type { StringKey } from '@/i18n/strings';
import { useApp } from '@/lib/store';

/**
 * A required photo that is still missing: a bright card with Camera and Gallery buttons that
 * uploads straight away. It stays until the photo is saved.
 */
export function RequiredPhotoCard({
  title,
  sub,
  icon,
  aspect = [1, 1],
  onUpload,
}: {
  title: string;
  sub: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  aspect?: [number, number];
  /** Uploads the picked local photo; returns an error key or null. */
  onUpload: (uri: string) => Promise<StringKey | null>;
}) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const go = async (from: 'camera' | 'gallery') => {
    setErr(null);
    const r = await pickImage(from, aspect);
    if (!r) return;
    if ('error' in r) return setErr(t(r.error));
    setBusy(true);
    const e = await onUpload(r.uri);
    setBusy(false);
    if (e) setErr(t(e));
  };

  return (
    <Animated.View entering={FadeInDown.duration(350)} style={s.card}>
      <View style={s.top}>
        <Pulse scale={1.1}>
          <View style={s.icon}>
            <Ionicons name={icon} size={26} color="#fff" />
          </View>
        </Pulse>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.sub}>{sub}</Text>
        </View>
      </View>
      {busy ? (
        <View style={s.busy}>
          <ActivityIndicator color="#B45309" />
          <Text style={s.busyText}>{t('uploadingPhoto')}</Text>
        </View>
      ) : (
        <View style={s.row}>
          <Tap onPress={() => go('camera')} style={[s.btn, { backgroundColor: '#0B7A3B' }]}>
            <Ionicons name="camera" size={18} color="#fff" />
            <Text style={s.btnText}>{t('takePhoto')}</Text>
          </Tap>
          <Tap onPress={() => go('gallery')} style={[s.btn, { backgroundColor: '#E08A00' }]}>
            <Ionicons name="images" size={18} color="#fff" />
            <Text style={s.btnText}>{t('gallery')}</Text>
          </Tap>
        </View>
      )}
      {err && <Text style={s.err}>{err}</Text>}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#FFF1D6', borderRadius: 22, padding: 16, gap: 14, borderWidth: 2, borderColor: '#F59E0B' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#EA580C', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '900', color: '#7C2D12' },
  sub: { fontSize: 13, fontWeight: '600', color: '#9A3412', lineHeight: 18 },
  row: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  busy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 48 },
  busyText: { fontSize: 14, fontWeight: '800', color: '#B45309' },
  err: { fontSize: 13, fontWeight: '700', color: '#B91C1C' },
});
