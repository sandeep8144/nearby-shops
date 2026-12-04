import Ionicons from '@expo/vector-icons/Ionicons';
import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, themed } from '@/lib/theme';
import type { IconName } from './ui';

type Toast = { id: number; title: string; body?: string; tone: 'success' | 'info' | 'warn'; icon?: IconName; onPress?: () => void };
type Ctx = { show: (t: Omit<Toast, 'id' | 'tone'> & { tone?: Toast['tone'] }) => void };

const ToastCtx = createContext<Ctx>({ show: () => {} });

const TONES = {
  success: { bg: '#065F46', icon: 'checkmark-circle' as IconName },
  info: { bg: colors.ink, icon: 'notifications' as IconName },
  warn: { bg: '#92400E', icon: 'alert-circle' as IconName },
};

/** In-app banner that slides down from the top (e.g. "Your order is ready"). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback<Ctx['show']>((t) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ tone: 'info', ...t, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const tone = toast ? TONES[toast.tone] : TONES.info;
  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      {toast && (
        <Animated.View key={toast.id} entering={SlideInUp.duration(320)} exiting={FadeOutUp.duration(200)} style={[s.wrap, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Pressable
            onPress={() => {
              toast.onPress?.();
              setToast(null);
            }}
            style={[s.toast, { backgroundColor: tone.bg }]}
          >
            <View style={s.icon}>
              <Ionicons name={toast.icon ?? tone.icon} size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={1}>
                {toast.title}
              </Text>
              {toast.body ? (
                <Text style={s.body} numberOfLines={2}>
                  {toast.body}
                </Text>
              ) : null}
            </View>
            {toast.onPress && <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />}
          </Pressable>
        </Animated.View>
      )}
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

const s = themed(() => StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 15, fontWeight: '800' },
  body: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
}));
