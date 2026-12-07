import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '@/components/kit';
import type { StringKey } from '@/i18n/strings';
import { useApp } from '@/lib/store';

export type PickResult = { uri: string } | { error: StringKey } | null;

/**
 * Opens the camera or the gallery and returns the chosen photo (null when cancelled).
 * On the web the browser only opens its file dialog straight from a tap, so we skip the
 * permission round-trip there.
 */
export async function pickImage(from: 'camera' | 'gallery', aspect: [number, number] = [1, 1]): Promise<PickResult> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect, quality: 0.9 };
  try {
    if (from === 'camera') {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return { error: 'cameraDenied' };
      }
      const r = await ImagePicker.launchCameraAsync(opts);
      return r.canceled ? null : { uri: r.assets[0].uri };
    }
    if (Platform.OS !== 'web') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return { error: 'galleryDenied' };
    }
    const r = await ImagePicker.launchImageLibraryAsync(opts);
    return r.canceled ? null : { uri: r.assets[0].uri };
  } catch {
    return { error: 'somethingWrong' };
  }
}

/** Bottom sheet: "Take a photo" (camera) or "Choose from gallery". */
export function PhotoSourceSheet({
  visible,
  title,
  onClose,
  onPick,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onPick: (from: 'camera' | 'gallery') => void;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  const choose = (from: 'camera' | 'gallery') => {
    onClose();
    onPick(from);
  };
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(150)} style={StyleSheet.absoluteFill}>
        <Pressable style={s.backdrop} onPress={onClose} />
      </Animated.View>
      <Animated.View entering={SlideInDown.duration(250)} style={[s.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={s.handle} />
        <Text style={s.title}>{title}</Text>
        <View style={s.row}>
          <Tap onPress={() => choose('camera')} style={[s.option, { backgroundColor: '#E8F7EE' }]}>
            <View style={[s.icon, { backgroundColor: '#0B7A3B' }]}>
              <Ionicons name="camera" size={30} color="#fff" />
            </View>
            <Text style={s.label}>{t('takePhoto')}</Text>
          </Tap>
          <Tap onPress={() => choose('gallery')} style={[s.option, { backgroundColor: '#FFF4CF' }]}>
            <View style={[s.icon, { backgroundColor: '#E08A00' }]}>
              <Ionicons name="images" size={30} color="#fff" />
            </View>
            <Text style={s.label}>{t('gallery')}</Text>
          </Tap>
        </View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 16 },
  handle: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#E2E8F0' },
  title: { fontSize: 20, fontWeight: '900', color: '#0F172A', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  option: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 20, borderRadius: 20 },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
});
