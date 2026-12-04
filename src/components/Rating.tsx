import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Rating } from '@/lib/api/types';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { Banner, Btn, TextField, type } from './kit';
import { haptic } from './ui';

const GOLD = '#F59E0B';

/** Read-only stars, e.g. ★★★★☆ 4.2 (18) */
export function Stars({ value, size = 14, count, showValue = true }: { value: number | null | undefined; size?: number; count?: number; showValue?: boolean }) {
  const v = value ?? 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 1 }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Ionicons key={i} name={v >= i ? 'star' : v >= i - 0.5 ? 'star-half' : 'star-outline'} size={size} color={GOLD} />
        ))}
      </View>
      {showValue && value != null && <Text style={[s.val, { fontSize: size - 1 }]}>{value.toFixed(1)}</Text>}
      {count !== undefined && <Text style={[s.count, { fontSize: size - 2 }]}>({count})</Text>}
    </View>
  );
}

/** Compact "★ 4.3" badge for cards. */
export function RatingBadge({ value, count }: { value: number | null | undefined; count?: number }) {
  if (value == null) return null;
  return (
    <View style={s.badge}>
      <Ionicons name="star" size={11} color="#fff" />
      <Text style={s.badgeText}>{value.toFixed(1)}</Text>
      {count !== undefined && <Text style={s.badgeCount}>({count})</Text>}
    </View>
  );
}

function StarButton({ i, filled, onPress }: { i: number; filled: boolean; onPress: (i: number) => void }) {
  const sc = useSharedValue(1);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return (
    <Pressable
      onPress={() => {
        sc.set(withSequence(withTiming(1.35, { duration: 110 }), withSpring(1, { damping: 8 })));
        onPress(i);
      }}
      hitSlop={6}
    >
      <Animated.View style={st}>
        <Ionicons name={filled ? 'star' : 'star-outline'} size={42} color={filled ? GOLD : colors.faint} />
      </Animated.View>
    </Pressable>
  );
}

/** Bottom sheet to rate a shop (customer) or a customer (shop). */
type SheetProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  initial?: Rating | null;
  onClose: () => void;
  onSubmit: (r: Rating) => Promise<void>;
};

export function RatingSheet(props: SheetProps) {
  // Mounted only while open, so every opening starts from the saved rating.
  return props.visible ? <RatingSheetBody {...props} /> : null;
}

function RatingSheetBody({ title, subtitle, initial, onClose, onSubmit }: SheetProps) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [stars, setStars] = useState(initial?.stars ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labels = ['', '😞', '😐', '🙂', '😀', '🤩'];

  const submit = async () => {
    if (!stars) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ stars, comment: comment.trim() || null });
      haptic('success');
      setDone(true);
      setTimeout(onClose, 1100);
    } catch {
      setError(t('somethingWrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View entering={FadeIn.duration(180)} style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View entering={SlideInDown.duration(280)} style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={s.handle} />
            {done ? (
              <Animated.View entering={ZoomIn.duration(300)} style={s.done}>
                <View style={s.doneIcon}>
                  <Ionicons name="heart" size={30} color="#fff" />
                </View>
                <Text style={type.title}>{t('ratingThanks')}</Text>
              </Animated.View>
            ) : (
              <>
                <Text style={type.title}>{title}</Text>
                {subtitle ? <Text style={type.body}>{subtitle}</Text> : null}
                <View style={s.starsRow}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <StarButton
                      key={i}
                      i={i}
                      filled={i <= stars}
                      onPress={(n) => {
                        haptic();
                        setStars(n);
                      }}
                    />
                  ))}
                </View>
                <Text style={s.emoji}>{labels[stars] || ' '}</Text>
                <TextField label={t('writeReview')} value={comment} onChangeText={setComment} maxLength={300} multiline />
                {error && <Banner tone="error" text={error} />}
                <Btn title={t('submitRating')} icon="star" onPress={submit} loading={busy} disabled={!stars} />
              </>
            )}
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = themed(() => StyleSheet.create({
  val: { fontWeight: '800', color: colors.ink },
  count: { color: colors.muted, fontWeight: '600' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#16A34A', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  badgeCount: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, gap: 14 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 6 },
  emoji: { textAlign: 'center', fontSize: 30, height: 38 },
  done: { alignItems: 'center', gap: 14, paddingVertical: 28 },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#E11D48', alignItems: 'center', justifyContent: 'center' },
}));
